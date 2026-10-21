/** Delta de contexto entre pestañas. Solo D1 sintético NUEVO, puerto exclusivo 5184.
 * vp env exec -- node tests/t02/ui/venue-context.mjs [--baseline]
 * Sin HAR, traces, storageState, cookies exportadas ni errores crudos.
 */
import { mkdir } from "node:fs/promises";
import { globSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:5184";
const HEADER = "X-Venue-Id";
const PASSWORD = "Fixture-Personal-2026!";
const directory = ".tmp/mesas-t02-venue-context";
const baseline = process.argv.includes("--baseline");
let checks = 0;
let scenarios = 0;
let phase = "inicio";
class CheckFailure extends Error {}
function check(value, label) {
  checks++;
  if (!value) throw new CheckFailure(label);
}
const files = globSync(".void/v3/d1/miniflare-D1DatabaseObject/*.sqlite").filter(
  (file) => !file.endsWith("/metadata.sqlite"),
);
check(files.length === 1, "Se exige un solo D1 NUEVO del worktree");
const db = new DatabaseSync(files[0], { readOnly: true });
function snapshot() {
  return JSON.stringify({
    staff: db.prepare("SELECT * FROM staff ORDER BY venue_id, user_id").all(),
    users: db.prepare('SELECT id, name, email FROM "user" ORDER BY id').all(),
    accounts: db.prepare("SELECT count(*) AS n FROM account").get(),
    markers: db.prepare("SELECT count(*) AS n FROM verification").get(),
  });
}
async function api(context, path, method = "GET", data, expected = 200, venueId) {
  const response = await context.request.fetch(BASE + path, {
    method,
    data,
    headers: { Origin: BASE, ...(venueId === undefined ? {} : { [HEADER]: venueId }) },
    timeout: 20000,
  });
  check(response.status() === expected, "Estado API inesperado (cuerpo omitido)");
  check(response.headers()["cache-control"]?.includes("no-store"), "Falta no-store");
  return response.json();
}
const signIn = (context, email) =>
  api(context, "/api/auth/sign-in/email", "POST", { email, password: PASSWORD });
const select = (context, venueId) => api(context, "/api/venues/active", "POST", { venueId });
const row = (page) =>
  page.locator(".mesas-person").filter({ has: page.locator("#role-fixture-multi") });
async function ready(page, venueId) {
  await page.locator('form[data-form-ready="true"]').waitFor();
  await page.waitForFunction(() => !document.querySelector('form button[type="submit"]')?.disabled);
  check(
    (await page.locator(".mesas-venue--active .mesas-venue__name").textContent()) ===
      `Local ${venueId.at(-1)} sintético`,
    "La vista no confirmó el local esperado",
  );
}
async function screenshot(page, label) {
  check(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Overflow horizontal",
  );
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
async function blocked(page) {
  check(
    (await page.locator(".mesas-person").count()) === 0,
    "Quedó personal anterior durante recuperación",
  );
  check(
    await page
      .locator("button, input, select")
      .evaluateAll((nodes) => nodes.every((node) => node.matches(":disabled"))),
    "Control habilitado durante recuperación",
  );
}
function observe(page) {
  let jsErrors = 0;
  let networkErrors = 0;
  let expectedErrors = 0;
  let unexpected = 0;
  let writes = 0;
  let sensitiveUrl = false;
  const preconditions = [];
  page.on("pageerror", () => jsErrors++);
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource:")) networkErrors++;
    else jsErrors++;
  });
  page.on("requestfailed", () => unexpected++);
  page.on("request", (request) => {
    const url = new URL(request.url());
    sensitiveUrl ||= /@fixture\.invalid|[?&](?:email|[^=&]*password)=/i.test(decodeURI(url.href));
    if (url.pathname.startsWith("/api/staff")) {
      preconditions.push(request.headers()[HEADER.toLowerCase()]);
      if (["POST", "PATCH"].includes(request.method())) writes++;
    }
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    if (response.status() === 409 && new URL(response.url()).pathname.startsWith("/api/staff"))
      expectedErrors++;
    else unexpected++;
  });
  return {
    get writes() {
      return writes;
    },
    verify() {
      check(jsErrors === 0, "Error JS inesperado");
      check(unexpected === 0, "Solicitud fallida inesperada");
      check(networkErrors <= expectedErrors, "Error de red/consola inesperado");
      check(!sensitiveUrl, "Dato sensible en URL");
      check(
        preconditions.every((value) => ["fixture-A", "fixture-B"].includes(value)),
        "Solicitud cliente sin local esperado",
      );
    },
  };
}
// Gates acotados: antes de enviar la solicitud o después de la respuesta REAL.
async function hold(page, path, before = false) {
  let release;
  let reached;
  let finished;
  let used = false;
  let failed = false;
  let closed = false;
  const gate = new Promise((resolve) => (release = resolve));
  const arrived = new Promise((resolve) => (reached = resolve));
  const done = new Promise((resolve) => (finished = resolve));
  const handler = async (route) => {
    if (used || route.request().method() !== "GET") return route.fallback();
    used = true;
    try {
      if (before) {
        reached();
        await gate;
        await route.continue();
      } else {
        const response = await route.fetch();
        reached();
        await gate;
        await route.fulfill({ response });
      }
    } catch {
      failed = true;
      reached();
    } finally {
      finished();
    }
  };
  await page.route(BASE + path, handler);
  return {
    release,
    async wait() {
      let timer;
      try {
        await Promise.race([
          arrived,
          new Promise(
            (_, reject) =>
              (timer = setTimeout(() => reject(new CheckFailure("Gate no alcanzado")), 20000)),
          ),
        ]);
      } finally {
        clearTimeout(timer);
      }
      check(!failed, "Gate fallido");
    },
    async close() {
      if (closed) return;
      closed = true;
      release();
      if (used) await done;
      await page.unroute(BASE + path, handler);
      check(!failed, "Entrega del gate fallida");
    },
  };
}
let browser;
try {
  await mkdir(directory, { recursive: true });
  browser = await chromium.launch({ headless: true, timeout: 20000 });
  const bootstrap = await browser.newContext();
  try {
    await signIn(bootstrap, "multi@fixture.invalid");
    await select(bootstrap, "fixture-B");
    await api(bootstrap, "/api/staff/fixture-admin", "PATCH", { role: "admin" }, 200, "fixture-B");
  } finally {
    await bootstrap.close();
  }

  for (const [size, viewport] of Object.entries({
    desktop: { width: 1440, height: 900 },
    mobile: { width: 390, height: 844 },
  })) {
    const context = await browser.newContext({ viewport, locale: "es-CL" });
    const page = await context.newPage();
    const other = await context.newPage();
    page.setDefaultTimeout(20000);
    other.setDefaultTimeout(20000);
    const audit = observe(page);
    const gates = [];
    const retain = async (...args) => {
      const gate = await hold(page, ...args);
      gates.push(gate);
      return gate;
    };
    async function showA() {
      await select(context, "fixture-A");
      await page.goto(BASE + "/admin/staff");
      await ready(page, "fixture-A");
    }
    async function otherSelectB() {
      await other.goto(BASE + "/venues");
      await other.locator('[data-venue-ready="true"]').waitFor();
      await other
        .locator(".mesas-venue")
        .filter({ hasText: "Local B sintético" })
        .getByRole("button")
        .click();
      await other
        .locator(".mesas-summary")
        .getByText("Local B sintético", { exact: true })
        .waitFor();
      check(
        (await api(context, "/api/venues/session")).activeVenue.id === "fixture-B",
        "Cookie no compartida entre pestañas",
      );
    }
    try {
      await signIn(context, "admin@fixture.invalid");
      await showA();
      await screenshot(page, `${baseline ? "before" : "after"}-${size}`);
      await otherSelectB();
      if (baseline) continue;

      phase = `${size}: precondiciones y ausencia de cambios`;
      console.log(phase);
      scenarios++;
      const before = snapshot();
      for (const venueId of [undefined, "../fixture-B", "fixture-C", "fixture-A"]) {
        const status = venueId === undefined || venueId.includes("/") ? 400 : 409;
        for (const [path, method, data] of [
          ["/api/staff", "GET", undefined],
          [
            "/api/staff",
            "POST",
            {
              mode: "create",
              name: "Alta rechazada",
              email: `blocked-${size}@fixture.invalid`,
              password: PASSWORD,
              role: "caja",
            },
          ],
          ["/api/staff", "POST", { mode: "link", email: "outside@fixture.invalid", role: "caja" }],
          ["/api/staff/fixture-multi", "PATCH", { active: false, role: "caja" }],
        ]) {
          const result = await api(context, path, method, data, status, venueId);
          check(
            result.error?.code === (status === 409 ? "VENUE_CONTEXT_CHANGED" : "INVALID_INPUT"),
            "Código de precondición incorrecto",
          );
          check(
            Object.keys(result).join() === "error",
            "Respuesta negativa contiene datos de personal",
          );
          check(snapshot() === before, "POST/PATCH rechazado alteró A/B, cuenta o marcador");
        }
      }
      // Un ID válido que coincide sigue sin otorgar autorización al rol caja.
      const caja = await browser.newContext();
      try {
        await signIn(caja, "caja@fixture.invalid");
        await select(caja, "fixture-A");
        await api(caja, "/api/staff/fixture-multi", "PATCH", { active: false }, 403, "fixture-A");
        check(snapshot() === before, "La precondición otorgó permisos");
      } finally {
        await caja.close();
      }

      for (const mode of ["patch", "create", "link"]) {
        phase = `${size}: UI obsoleta ${mode}`;
        console.log(phase);
        scenarios++;
        await showA();
        await otherSelectB();
        const unchanged = snapshot();
        const gate = await retain("/api/venues/session");
        const writesBefore = audit.writes;
        const responsePromise = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname.startsWith("/api/staff") &&
            response.request().method() === (mode === "patch" ? "PATCH" : "POST"),
        );
        if (mode === "patch") await row(page).getByRole("button").click();
        else {
          if (mode === "link") await page.locator('input[value="vincular"]').check();
          else {
            await page.getByLabel("Nombre", { exact: true }).fill("Alta obsoleta");
            await page.getByLabel("Contraseña inicial", { exact: true }).fill(PASSWORD);
          }
          await page
            .getByLabel("Correo", { exact: true })
            .fill(
              mode === "link" ? "outside@fixture.invalid" : `ui-blocked-${size}@fixture.invalid`,
            );
          await page
            .getByRole("button", {
              name: mode === "link" ? "Vincular cuenta" : "Crear cuenta",
              exact: true,
            })
            .click();
        }
        const rejected = await responsePromise;
        check(
          rejected.status() === 409 &&
            (await rejected.json()).error.code === "VENUE_CONTEXT_CHANGED",
          "Escritura obsoleta UI aceptada",
        );
        check(
          rejected.request().headers()[HEADER.toLowerCase()] === "fixture-A",
          "UI no envió A visible",
        );
        await gate.wait();
        await blocked(page);
        check(snapshot() === unchanged, "Escritura UI obsoleta alteró A/B");
        await screenshot(page, `recovery-${mode}-${size}`);
        gate.release();
        await ready(page, "fixture-B");
        check(
          (await page.getByLabel("Correo", { exact: true }).inputValue()) === "",
          "Formulario obsoleto sobrevivió al conflicto",
        );
        check(audit.writes === writesBefore + 1, "La UI reenvió la escritura automáticamente");
        check(snapshot() === unchanged, "Recuperación alteró A/B");
        await gate.close();
      }

      phase = `${size}: cambia contexto antes de cargar lista`;
      console.log(phase);
      scenarios++;
      await showA();
      const load = await retain("/api/staff", true);
      await page
        .locator(".mesas-venue")
        .filter({ hasText: "Local B sintético" })
        .getByRole("button")
        .click();
      await load.wait();
      await select(context, "fixture-A");
      const listConflict = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/staff" && response.status() === 409,
      );
      load.release();
      await listConflict;
      await ready(page, "fixture-A");
      const expectedA = await api(context, "/api/staff", "GET", undefined, 200, "fixture-A");
      check(
        (await page.locator(".mesas-person").count()) === expectedA.length,
        "Lista/contexto mezclados tras carga conflictiva",
      );
      await load.close();

      phase = `${size}: contexto cambia con respuesta de lista en vuelo`;
      console.log(phase);
      scenarios++;
      const inFlight = await retain("/api/staff");
      await page
        .locator(".mesas-venue")
        .filter({ hasText: "Local B sintético" })
        .getByRole("button")
        .click();
      await inFlight.wait();
      await select(context, "fixture-A");
      inFlight.release();
      await ready(page, "fixture-B");
      const unchanged = snapshot();
      const lateConflict = page.waitForResponse(
        (response) => response.request().method() === "PATCH" && response.status() === 409,
      );
      await row(page).getByRole("button").click();
      await lateConflict;
      await ready(page, "fixture-A");
      check(snapshot() === unchanged, "Lista B en vuelo permitió escribir A");
      await inFlight.close();

      phase = `${size}: operación explícita tras recuperación`;
      console.log(phase);
      scenarios++;
      const original = await api(context, "/api/staff", "GET", undefined, 200, "fixture-A");
      const originalTarget = original.find((person) => person.userId === "fixture-multi");
      const bBefore = db
        .prepare("SELECT * FROM staff WHERE venue_id='fixture-B' ORDER BY user_id")
        .all();
      await row(page).getByRole("button").click();
      await row(page).getByRole("button", { name: "Reactivar", exact: true }).waitFor();
      await ready(page, "fixture-A");
      check(
        db
          .prepare(
            "SELECT active FROM staff WHERE venue_id='fixture-A' AND user_id='fixture-multi'",
          )
          .get().active === 0,
        "PATCH confirmado no cambió A",
      );
      check(
        JSON.stringify(
          db.prepare("SELECT * FROM staff WHERE venue_id='fixture-B' ORDER BY user_id").all(),
        ) === JSON.stringify(bBefore),
        "PATCH confirmado tocó B",
      );
      await api(
        context,
        "/api/staff/fixture-multi",
        "PATCH",
        { active: originalTarget.active },
        200,
        "fixture-A",
      );
      // Alta y vinculación normales con precondición confirmada, exclusivamente en A.
      const email = `confirmed-${size}-${Date.now()}@fixture.invalid`;
      const created = await api(
        context,
        "/api/staff",
        "POST",
        { mode: "create", name: "Alta confirmada", email, password: PASSWORD, role: "caja" },
        201,
        "fixture-A",
      );
      check(
        db.prepare("SELECT venue_id FROM staff WHERE user_id=?").get(created.userId).venue_id ===
          "fixture-A",
        "Alta confirmada en local incorrecto",
      );
      if (size === "desktop")
        await api(
          context,
          "/api/staff",
          "POST",
          { mode: "link", email: "outside@fixture.invalid", role: "mesero" },
          201,
          "fixture-A",
        );
      check(
        JSON.stringify(
          db.prepare("SELECT * FROM staff WHERE venue_id='fixture-B' ORDER BY user_id").all(),
        ) === JSON.stringify(bBefore),
        "POST confirmado tocó B",
      );
      await screenshot(page, `confirmed-${size}`);
      audit.verify();
      console.log(`${size}: delta de contexto OK`);
    } finally {
      for (const gate of gates) await gate.close();
      await context.close();
    }
  }
  console.log(JSON.stringify({ baseline, scenarios, checks, status: "OK", artifacts: directory }));
} catch (error) {
  console.error(
    JSON.stringify({
      status: "FAIL",
      phase,
      checks,
      reason:
        error instanceof CheckFailure
          ? error.message
          : `Fallo de ejecución (${error?.name ?? "desconocido"}); detalle sensible omitido`,
    }),
  );
  process.exitCode = 1;
} finally {
  db.close();
  await browser?.close();
}
