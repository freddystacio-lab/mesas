/**
 * Regresión P1 de transición, exclusivamente sobre D1 sintético local en 5182.
 * vp env exec -- node tests/t02/ui/venue-transition.mjs <módulo-playwright>
 * Sin HAR, traces, storageState, cookies exportadas ni errores crudos de Playwright.
 */
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const BASE = "http://127.0.0.1:5182";
const modulePath = process.argv[2] ?? "playwright";
const { chromium } = await import(
  modulePath.includes("/") ? pathToFileURL(modulePath).href : modulePath
);
const PASSWORD = "Fixture-Personal-2026!";
const INITIAL = "Inicial-Transicion-2026!";
const CHANGED = "Nueva-Transicion-2026!";
const suffix = Date.now().toString(36);
const adminEmail = `transicion-admin-${suffix}@fixture.invalid`;
const targetEmail = `transicion-persona-${suffix}@fixture.invalid`;
const directory = ".tmp/mesas-t02-venue-transition";
let checks = 0;
let scenarios = 0;
let failures = 0;
let phase = "preparación";

class CheckFailure extends Error {}
const expectedVenues = new WeakMap();
function check(value, label) {
  checks++;
  if (!value) throw new CheckFailure(label);
}
async function api(context, path, method = "GET", data, expected = 200) {
  const response = await context.request.fetch(BASE + path, {
    method,
    data,
    headers: {
      Origin: BASE,
      ...(path.startsWith("/api/staff") ? { "X-Venue-Id": expectedVenues.get(context) } : {}),
    },
    timeout: 20000,
  });
  check(response.status() === expected, "Preparación o comprobación API sintética fallida");
  const result = await response.json();
  if (Object.hasOwn(result, "activeVenue")) expectedVenues.set(context, result.activeVenue?.id);
  return result;
}
const select = (context, venueId) => api(context, "/api/venues/active", "POST", { venueId });
const signIn = (context, email, password) =>
  api(context, "/api/auth/sign-in/email", "POST", { email, password });

function observe(page) {
  const requests = [];
  const negatives = [];
  let unexpected = 0;
  let errors = 0;
  let networkErrors = 0;
  let expectedNetworkErrors = 0;
  let leak = false;
  page.on("request", (request) => {
    const url = new URL(request.url());
    leak ||= /@fixture\.invalid|[?&](?:email|[^=&]*password)=/i.test(decodeURI(url.href));
    requests.push({ path: url.pathname, method: request.method() });
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    const path = new URL(response.url()).pathname;
    const match = negatives.find(
      (item) => item.remaining && item.path === path && item.method === response.request().method(),
    );
    if (response.status() === 503 && match) {
      match.remaining--;
      expectedNetworkErrors++;
    } else unexpected++;
  });
  page.on("requestfailed", () => unexpected++);
  page.on("pageerror", () => errors++);
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource:")) networkErrors++;
    else errors++;
  });
  return {
    requests,
    expect(path, method) {
      negatives.push({ path, method, remaining: 1 });
    },
    verify() {
      check(!leak, "Dato sensible en URL (contenido omitido)");
      check(unexpected === 0, "Respuesta o solicitud fallida inesperada");
      check(
        negatives.every((item) => item.remaining === 0),
        "Falta el error 503 previsto",
      );
      check(
        errors === 0 && networkErrors <= expectedNetworkErrors,
        "Error inesperado de JS/consola",
      );
    },
  };
}

// Retiene una respuesta real después de procesarla. Un error puede simularse antes
// de la escritura o después de ella, conservando sus Set-Cookie en el segundo caso.
async function hold(page, path, method = "POST", failure = null) {
  let release;
  let reached;
  let finished;
  const gate = new Promise((resolve) => (release = resolve));
  const arrived = new Promise((resolve) => (reached = resolve));
  const done = new Promise((resolve) => (finished = resolve));
  let used = false;
  let failed = false;
  let closed = false;
  const pattern = BASE + path;
  const handler = async (route) => {
    if (used || route.request().method() !== method) return route.fallback();
    used = true;
    try {
      const response = failure === "rejected" ? undefined : await route.fetch();
      reached();
      await gate;
      if (failure) {
        await route.fulfill({
          response,
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Fallo sintético." } }),
        });
      } else await route.fulfill({ response });
    } catch {
      failed = true;
      reached();
    } finally {
      finished();
    }
  };
  await page.route(pattern, handler);
  return {
    async wait() {
      phase = "respuesta retenida";
      let timer;
      try {
        await Promise.race([
          arrived,
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new CheckFailure("No llegó la respuesta retenida")),
              20000,
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      check(!failed, "No se pudo retener la respuesta");
    },
    release,
    async close() {
      if (closed) return;
      closed = true;
      release();
      if (used) await done;
      await page.unroute(pattern, handler);
      check(!failed, "Falló la entrega de la respuesta retenida");
    },
  };
}

async function layout(page) {
  check(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Overflow horizontal",
  );
}
async function screenshot(page, label) {
  await layout(page);
  await page.screenshot({
    path: `${directory}/${label}.png`,
    fullPage: true,
    mask: [
      page.locator(".mesas-session__user"),
      page.locator(".mesas-person__info"),
      page.locator("input"),
    ],
  });
}
async function controlsBlocked(page) {
  check(
    await page
      .locator("button, input, select")
      .evaluateAll((nodes) => nodes.length > 0 && nodes.every((node) => node.matches(":disabled"))),
    "Hay controles concurrentes habilitados",
  );
}
async function navigationBlocked(page, audit) {
  await controlsBlocked(page);
  const before = audit.requests.length;
  const entry = page.getByText("Administrar personal", { exact: true });
  check((await entry.getAttribute("href")) === null, "Queda un destino navegable a personal");
  const box = await entry.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "middle" });
  await entry.evaluate((node) => {
    node.focus();
    node.click();
  });
  await page.keyboard.press("Enter");
  await page.evaluate(() => new Promise(requestAnimationFrame));
  check(new URL(page.url()).pathname === "/venues", "La navegación escapó durante la transición");
  check(audit.requests.length === before, "La interacción bloqueada generó una solicitud");
  check(
    !audit.requests.some((item) => item.path === "/admin/staff" || item.path === "/api/staff"),
    "Se cargó personal durante la transición",
  );
}
async function staffMatches(page, inspector) {
  phase = "llegada a personal";
  await page.waitForURL(BASE + "/admin/staff");
  await page.locator('form[data-form-ready="true"]').waitFor();
  phase = "lista confirmada";
  const expected = await api(inspector, "/api/staff");
  await page.getByRole("button", { name: "Salir", exact: true }).waitFor();
  await page.waitForFunction(() => !document.querySelector('form button[type="submit"]')?.disabled);
  const actual = await page.locator(".mesas-person").evaluateAll((rows) =>
    rows.map((row) => ({
      userId: row.querySelector("select").id.slice(5),
      role: row.querySelector("select").value,
      active: !row.classList.contains("mesas-person--inactive"),
    })),
  );
  const normalize = (rows) =>
    JSON.stringify(
      rows
        .map(({ userId, role, active }) => ({ userId, role, active }))
        .sort((a, b) => a.userId.localeCompare(b.userId)),
    );
  check(normalize(actual) === normalize(expected), "La lista no pertenece al contexto confirmado");
  await layout(page);
}

const browser = await chromium.launch({ headless: true, timeout: 15000 }).catch(() => {
  console.error("No se pudo iniciar Chromium; detalle omitido.");
  process.exit(1);
});
const setupA = await browser.newContext();
const setupB = await browser.newContext();
let targetId;
try {
  await mkdir(directory, { recursive: true });
  console.log("Preparación: dos cuentas nuevas sintéticas; administración en A y B.");
  await signIn(setupA, "admin@fixture.invalid", PASSWORD);
  await select(setupA, "fixture-A");
  await signIn(setupB, "multi@fixture.invalid", PASSWORD);
  await select(setupB, "fixture-B");
  for (const [email, role] of [
    [adminEmail, "admin"],
    [targetEmail, "caja"],
  ]) {
    const created = await api(
      setupA,
      "/api/staff",
      "POST",
      {
        mode: "create",
        name: "Persona sintética de transición",
        email,
        password: INITIAL,
        role,
      },
      201,
    );
    if (email === targetEmail) targetId = created.userId;
    await api(setupB, "/api/staff", "POST", { mode: "link", email, role }, 201);
  }
  const account = await browser.newContext();
  try {
    await signIn(account, adminEmail, INITIAL);
    await api(account, "/api/auth/change-password", "POST", {
      currentPassword: INITIAL,
      newPassword: CHANGED,
    });
    const context = await select(account, "fixture-A");
    check(
      context.venues.filter((venue) => venue.role === "admin").length === 2,
      "Faltan dos pertenencias administradoras",
    );
  } finally {
    await account.close();
  }

  for (const [size, viewport] of Object.entries({
    desktop: { width: 1440, height: 900 },
    mobile: { width: 390, height: 844 },
  })) {
    async function run(label, path, work) {
      scenarios++;
      phase = "inicio de escenario";
      const context = await browser.newContext({ viewport, locale: "es-CL" });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const audit = observe(page);
      const gates = [];
      const retain = async (...args) => {
        const gate = await hold(page, ...args);
        gates.push(gate);
        return gate;
      };
      try {
        await signIn(context, adminEmail, CHANGED);
        await select(context, "fixture-A");
        await page.goto(BASE + path);
        if (path === "/admin/staff") await page.locator('form[data-form-ready="true"]').waitFor();
        else await page.locator('[data-venue-ready="true"]').waitFor();
        await work({ page, audit, retain, context });
        audit.verify();
        console.log(`OK ${size}: ${label}`);
      } catch (error) {
        failures++;
        console.error(
          `FALLO ${size}: ${label}: ${error instanceof CheckFailure ? error.message : `navegador en ${phase}; detalle sensible omitido`}`,
        );
      } finally {
        for (const gate of gates) await gate.close();
        await context.close();
      }
    }

    await run(
      "selección bloquea navegación; personal y escritura solo en B",
      "/venues",
      async ({ page, audit, retain }) => {
        const gate = await retain("/api/venues/active");
        await page.getByRole("button", { name: "Cambiar a este local", exact: true }).click();
        await gate.wait();
        await navigationBlocked(page, audit);
        check(
          (await page.locator(".mesas-summary").innerText()).includes("Local A sintético"),
          "Se perdió el contexto visible anterior",
        );
        await screenshot(page, `after-venues-${size}`);
        gate.release();
        await page.locator(".mesas-alert--success").waitFor();
        await page.getByRole("link", { name: "Administrar personal", exact: true }).click();
        await staffMatches(page, setupB);
        check(
          (await page.locator(".mesas-page__lead").innerText()).includes("Local B sintético"),
          "Personal no confirmó B",
        );
        const row = page
          .locator(".mesas-person")
          .filter({ has: page.locator(`#role-${targetId}`) });
        await row.getByRole("button", { name: "Desactivar", exact: true }).click();
        await page.locator(".mesas-alert--success").waitFor();
        check(
          (await api(setupB, "/api/staff")).find((person) => person.userId === targetId)?.active ===
            false,
          "Escritura no aplicada en B",
        );
        check(
          (await api(setupA, "/api/staff")).find((person) => person.userId === targetId)?.active ===
            true,
          "Escritura afectó A",
        );
        await row.getByRole("button", { name: "Reactivar", exact: true }).click();
        await staffMatches(page, setupB);
      },
    );

    for (const failure of ["rejected", "committed"]) {
      await run(
        `error de selección ${failure}: esperar contexto confirmado`,
        "/venues",
        async ({ page, audit, retain }) => {
          audit.expect("/api/venues/active", "POST");
          const recovery = await retain("/api/venues/session", "GET");
          const gate = await retain("/api/venues/active", "POST", failure);
          await page.getByRole("button", { name: "Cambiar a este local", exact: true }).click();
          await gate.wait();
          await navigationBlocked(page, audit);
          gate.release();
          await recovery.wait();
          await navigationBlocked(page, audit);
          recovery.release();
          await page.getByRole("link", { name: "Administrar personal", exact: true }).waitFor();
          check(
            (await page.locator(".mesas-summary").innerText()).includes(
              failure === "committed" ? "Local B sintético" : "Local A sintético",
            ),
            "Recuperación usó un local supuesto",
          );
          await page.getByRole("link", { name: "Administrar personal", exact: true }).click();
          await staffMatches(page, failure === "committed" ? setupB : setupA);
        },
      );
    }

    for (const path of ["/venues", "/admin/staff"]) {
      await run(
        `logout bloquea controles en ${path}; error y reintento`,
        path,
        async ({ page, audit, retain }) => {
          for (const failure of ["rejected", null]) {
            if (failure) audit.expect("/api/auth/sign-out", "POST");
            const gate = await retain("/api/auth/sign-out", "POST", failure);
            await page.getByRole("button", { name: "Salir", exact: true }).click();
            await gate.wait();
            await controlsBlocked(page);
            const before = audit.requests.length;
            if (path === "/venues") await navigationBlocked(page, audit);
            else {
              await page
                .locator('button, input[type="radio"]')
                .evaluateAll((nodes) => nodes.forEach((node) => node.click()));
              await page.keyboard.press("Enter");
              await page.evaluate(() => new Promise(requestAnimationFrame));
              check(audit.requests.length === before, "Logout permitió una operación concurrente");
              await screenshot(page, `after-staff-${size}`);
            }
            gate.release();
            if (!failure) await page.waitForURL(BASE + "/login");
            else {
              await page.waitForFunction(() =>
                [...document.querySelectorAll("button")].some(
                  (button) => button.textContent === "Salir" && !button.disabled,
                ),
              );
              if (path === "/admin/staff") await staffMatches(page, setupA);
            }
            await gate.close();
          }
        },
      );
    }

    await run(
      "personal: error tras seleccionar B; contexto y lista retenidos",
      "/admin/staff",
      async ({ page, audit, retain }) => {
        audit.expect("/api/venues/active", "POST");
        const recovery = await retain("/api/venues/session", "GET");
        const list = await retain("/api/staff", "GET");
        const gate = await retain("/api/venues/active", "POST", "committed");
        await page.getByRole("button", { name: "Cambiar a este local", exact: true }).click();
        await gate.wait();
        await controlsBlocked(page);
        check(
          (await page.locator(".mesas-person").count()) === 0,
          "Quedó personal anterior durante el cambio",
        );
        gate.release();
        await recovery.wait();
        await controlsBlocked(page);
        recovery.release();
        await list.wait();
        await controlsBlocked(page);
        check(
          (await page.locator(".mesas-person").count()) === 0,
          "Lista anterior habilitada antes de confirmar",
        );
        list.release();
        await staffMatches(page, setupB);
        check(
          (await page.locator(".mesas-page__lead").innerText()).includes("Local B sintético"),
          "Recuperación de personal no confirmó B",
        );
      },
    );

    await run(
      "personal: escritura pendiente bloquea local, logout y otras acciones",
      "/admin/staff",
      async ({ page, audit, retain }) => {
        const gate = await retain(`/api/staff/${targetId}`, "PATCH");
        const row = page
          .locator(".mesas-person")
          .filter({ has: page.locator(`#role-${targetId}`) });
        await row.getByRole("button", { name: "Desactivar", exact: true }).click();
        await gate.wait();
        await controlsBlocked(page);
        const before = audit.requests.length;
        await page.locator("button").evaluateAll((nodes) => nodes.forEach((node) => node.click()));
        await page.evaluate(() => new Promise(requestAnimationFrame));
        check(audit.requests.length === before, "La escritura permitió una operación concurrente");
        gate.release();
        await staffMatches(page, setupA);
        check(
          (await api(setupB, "/api/staff")).find((person) => person.userId === targetId)?.active ===
            true,
          "La escritura de A afectó B",
        );
        await row.getByRole("button", { name: "Reactivar", exact: true }).click();
        await staffMatches(page, setupA);
      },
    );
  }
} catch (error) {
  failures++;
  console.error(
    error instanceof CheckFailure ? error.message : "Preparación fallida; detalle sensible omitido",
  );
} finally {
  await setupA.close();
  await setupB.close();
  await browser.close();
}
console.log(
  `${scenarios} escenarios; ${checks} comprobaciones; ${failures} fallos. Sin queries, cuerpos ni cookies en diagnósticos.`,
);
process.exitCode = failures ? 1 : 0;
