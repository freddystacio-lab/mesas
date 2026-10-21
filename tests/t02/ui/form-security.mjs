/**
 * Regresión crítica T02. Chromium real, fixtures locales, sin traces/HAR/storageState.
 * vp env exec -- node tests/t02/ui/form-security.mjs <módulo-playwright>
 * Capturas anónimas (solo acceso vacío) en .tmp/mesas-t02-form-security.
 * Los diagnósticos son etiquetas fijas; nunca se imprimen errores crudos de Playwright.
 */
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const BASE = "http://127.0.0.1:5182";
const MODULE = process.argv[2] ?? "playwright";
const { chromium } = await import(MODULE.includes("/") ? pathToFileURL(MODULE).href : MODULE);
const PASSWORD = "Fixture-Personal-2026!";
const INITIAL = "Inicial-Seguridad-2026!";
const CHANGED = "Nueva-Seguridad-2026!";
const WRONG = "Incorrecta-Seguridad-2026!";
const EMAIL = `ui-seguridad-${Date.now().toString(36)}@fixture.invalid`;
const SENTINEL = "Canario-Transporte-2026!";
const SENTINEL_EMAIL = "canario-transporte@fixture.invalid";
const sensitive = [PASSWORD, INITIAL, CHANGED, WRONG, EMAIL, SENTINEL, SENTINEL_EMAIL];
const directory = ".tmp/mesas-t02-form-security";
const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
let checks = 0;
let scenarios = 0;
let failures = 0;

class CheckFailure extends Error {}
function check(value, label) {
  checks++;
  if (!value) throw new CheckFailure(label);
}
function hasCredential(value) {
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Una URL malformada también se comprueba sin decodificar.
  }
  return (
    sensitive.some((secret) => value.includes(secret) || decoded.includes(secret)) ||
    /@fixture\.invalid|[?&](?:email|[^=&]*password)=/i.test(decoded)
  );
}
function routeKey(value) {
  const pathname = new URL(value, BASE).pathname;
  return [
    "/login",
    "/venues",
    "/admin/staff",
    "/api/staff",
    "/api/auth/sign-in/email",
    "/api/auth/change-password",
  ].includes(pathname)
    ? pathname
    : "[recurso interno]";
}

// Solo metadatos seguros. Los cuerpos de petición y cookies permanecen en memoria del browser.
function observe(page) {
  const expected = [];
  const unexpected = [];
  const requests = [];
  let networkConsole = 0;
  let otherConsole = 0;
  let pageErrors = 0;
  let expectedNetworkConsole = 0;
  let scriptFailures = 0;
  let allowedScriptFailures = false;
  let leak = false;
  page.on("request", (request) => {
    leak ||= hasCredential(request.url());
    if (request.method() === "POST") {
      requests.push({
        path: routeKey(request.url()),
        type: request.headers()["content-type"]?.split(";")[0],
        navigation: request.isNavigationRequest(),
      });
    }
  });
  page.on("framenavigated", (frame) => {
    leak ||= hasCredential(frame.url());
  });
  page.on("response", (response) => {
    const location = response.headers().location;
    if (location) leak ||= hasCredential(location);
    if (response.status() < 400) return;
    const request = response.request();
    const match = expected.find(
      (item) =>
        item.remaining > 0 &&
        item.path === new URL(response.url()).pathname &&
        item.status === response.status() &&
        item.method === request.method(),
    );
    if (match) {
      match.remaining--;
      expectedNetworkConsole++;
    } else {
      unexpected.push(`HTTP ${response.status()} ${request.method()} ${routeKey(response.url())}`);
    }
  });
  page.on("requestfailed", (request) => {
    if (allowedScriptFailures && request.resourceType() === "script") scriptFailures++;
    else unexpected.push("Solicitud interrumpida inesperada");
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource:")) networkConsole++;
    else otherConsole++;
  });
  page.on("pageerror", () => pageErrors++);
  return {
    requests,
    expect(status, method, path) {
      expected.push({ status, method, path, remaining: 1 });
    },
    allowBlockedScripts() {
      allowedScriptFailures = true;
    },
    verify() {
      check(!leak, "Credenciales detectadas en URL o redirección (contenido omitido)");
      check(unexpected.length === 0, `Fallos inesperados: ${unexpected.join(", ")}`);
      check(
        expected.every((item) => item.remaining === 0),
        "Falta una respuesta negativa esperada",
      );
      check(pageErrors === 0 && otherConsole === 0, "Error JavaScript o de consola inesperado");
      check(
        networkConsole <= expectedNetworkConsole + scriptFailures,
        "Error de recurso sin escenario negativo asociado",
      );
    },
  };
}

async function fresh(
  browser,
  { cookies = [], viewport = viewports.desktop, javaScriptEnabled = true } = {},
) {
  const context = await browser.newContext({ viewport, javaScriptEnabled, locale: "es-CL" });
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  return { context, page, audit: observe(page) };
}
async function ready(page) {
  await page.locator('form[data-form-ready="true"]').waitFor({ state: "visible" });
}
async function layout(page) {
  check(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Overflow horizontal en formulario",
  );
}
async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "commit" });
  await ready(page);
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}
async function run(label, work) {
  scenarios++;
  try {
    await work();
    console.log(`OK ${label}`);
  } catch (error) {
    failures++;
    console.error(
      `FALLO ${label}: ${error instanceof CheckFailure ? error.message : "operación de navegador fallida; detalle sensible omitido"}`,
    );
  }
}

const browser = await chromium.launch({ headless: true }).catch(() => {
  console.error("No se pudo iniciar Chromium; diagnóstico de arranque omitido.");
  process.exit(1);
});
let adminCookies;
let initialCookies;
try {
  await mkdir(directory, { recursive: true });
  await run("JS listo: acceso incorrecto/correcto y alta por clientes JSON", async () => {
    const { context, page, audit } = await fresh(browser);
    try {
      audit.expect(401, "POST", "/api/auth/sign-in/email");
      await login(page, "admin@fixture.invalid", WRONG);
      await page.locator(".mesas-alert--error").waitFor();
      await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page.waitForURL(`${BASE}/venues`);
      const select = await context.request.post(`${BASE}/api/venues/active`, {
        data: { venueId: "fixture-A" },
        headers: { Origin: BASE },
      });
      check(select.status() === 200, "No se pudo preparar el local sintético A");
      await page.goto(`${BASE}/admin/staff`, { waitUntil: "commit" });
      await ready(page);
      await page.getByLabel("Nombre", { exact: true }).fill("Persona sintética de seguridad");
      await page.getByLabel("Correo", { exact: true }).fill(EMAIL);
      await page.getByLabel("Contraseña inicial", { exact: true }).fill(INITIAL);
      await page.getByLabel("Rol en este local").selectOption("caja");
      const created = page.waitForResponse(
        (response) =>
          response.url() === `${BASE}/api/staff` && response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
      check((await created).status() === 201, "Alta JSON no creada");
      await page.locator(".mesas-alert--success").waitFor();
      check(
        (await page.getByLabel("Contraseña inicial", { exact: true }).inputValue()) === "",
        "La contraseña inicial no se limpió tras crear",
      );
      await layout(page);
      audit.expect(409, "POST", "/api/staff");
      await page.getByLabel("Nombre", { exact: true }).fill("Persona repetida sintética");
      await page.getByLabel("Correo", { exact: true }).fill(EMAIL);
      await page.getByLabel("Contraseña inicial", { exact: true }).fill(INITIAL);
      await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
      await page.locator(".mesas-alert--error").waitFor();
      check(
        audit.requests.length === 4 &&
          audit.requests.every((item) => item.type === "application/json" && !item.navigation),
        "Transporte hidratado distinto de JSON fetch",
      );
      adminCookies = await context.cookies();
      audit.verify();
    } finally {
      await context.close();
    }
  });

  await run("JS listo: acceso con contraseña inicial", async () => {
    check(!!adminCookies, "Preparación de alta pendiente");
    const { context, page, audit } = await fresh(browser);
    try {
      await login(page, EMAIL, INITIAL);
      await page.getByLabel("Nueva contraseña", { exact: true }).waitFor();
      await ready(page);
      initialCookies = await context.cookies();
      audit.verify();
    } finally {
      await context.close();
    }
  });

  const forms = [
    { name: "acceso", path: "/login", action: "/api/auth/sign-in/email", cookies: () => [] },
    {
      name: "cambio inicial",
      path: "/login",
      action: "/api/auth/change-password",
      cookies: () => initialCookies,
    },
    { name: "alta", path: "/admin/staff", action: "/api/staff", cookies: () => adminCookies },
  ];
  for (const [size, viewport] of Object.entries(viewports)) {
    for (const form of forms) {
      for (const mode of ["sin JS", "scripts retrasados", "scripts fallidos"]) {
        await run(`${form.name}, ${size}, ${mode}: bloqueo y fallback POST`, async () => {
          const cookies = form.cookies();
          check(!!cookies, "Preparación de sesión sintética pendiente");
          const { context, page, audit } = await fresh(browser, {
            viewport,
            cookies,
            javaScriptEnabled: mode !== "sin JS",
          });
          let release;
          const gate = new Promise((resolve) => {
            release = resolve;
          });
          try {
            if (mode !== "sin JS") {
              if (mode === "scripts fallidos") audit.allowBlockedScripts();
              await page.route("**/*", async (route) => {
                if (route.request().resourceType() !== "script") return route.continue();
                if (mode === "scripts fallidos") return route.abort();
                await gate;
                await route.continue().catch(() => {});
              });
            }
            await page.goto(BASE + form.path, { waitUntil: "commit" });
            const node = page.locator("form[data-form-ready]");
            await node.waitFor();
            check(
              (await node.getAttribute("data-form-ready")) === "false",
              "Formulario habilitado antes de hidratar",
            );
            check((await node.getAttribute("method")) === "post", "Falta método POST explícito");
            check(
              (await node.getAttribute("action")) === form.action,
              "Destino nativo distinto de ruta interna fija",
            );
            check(
              await node
                .locator("input, select, button")
                .evaluateAll((elements) =>
                  elements.every((element) => element.matches(":disabled")),
                ),
              "Control interactivo antes de hidratar",
            );
            check(
              await node.getByRole("status").isVisible(),
              "Falta aviso de disponibilidad sin JS",
            );
            await layout(page);
            if (form.name === "acceso" && mode === "sin JS") {
              await page.screenshot({
                path: `${directory}/disabled-${size}.png`,
                fullPage: true,
                mask: [page.locator("input")],
              });
            }
            // Click físico y Enter inmediatos: sin handlers, no debe salir ninguna petición.
            const box = await node.locator('button[type="submit"]').boundingBox();
            await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
            await page.keyboard.press("Enter");
            await page.waitForTimeout(150);
            check(
              audit.requests.length === 0,
              "El envío rápido antes de hidratar produjo una petición",
            );

            // Bypass deliberado del bloqueo: prueba el transporte HTML nativo con canarios.
            audit.expect(400, "POST", form.action);
            const fallback = page.waitForResponse(
              (response) =>
                response.url() === BASE + form.action && response.request().isNavigationRequest(),
            );
            await node.evaluate(
              (element, values) => {
                for (const control of element.querySelectorAll("input, select, button, fieldset"))
                  control.disabled = false;
                for (const input of element.querySelectorAll('input:not([type="radio"])'))
                  input.value = input.type === "email" ? values.email : values.password;
                HTMLFormElement.prototype.submit.call(element);
              },
              { email: SENTINEL_EMAIL, password: SENTINEL },
            );
            const response = await fallback;
            const body = await response.text();
            check(response.status() === 400, "El backend aceptó un formulario nativo sin JSON");
            check(
              !response.headers().location && !hasCredential(body),
              "Respuesta nativa expone credenciales o redirige",
            );
            check(
              audit.requests.length === 1 &&
                audit.requests[0].navigation &&
                audit.requests[0].type === "application/x-www-form-urlencoded",
              "Fallback distinto de POST nativo",
            );
            check(
              [...new URLSearchParams(response.request().postData() ?? "").values()].includes(
                SENTINEL,
              ),
              "No se ejercitó el cuerpo nativo con canario",
            );
            audit.verify();
          } finally {
            release();
            await context.close();
          }
        });
      }
    }
  }

  await run("Scripts retrasados: habilitación real y envío inmediato por JSON", async () => {
    const { context, page, audit } = await fresh(browser);
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    try {
      await page.route("**/*", async (route) => {
        if (route.request().resourceType() === "script") await gate;
        await route.continue().catch(() => {});
      });
      await page.goto(`${BASE}/login`, { waitUntil: "commit" });
      await page.locator('form[data-form-ready="false"]').waitFor();
      release();
      await ready(page);
      await page.getByLabel("Correo", { exact: true }).fill("admin@fixture.invalid");
      await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
      await page.getByLabel("Contraseña", { exact: true }).press("Enter");
      await page.waitForURL(`${BASE}/venues`);
      check(
        audit.requests.length === 1 &&
          audit.requests[0].type === "application/json" &&
          !audit.requests[0].navigation,
        "Envío rápido tras habilitar no usa cliente JSON",
      );
      audit.verify();
    } finally {
      release();
      await context.close();
    }
  });

  await run("JS listo: cambio inicial, selección automática y nuevo acceso", async () => {
    check(!!initialCookies, "Preparación de contraseña inicial pendiente");
    const { context, page, audit } = await fresh(browser, {
      cookies: initialCookies,
      viewport: viewports.mobile,
    });
    try {
      await page.goto(`${BASE}/login`, { waitUntil: "commit" });
      await ready(page);
      await page.getByLabel("Contraseña actual", { exact: true }).fill(INITIAL);
      await page.getByLabel("Nueva contraseña", { exact: true }).fill(CHANGED);
      await page.getByLabel("Repite la nueva contraseña", { exact: true }).fill(CHANGED);
      await page.getByRole("button", { name: "Guardar contraseña" }).click();
      await page.waitForURL(`${BASE}/venues`);
      await page.getByRole("heading", { name: "Tu local de trabajo", exact: true }).waitFor();
      check(
        (await page.locator(".mesas-summary").innerText()).includes("Caja"),
        "No se seleccionó automáticamente el único local con rol caja",
      );
      check(
        audit.requests.length === 1 &&
          audit.requests[0].type === "application/json" &&
          !audit.requests[0].navigation,
        "Cambio inicial no usa cliente JSON",
      );
      await layout(page);
      audit.verify();
    } finally {
      await context.close();
    }
    const next = await fresh(browser);
    try {
      next.audit.expect(401, "POST", "/api/auth/sign-in/email");
      await login(next.page, EMAIL, INITIAL);
      await next.page.locator(".mesas-alert--error").waitFor();
      await next.page.getByLabel("Contraseña", { exact: true }).fill(CHANGED);
      await next.page.getByRole("button", { name: "Entrar", exact: true }).click();
      await next.page.waitForURL(`${BASE}/venues`);
      next.audit.verify();
    } finally {
      await next.context.close();
    }
  });
} finally {
  await browser.close();
}
console.log(
  `${scenarios} escenarios; ${checks} comprobaciones; ${failures} fallos. Diagnósticos sin queries, cuerpos ni cookies.`,
);
process.exitCode = failures ? 1 : 0;
