/**
 * Verificación de interfaz de T02 (fase B) con Playwright y el navegador real.
 *
 * Uso (Node 24 del proyecto):
 *   vp env exec -- node tests/t02/ui/t02-ui.mjs [ruta-del-modulo-playwright]
 *
 * Variables opcionales:
 *   PLAYWRIGHT_MODULE  ruta al módulo de Playwright (por defecto "playwright")
 *   BASE_URL           base del servidor (por defecto http://127.0.0.1:5182)
 *   CAPTURE_PHASE      "antes" | "despues" | "suite" (por defecto "suite")
 *   CAPTURE_LABEL      carpeta de capturas dentro de docs/capturas/t02
 *                      (por defecto "antes", "despues" o "final" según la fase)
 *
 * Alcance: solo pantallas de T02 con fixtures sintéticos de tests/t02/fixtures.ts.
 * No se imprimen cookies, tokens, cabeceras, cuerpos ni consultas de credenciales.
 * No se generan HAR, trazas ni storageState. Solo lectura y escritura de fixtures
 * sintéticos del D1 local de este worktree.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const playwrightSpec = process.env.PLAYWRIGHT_MODULE ?? process.argv[2] ?? "playwright";
const BASE_URL = (process.env.BASE_URL ?? "http://127.0.0.1:5182").replace(/\/+$/, "");
const PHASE = (process.env.CAPTURE_PHASE ?? "suite").toLowerCase();
const LABEL = (process.env.CAPTURE_LABEL ?? (PHASE === "suite" ? "final" : PHASE)).replace(
  /[^a-zA-Z0-9._-]/g,
  "-",
);
const CAPTURE_DIR = path.resolve(process.cwd(), "docs/capturas/t02", LABEL);
const ONLY_VISUAL = PHASE === "antes" || PHASE === "despues";

const FIXTURE_PASSWORD = "Fixture-Personal-2026!";
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

// Contenido sintético estable para las capturas de contenido largo.
// El nombre tiene exactamente 80 caracteres y ningún espacio: es el peor caso válido
// para el ancho de la fila, porque no tiene puntos de corte natural.
const LONG_NAME =
  "PersonaSinteticaSinEspaciosDeOchentaCaracteresParaElCasoPeorDeDesbordeHorizontal";
const LONG_EMAIL = `ui-largo80-${"largo".repeat(10)}@fixture.invalid`;
const LONG_PASSWORD = "Clave-Largo-UI-2026!";
// Persona de una corrida anterior, con otro correo: se deja desactivada para no mezclar.
const LEGACY_LONG_EMAIL = `ui-largo-${"largo".repeat(11)}@fixture.invalid`;
if (LONG_NAME.length !== 80 || /\s/.test(LONG_NAME)) {
  console.error("El nombre sintético largo debe tener 80 caracteres y ningún espacio.");
  process.exit(1);
}

const playwright = await import(
  playwrightSpec.startsWith(".") || playwrightSpec.includes("/")
    ? pathToFileURL(path.resolve(playwrightSpec)).href
    : playwrightSpec
);
const { chromium } = playwright;

await mkdir(CAPTURE_DIR, { recursive: true });

let scenario = "sin escenario";
const failures = [];
const findings = [];
let checks = 0;
let scenarios = 0;

/** Redacta URL, correos, consultas de credenciales y secuencias largas. */
function sanitize(text) {
  return String(text ?? "")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/[?&][^\s"']*(password|email|token|correo|clave)=[^&\s"']*/gi, "[consulta]")
    .replace(/[\w.+-]+@[\w.-]+\.\w+/g, "[correo]")
    .replace(/\b[0-9a-f]{16,}\b/gi, "[dato]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

function check(condition, label) {
  checks++;
  if (condition) return true;
  failures.push(`[${scenario}] ${label}`);
  console.error(`  FALLA ${label}`);
  return false;
}

/** Error de comprobación con etiqueta fija: nunca imprime contenido de la página. */
class CheckFailure extends Error {}

function requireCheck(condition, label) {
  if (!condition) throw new CheckFailure(label);
}

/**
 * Observa la red de una página. Registra método, pathname y estado; distingue
 * respuestas negativas previstas de errores de JavaScript y de fallos de red.
 */
function observe(page, { allowNetworkFailures = false } = {}) {
  const requests = [];
  const jsErrors = [];
  const unexpected = [];
  const declared = new Map();
  let resourceErrors = 0;
  let leak = false;

  page.on("request", (request) => {
    const href = decodeURI(request.url());
    if (/@fixture\.invalid|[?&][^=&]*(password|email|token)=/i.test(href)) leak = true;
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    const method = response.request().method();
    const status = response.status();
    requests.push({ method, path: url.pathname, status });
    if (status < 400) return;
    const key = `${status} ${method} ${url.pathname}`;
    const entry = declared.get(key);
    if (entry) entry.seen++;
    else unexpected.push(key);
  });
  page.on("requestfailed", (request) => {
    const text = request.failure()?.errorText ?? "";
    if (text.includes("ERR_ABORTED")) return; // navegación que cancela una petición en vuelo
    unexpected.push(`red ${request.method()} ${new URL(request.url()).pathname}`);
  });
  page.on("pageerror", (error) => jsErrors.push(sanitize(error?.message ?? error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    // Chromium registra así las respuestas HTTP negativas: no son errores de JavaScript.
    if (text.startsWith("Failed to load resource:")) {
      resourceErrors++;
      return;
    }
    jsErrors.push(sanitize(text));
  });

  return {
    requests,
    /** Declara una respuesta negativa esperada: estado, método y pathname. */
    expectNegative(status, method, pathname, count = 1) {
      declared.set(`${status} ${method} ${pathname}`, { count, seen: 0 });
    },
    summary() {
      const grouped = new Map();
      for (const item of requests) {
        const key = `${item.method} ${item.path} ${item.status}`;
        grouped.set(key, (grouped.get(key) ?? 0) + 1);
      }
      const expected = [...declared.entries()].map(
        ([key, entry]) => `${key} x${entry.count} (vistas ${entry.seen})`,
      );
      return {
        line: [...grouped.entries()].map(([key, count]) => `${key} x${count}`).join(" | "),
        expected: expected.join(" | "),
      };
    },
    verify(label) {
      check(!leak, `${label}: sin credenciales en las URLs`);
      check(jsErrors.length === 0, `${label}: sin errores de JavaScript (${jsErrors.join(" | ")})`);
      if (!allowNetworkFailures) {
        check(
          unexpected.length === 0,
          `${label}: sin respuestas ni solicitudes fallidas inesperadas (${unexpected.join(" | ")})`,
        );
      }
      for (const [key, entry] of declared) {
        check(
          entry.seen === entry.count,
          `${label}: respuesta negativa esperada ${key} (vistas ${entry.seen} de ${entry.count})`,
        );
      }
      const allowed = [...declared.values()].reduce((total, entry) => total + entry.count, 0);
      check(
        resourceErrors <= allowed * 2,
        `${label}: avisos de recurso fallido fuera de rango (${resourceErrors})`,
      );
    },
  };
}

async function newPage(browser, viewport, options) {
  const context = await browser.newContext({ viewport, locale: "es-CL" });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const observer = observe(page, options);
  return { context, page, observer };
}

/** Espera la señal real de disponibilidad del formulario, no una pausa. */
async function waitFormReady(page) {
  await page.locator('form[data-form-ready="true"]').waitFor({ state: "visible" });
}

/** Espera la señal real de disponibilidad de la pantalla de locales. */
async function waitVenueReady(page) {
  await page.locator('[data-venue-ready="true"]').waitFor({ state: "visible" });
}

async function capture(page, name) {
  const file = path.join(CAPTURE_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(`  captura ${path.relative(process.cwd(), file)}`);
}

/** Medición de desborde y de objetivos táctiles. Devuelve datos, nunca contenido. */
async function measure(page) {
  return await page.evaluate(() => {
    const doc = document.documentElement;
    const viewport = doc.clientWidth;
    const wide = [];
    for (const element of document.querySelectorAll("body *")) {
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.right > viewport + 1) {
        const className = (element.getAttribute("class") ?? "").split(" ")[0];
        wide.push(`${element.tagName.toLowerCase()}.${className}`);
      }
    }
    const small = [];
    const targets = document.querySelectorAll(
      "button, a.mesas-button, input.mesas-input, select.mesas-select, label.mesas-option",
    );
    for (const element of targets) {
      const box = element.getBoundingClientRect();
      if (box.height > 0 && box.height < 43.5) {
        const className = (element.getAttribute("class") ?? "").split(" ")[0];
        small.push(`${element.tagName.toLowerCase()}.${className}:${Math.round(box.height)}px`);
      }
    }
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: viewport,
      wide: [...new Set(wide)].slice(0, 5),
      small: [...new Set(small)].slice(0, 5),
    };
  });
}

/** Anillo de foco del elemento activo: solo medidas, sin texto. */
async function focusRing(page) {
  return await page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    return {
      tag: element.tagName.toLowerCase(),
      id: element.id || null,
      outline: Number.parseFloat(style.outlineWidth) || 0,
      shadow: style.boxShadow !== "none" && style.boxShadow !== "",
    };
  });
}

/** Avanza con el tabulador hasta encontrar un elemento que cumpla el criterio. */
async function tabUntil(page, matches, max = 12) {
  for (let index = 0; index < max; index++) {
    await page.keyboard.press("Tab");
    const active = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        text: (element.textContent ?? "").trim().slice(0, 40),
      };
    });
    if (active && matches(active)) return active;
  }
  return null;
}

async function signIn(page, email, password) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
  await waitFormReady(page);
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.locator('form button[type="submit"]').click();
}

async function signInAndWait(page, email, password) {
  const events = [];
  const onResponse = (response) => {
    const url = new URL(response.url());
    if (
      url.pathname === "/api/auth/sign-in/email" ||
      url.pathname === "/api/venues/session" ||
      url.pathname === "/venues"
    ) {
      events.push(`${response.request().method()} ${url.pathname} ${response.status()}`);
    }
  };
  page.on("response", onResponse);
  try {
    await signIn(page, email, password);
    await page.waitForURL(/\/venues/, { timeout: 20000, waitUntil: "domcontentloaded" });
    await waitVenueReady(page);
  } catch (error) {
    const pathname = new URL(page.url()).pathname;
    const formReady = await page
      .locator('form[data-form-ready="true"]')
      .isVisible()
      .catch(() => false);
    const venueReady = await page
      .locator('[data-venue-ready="true"]')
      .isVisible()
      .catch(() => false);
    console.error(`  diagnóstico acceso: path=${pathname} form=${formReady} locales=${venueReady}`);
    console.error(`  diagnóstico red: ${events.join(" | ") || "sin respuestas observadas"}`);
    throw error;
  } finally {
    page.off("response", onResponse);
  }
}

async function selectVenue(page, venueName) {
  const row = page.locator(".mesas-venue", { hasText: venueName }).first();
  await row.getByRole("button").click();
  await page.getByText("Ahora trabajas en").waitFor({ state: "visible", timeout: 20000 });
}

async function openStaff(page) {
  await page.getByRole("link", { name: "Administrar personal" }).click();
  await page.waitForURL(/\/admin\/staff/, { timeout: 20000 });
  await waitFormReady(page);
}

function staffRow(page, email) {
  return page.locator(".mesas-person").filter({ hasText: email }).first();
}

/** Estado visible del local activo: nombre y rol, leídos de la pantalla. */
async function activeVenueState(page) {
  const summary = page.locator(".mesas-summary");
  if ((await summary.count()) === 0) return { name: null, role: null };
  const text = await summary.innerText();
  return {
    name: text.includes("Local A sintético")
      ? "Local A sintético"
      : text.includes("Local B sintético")
        ? "Local B sintético"
        : null,
    role: text.includes("Administrador")
      ? "Administrador"
      : text.includes("Caja")
        ? "Caja"
        : text.includes("Mesero")
          ? "Mesero"
          : null,
  };
}

async function run(name, fn) {
  scenarios++;
  scenario = name;
  console.log(`\n== ${name}`);
  try {
    await fn();
    console.log(`  OK ${name}`);
  } catch (error) {
    const detail =
      error instanceof CheckFailure ? error.message : sanitize(error?.message ?? String(error));
    failures.push(`[${name}] ${detail}`);
    console.error(`  FALLA ${detail}`);
  }
}

const browser = await chromium.launch({ headless: true }).catch(() => {
  console.error("No se pudo iniciar Chromium; detalle omitido.");
  process.exit(1);
});

try {
  // ------------------------------------------------------------------
  // Preparación mínima: la persona de contenido largo, reutilizada entre fases.
  // ------------------------------------------------------------------
  let prepared = false;
  try {
    const prepare = await newPage(browser, VIEWPORTS.desktop);
    await prepare.page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await waitFormReady(prepare.page);
    await prepare.page.getByLabel("Correo", { exact: true }).fill("admin@fixture.invalid");
    await prepare.page.getByLabel("Contraseña", { exact: true }).fill(FIXTURE_PASSWORD);
    await prepare.page.locator('form button[type="submit"]').click();
    await prepare.page.waitForURL(/\/venues/, { timeout: 20000 });
    await waitVenueReady(prepare.page);
    await selectVenue(prepare.page, "Local A sintético");
    await openStaff(prepare.page);
    const longExists = await staffRow(prepare.page, LONG_EMAIL).count();
    if (longExists === 0) {
      await prepare.page.getByLabel("Nombre", { exact: true }).fill(LONG_NAME);
      await prepare.page.getByLabel("Correo", { exact: true }).fill(LONG_EMAIL);
      await prepare.page.getByLabel("Contraseña inicial", { exact: true }).fill(LONG_PASSWORD);
      await prepare.page.getByLabel("Rol en este local").selectOption("mesero");
      await prepare.page.getByRole("button", { name: "Crear cuenta" }).click();
      await prepare.page
        .locator(".mesas-alert--success")
        .waitFor({ state: "visible", timeout: 20000 });
    }
    // La persona de una corrida previa se desactiva: no se borra historial.
    const legacyRow = staffRow(prepare.page, LEGACY_LONG_EMAIL);
    if ((await legacyRow.count()) === 1) {
      const deactivate = legacyRow.getByRole("button", { name: "Desactivar", exact: true });
      if ((await deactivate.count()) === 1) {
        await deactivate.click();
        await prepare.page
          .locator(".mesas-alert--success")
          .filter({ hasText: "quedó desactivado" })
          .waitFor({ state: "visible", timeout: 20000 });
      }
    }
    prepare.observer.verify("preparación");
    prepared = true;
    await prepare.context.close();
  } catch (error) {
    const detail = sanitize(error?.message ?? String(error));
    failures.push(`[preparación] ${detail}`);
    console.error(`  FALLA preparación: ${detail}`);
  }
  if (!prepared) throw new CheckFailure("no se pudo preparar la persona de contenido largo");

  // ------------------------------------------------------------------
  // Bloque visual: capturas y mediciones de escritorio y móvil.
  // ------------------------------------------------------------------
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    const { context, page, observer } = await newPage(browser, viewport);
    await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await waitFormReady(page);
    await capture(page, `login-${size}`);
    const loginMetrics = await measure(page);
    const venues = await newPage(browser, viewport);
    await signInAndWait(venues.page, "admin@fixture.invalid", FIXTURE_PASSWORD);
    await selectVenue(venues.page, "Local A sintético");
    await capture(venues.page, `venues-${size}`);
    const venuesMetrics = await measure(venues.page);
    await openStaff(venues.page);
    await capture(venues.page, `staff-${size}`);
    const staffMetrics = await measure(venues.page);
    // Detalle del contenido largo: la fila completa de la persona sintética.
    const longRow = staffRow(venues.page, LONG_EMAIL);
    if ((await longRow.count()) === 1) {
      const file = path.join(CAPTURE_DIR, `staff-largo-${size}.png`);
      await longRow.screenshot({ path: file });
      console.log(`  captura ${path.relative(process.cwd(), file)}`);
    }
    await venues.context.close();
    await context.close();

    for (const [label, metrics] of [
      ["acceso", loginMetrics],
      ["locales", venuesMetrics],
      ["personal (incluye la fila de contenido largo)", staffMetrics],
    ]) {
      const overflow = metrics.scrollWidth > metrics.clientWidth + 1 || metrics.wide.length > 0;
      console.log(
        `  medida ${size} ${label}: desborde=${overflow ? "si" : "no"} (${metrics.scrollWidth}/${metrics.clientWidth}) objetivos<44px=${metrics.small.length}`,
      );
      if (overflow) {
        findings.push(
          `desborde horizontal en ${size} · ${label} (${metrics.wide.join(", ") || "documento"})`,
        );
      }
      if (metrics.small.length > 0) {
        findings.push(
          `objetivos táctiles pequeños en ${size} · ${label}: ${metrics.small.join(", ")}`,
        );
      }
      if (!ONLY_VISUAL) {
        check(!overflow, `${size} ${label}: sin desbordamiento horizontal`);
        check(metrics.small.length === 0, `${size} ${label}: objetivos táctiles de al menos 44px`);
      }
    }
    observer.verify(`capturas ${size}`);
  }

  if (ONLY_VISUAL) {
    console.log("\nFase visual completada: la línea base no exige comprobaciones de interfaz.");
  }

  // ------------------------------------------------------------------
  // Suite funcional de fase B.
  // ------------------------------------------------------------------
  if (!ONLY_VISUAL) {
    await run("Acceso con credenciales incorrectas", async () => {
      for (const [size, viewport] of Object.entries(VIEWPORTS)) {
        const { context, page, observer } = await newPage(browser, viewport);
        await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
        await waitFormReady(page);
        requireCheck(
          (await page.locator("h1").innerText()).includes("Iniciar sesión"),
          "no se muestra el formulario de acceso",
        );
        await page.getByLabel("Correo", { exact: true }).fill("admin@fixture.invalid");
        await page.getByLabel("Contraseña", { exact: true }).fill("Clave-Equivocada-2026!");
        // La respuesta negativa se declara antes de disparar la acción.
        observer.expectNegative(401, "POST", "/api/auth/sign-in/email");
        await page.locator('form button[type="submit"]').click();
        const alert = page.locator(".mesas-alert--error");
        await alert.waitFor({ state: "visible", timeout: 20000 });
        requireCheck(
          (await alert.innerText()).includes("no son correctos"),
          "no se avisa que las credenciales no son correctas",
        );
        requireCheck(
          (await page.locator("h1").innerText()).includes("Iniciar sesión"),
          "sale del formulario de acceso tras un fallo",
        );
        await capture(page, `login-error-${size}`);
        observer.verify(`acceso incorrecto ${size}`);
        await context.close();
      }
    });

    await run("Acceso correcto, persistencia y cierre de sesión", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      requireCheck(
        page.url().endsWith("/venues"),
        "el acceso correcto no lleva a la pantalla de locales",
      );
      requireCheck(
        (await page.locator("h1").innerText()).includes("Elige tu local de trabajo"),
        "con dos locales no se pide elegir uno",
      );
      await page.reload({ waitUntil: "load" });
      await waitVenueReady(page);
      requireCheck(!page.url().endsWith("/login"), "la sesión no sobrevive a la recarga");
      requireCheck(
        (await page.locator("h1").innerText()).includes("Elige tu local de trabajo"),
        "tras recargar deja de pedir elegir local",
      );
      await page.getByRole("button", { name: "Salir", exact: true }).click();
      await page.waitForURL(/\/login/, { timeout: 20000 });
      requireCheck(
        (await page.locator("h1").innerText()).includes("Iniciar sesión"),
        "no vuelve al acceso después de salir",
      );
      await page.goto(`${BASE_URL}/venues`, { waitUntil: "load" });
      requireCheck(page.url().endsWith("/login"), "sin sesión, /venues no devuelve al acceso");
      observer.verify("acceso correcto");
      await context.close();
    });

    await run("Selección automática con un único local", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin2@fixture.invalid", FIXTURE_PASSWORD);
      const state = await activeVenueState(page);
      requireCheck(
        (await page.locator("h1").innerText()).includes("Tu local de trabajo"),
        "con un único local no se muestra el local activo",
      );
      requireCheck(state.name === "Local A sintético", "el local activo no es el único que tiene");
      requireCheck(state.role === "Administrador", "el rol activo no es el del contrato");
      requireCheck(
        (await page.getByRole("link", { name: "Administrar personal" }).count()) === 1,
        "con rol de administrador no aparece la administración de personal",
      );
      await context.close();

      const other = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(other.page, "caja@fixture.invalid", FIXTURE_PASSWORD);
      const otherState = await activeVenueState(other.page);
      requireCheck(
        (await other.page.locator("h1").innerText()).includes("Tu local de trabajo"),
        "con un único local de rol caja no se muestra el local activo",
      );
      requireCheck(otherState.role === "Caja", "el rol visible de caja no es Caja");
      requireCheck(
        (await other.page.getByRole("link", { name: "Administrar personal" }).count()) === 0,
        "un rol sin permiso de personal ve la administración",
      );
      other.observer.verify("selección automática");
      await other.context.close();
      observer.verify("selección automática");
    });

    await run("Elección de local y cambio de permisos", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "multi@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      const inA = await activeVenueState(page);
      requireCheck(inA.role === "Mesero", "en el local A el rol no es mesero");
      requireCheck(
        (await page.getByRole("link", { name: "Administrar personal" }).count()) === 0,
        "un mesero ve la administración de personal",
      );
      await selectVenue(page, "Local B sintético");
      const inB = await activeVenueState(page);
      requireCheck(inB.role === "Administrador", "en el local B el rol no es administrador");
      requireCheck(
        (await page.getByRole("link", { name: "Administrar personal" }).count()) === 1,
        "con permisos de administrador no aparece la administración de personal",
      );
      await capture(page, "venues-activo-desktop");
      await openStaff(page);
      requireCheck(
        (await page.locator(".mesas-person").count()) === 2,
        "el listado no corresponde al personal del local B",
      );
      requireCheck(
        (await page.locator(".mesas-page__lead").innerText()).includes("Local B sintético"),
        "la administración no corresponde al local activo",
      );
      observer.verify("cambio de permisos");
      await context.close();
    });

    await run("Alta de personal y contenido largo", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      await openStaff(page);
      requireCheck(
        (await staffRow(page, LONG_EMAIL).count()) === 1,
        "la persona con contenido largo no aparece en el listado",
      );
      const longText = await staffRow(page, LONG_EMAIL).innerText();
      requireCheck(longText.includes(LONG_NAME), "el nombre largo no se muestra completo");
      requireCheck(longText.includes(LONG_EMAIL), "el correo largo no se muestra completo");
      await capture(page, "staff-largo-desktop");
      const metrics = await measure(page);
      check(
        metrics.scrollWidth <= metrics.clientWidth + 1 && metrics.wide.length === 0,
        `el contenido largo no desborda en escritorio (${metrics.wide.join(", ") || "documento"})`,
      );
      observer.verify("alta de personal");
      await context.close();
    });

    await run("Vincular cuenta existente y conflicto de alta", async () => {
      const stamp = Date.now().toString(36);
      const linkEmail = `ui-vinculo-${stamp}@fixture.invalid`;
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "multi@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local B sintético");
      await openStaff(page);
      await page.getByLabel("Nombre", { exact: true }).fill("Persona para vincular");
      await page.getByLabel("Correo", { exact: true }).fill(linkEmail);
      await page.getByLabel("Contraseña inicial", { exact: true }).fill("Clave-Vinculo-UI-2026!");
      await page.getByLabel("Rol en este local").selectOption("mesero");
      await page.getByRole("button", { name: "Crear cuenta" }).click();
      await page.locator(".mesas-alert--success").waitFor({ state: "visible", timeout: 20000 });
      observer.verify("crear cuenta para vincular");
      await context.close();

      const admin = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(admin.page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(admin.page, "Local A sintético");
      await openStaff(admin.page);
      await admin.page.getByLabel("Nombre", { exact: true }).fill("Repetida");
      await admin.page.getByLabel("Correo", { exact: true }).fill("caja@fixture.invalid");
      await admin.page
        .getByLabel("Contraseña inicial", { exact: true })
        .fill("Clave-Repetida-UI-2026!");
      // El conflicto se declara antes de disparar el alta.
      admin.observer.expectNegative(409, "POST", "/api/staff");
      await admin.page.getByRole("button", { name: "Crear cuenta" }).click();
      const conflict = admin.page.locator(".mesas-alert--error");
      await conflict.waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await conflict.innerText()).includes("ya existe"),
        "no avisa que la cuenta ya existe",
      );
      await admin.page.getByRole("radio", { name: /Vincular cuenta existente/ }).check();
      await admin.page.getByLabel("Correo", { exact: true }).fill(linkEmail);
      await admin.page.getByLabel("Rol en este local").selectOption("caja");
      await admin.page.getByRole("button", { name: "Vincular cuenta" }).click();
      await admin.page
        .locator(".mesas-alert--success")
        .waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await staffRow(admin.page, linkEmail).count()) === 1,
        "la cuenta vinculada no aparece en el listado del local",
      );
      await capture(admin.page, "staff-vincular-desktop");
      admin.observer.verify("conflicto de alta");
      await admin.context.close();
    });

    await run("Cambio de rol, desactivación, reactivación y último administrador", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      await openStaff(page);
      // El rechazo del último administrador se declara antes de dispararlo.
      observer.expectNegative(409, "PATCH", "/api/staff/fixture-admin");

      await staffRow(page, "multi@fixture.invalid").locator("select").selectOption("caja");
      await page
        .locator(".mesas-alert--success")
        .filter({ hasText: "ahora es Caja" })
        .waitFor({ state: "visible", timeout: 20000 });
      check(true, "confirma el cambio de rol");
      await staffRow(page, "multi@fixture.invalid").locator("select").selectOption("mesero");
      await page
        .locator(".mesas-alert--success")
        .filter({ hasText: "ahora es Mesero" })
        .waitFor({ state: "visible", timeout: 20000 });
      check(true, "confirma el cambio de rol de vuelta");

      await staffRow(page, "admin2@fixture.invalid")
        .getByRole("button", { name: "Desactivar", exact: true })
        .click();
      await page
        .locator(".mesas-alert--success")
        .filter({ hasText: "quedó desactivado" })
        .waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await staffRow(page, "admin2@fixture.invalid").innerText()).includes("Inactivo"),
        "la persona desactivada no queda marcada como inactiva",
      );

      await staffRow(page, "admin@fixture.invalid")
        .getByRole("button", { name: "Desactivar", exact: true })
        .click();
      const error = page.locator(".mesas-alert--error");
      await error.waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await error.innerText()).includes("administrador activo"),
        "no avisa que el local debe conservar un administrador activo",
      );
      requireCheck(
        (await staffRow(page, "admin@fixture.invalid").innerText()).includes("Activo"),
        "el último administrador queda desactivado pese al error",
      );
      await capture(page, "staff-error-ultimo-admin-desktop");

      await staffRow(page, "admin2@fixture.invalid")
        .getByRole("button", { name: "Reactivar", exact: true })
        .click();
      await page
        .locator(".mesas-alert--success")
        .filter({ hasText: "quedó activo" })
        .waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await staffRow(page, "admin2@fixture.invalid").innerText()).includes("Activo"),
        "la persona reactivada no vuelve a estar activa",
      );
      observer.verify("último administrador");
      await context.close();
    });

    await run("Cambio de contraseña inicial", async () => {
      const stamp = Date.now().toString(36);
      const email = `ui-nuevo-${stamp}@fixture.invalid`;
      const initial = "Clave-Inicial-UI-2026!";
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      await openStaff(page);
      await page.getByLabel("Nombre", { exact: true }).fill("Persona UI sintética");
      await page.getByLabel("Correo", { exact: true }).fill(email);
      await page.getByLabel("Contraseña inicial", { exact: true }).fill(initial);
      await page.getByLabel("Rol en este local").selectOption("caja");
      await page.getByRole("button", { name: "Crear cuenta" }).click();
      await page.locator(".mesas-alert--success").waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await staffRow(page, email).count()) === 1,
        "la persona creada no aparece en el listado",
      );
      await capture(page, "staff-listado-desktop");
      observer.verify("alta de personal");
      await context.close();

      const account = await newPage(browser, VIEWPORTS.desktop);
      await signIn(account.page, email, initial);
      await account.page
        .getByRole("heading", { name: "Define tu contraseña" })
        .waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await account.page.locator("h1").innerText()).includes("Define tu contraseña"),
        "la cuenta con contraseña inicial no pide cambiarla",
      );
      await capture(account.page, "login-cambio-inicial-desktop");
      await account.page.goto(`${BASE_URL}/venues`, { waitUntil: "load" });
      requireCheck(
        account.page.url().endsWith("/login"),
        "se puede entrar al local antes de cambiar la contraseña inicial",
      );
      await account.page.getByLabel("Contraseña actual", { exact: true }).fill(initial);
      await account.page
        .getByLabel("Nueva contraseña", { exact: true })
        .fill("Clave-Nueva-UI-2026!");
      await account.page.getByLabel("Repite la nueva contraseña").fill("Clave-Nueva-UI-2026!");
      await account.page.getByRole("button", { name: "Guardar contraseña" }).click();
      await account.page.waitForURL(/\/venues/, { timeout: 20000 });
      await waitVenueReady(account.page);
      requireCheck(
        (await account.page.locator("h1").innerText()).includes("Tu local de trabajo"),
        "tras cambiar la contraseña no se selecciona automáticamente el único local",
      );
      const state = await activeVenueState(account.page);
      requireCheck(state.role === "Caja", "la cuenta creada no entra con el rol elegido");
      account.observer.verify("cambio de contraseña inicial");
      await account.context.close();
    });

    await run("Pérdida de permiso propio: se sale y se conserva el otro local", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      await openStaff(page);
      await staffRow(page, "admin@fixture.invalid")
        .getByRole("button", { name: "Desactivar", exact: true })
        .click();
      await page.waitForURL(/\/venues/, { timeout: 20000 });
      await waitVenueReady(page);
      requireCheck(
        (await page.locator(".mesas-person").count()) === 0,
        "queda listado de personal tras perder el permiso",
      );
      requireCheck(
        (await page.locator("h1").innerText()).includes("Elige tu local de trabajo"),
        "no vuelve a pedir local tras perder el permiso propio",
      );
      requireCheck(
        (await page.locator(".mesas-venue").count()) === 1,
        "no queda solo el local en el que se conserva la pertenencia",
      );
      const remaining = await page.locator(".mesas-venue").first().innerText();
      requireCheck(
        remaining.includes("Local B sintético"),
        "el local conservado no es el esperado",
      );
      requireCheck(remaining.includes("Caja"), "el rol conservado no es caja");
      requireCheck(
        (await page.getByRole("link", { name: "Administrar personal" }).count()) === 0,
        "tras perder el permiso sigue viendo la administración de personal",
      );
      observer.verify("pérdida de permiso propio");
      await context.close();

      const restore = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(restore.page, "admin2@fixture.invalid", FIXTURE_PASSWORD);
      await openStaff(restore.page);
      await staffRow(restore.page, "admin@fixture.invalid")
        .getByRole("button", { name: "Reactivar", exact: true })
        .click();
      await restore.page
        .locator(".mesas-alert--success")
        .filter({ hasText: "quedó activo" })
        .waitFor({ state: "visible", timeout: 20000 });
      requireCheck(
        (await staffRow(restore.page, "admin@fixture.invalid").innerText()).includes("Activo"),
        "la cuenta no se reactiva con otro administrador",
      );
      restore.observer.verify("restauración de la cuenta desactivada");
      await restore.context.close();
    });

    await run("Sesión expirada: 401 real y limpieza de la pantalla", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      await openStaff(page);
      // Solo en memoria: no se exporta storageState ni cookies a disco.
      await context.clearCookies();
      // El 401 se declara antes de disparar la acción.
      observer.expectNegative(401, "PATCH", "/api/staff/fixture-multi");
      await staffRow(page, "multi@fixture.invalid")
        .getByRole("button", { name: "Desactivar", exact: true })
        .click();
      await page.waitForURL(/\/login/, { timeout: 20000 });
      requireCheck(page.url().endsWith("/login"), "un 401 real no devuelve al acceso");
      requireCheck(
        (await page.locator("h1").innerText()).includes("Iniciar sesión"),
        "tras un 401 no se muestra el formulario de acceso",
      );
      requireCheck(
        (await page.locator(".mesas-person").count()) === 0,
        "queda personal en pantalla tras un 401",
      );
      observer.verify("sesión expirada");
      await context.close();
    });

    await run("Permiso revocado: 403 real sin mostrar el personal anterior", async () => {
      const viewer = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(viewer.page, "admin2@fixture.invalid", FIXTURE_PASSWORD);
      await openStaff(viewer.page);
      requireCheck(
        (await viewer.page.locator(".mesas-person").count()) > 0,
        "el escenario no parte de un listado de personal",
      );

      const other = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(other.page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(other.page, "Local A sintético");
      await openStaff(other.page);
      await staffRow(other.page, "admin2@fixture.invalid").locator("select").selectOption("caja");
      await other.page
        .locator(".mesas-alert--success")
        .filter({ hasText: "ahora es Caja" })
        .waitFor({ state: "visible", timeout: 20000 });
      other.observer.verify("cambio de rol desde otra sesión");
      await other.context.close();

      // El 403 se declara antes de disparar la acción.
      viewer.observer.expectNegative(403, "PATCH", "/api/staff/fixture-multi");
      await staffRow(viewer.page, "multi@fixture.invalid")
        .getByRole("button", { name: "Desactivar", exact: true })
        .click();
      await viewer.page.waitForURL(/\/venues/, { timeout: 20000 });
      await waitVenueReady(viewer.page);
      requireCheck(
        (await viewer.page.locator(".mesas-person").count()) === 0,
        "queda el personal anterior tras perder el permiso",
      );
      requireCheck(
        (await viewer.page.getByRole("link", { name: "Administrar personal" }).count()) === 0,
        "tras perder el permiso sigue viendo la administración de personal",
      );
      const state = await activeVenueState(viewer.page);
      requireCheck(state.role === "Caja", "el rol recalculado tras perder el permiso no es caja");
      viewer.observer.verify("permiso revocado");
      await viewer.context.close();

      const restore = await newPage(browser, VIEWPORTS.desktop);
      await signInAndWait(restore.page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(restore.page, "Local A sintético");
      await openStaff(restore.page);
      await staffRow(restore.page, "admin2@fixture.invalid")
        .locator("select")
        .selectOption("admin");
      await restore.page
        .locator(".mesas-alert--success")
        .filter({ hasText: "ahora es Administrador" })
        .waitFor({ state: "visible", timeout: 20000 });
      restore.observer.verify("restauración del rol");
      await restore.context.close();
    });

    await run("Desconexión: se avisa y se recupera", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.mobile, {
        allowNetworkFailures: true,
      });
      await signInAndWait(page, "admin@fixture.invalid", FIXTURE_PASSWORD);
      await selectVenue(page, "Local A sintético");
      await context.setOffline(true);
      const offline = page.locator(".mesas-alert--info").filter({ hasText: "Sin conexión" });
      await offline.waitFor({ state: "visible", timeout: 20000 });
      check(true, "se avisa que no hay conexión");
      await capture(page, "venues-offline-mobile");
      await context.setOffline(false);
      await page.waitForFunction(
        () =>
          ![...document.querySelectorAll(".mesas-alert--info")].some((node) =>
            (node.textContent ?? "").includes("Sin conexión"),
          ),
        undefined,
        { timeout: 20000 },
      );
      check(true, "el aviso desaparece al recuperar la conexión");
      observer.verify("desconexión");
      await context.close();
    });

    await run("Teclado, foco visible y objetivos de 44 px", async () => {
      const { context, page, observer } = await newPage(browser, VIEWPORTS.desktop);
      await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
      await waitFormReady(page);
      const first = await focusRing(page);
      await page.keyboard.press("Tab");
      const focused = await focusRing(page);
      check(focused?.id === "email", "el primer tabulador no llega al campo de correo");
      check((focused?.outline ?? 0) >= 2, "el foco del campo de correo no es visible");
      await page.keyboard.press("Tab");
      const second = await focusRing(page);
      check(second?.id === "password", "el segundo tabulador no llega a la contraseña");
      check((second?.outline ?? 0) >= 2, "el foco del campo de contraseña no es visible");
      await page.keyboard.press("Tab");
      const third = await focusRing(page);
      check(third?.tag === "button", "el tercer tabulador no llega al botón de envío");
      check((third?.outline ?? 0) >= 2, "el foco del botón de envío no es visible");
      requireCheck(first === null, "la página no debería tener foco antes de tabular");
      const loginMetrics = await measure(page);
      check(loginMetrics.small.length === 0, "hay objetivos táctiles menores de 44px en el acceso");

      await page.getByLabel("Correo", { exact: true }).fill("admin2@fixture.invalid");
      await page.getByLabel("Contraseña", { exact: true }).fill(FIXTURE_PASSWORD);
      await page.getByLabel("Contraseña", { exact: true }).press("Enter");
      await page.waitForURL(/\/venues/, { timeout: 20000 });
      await waitVenueReady(page);
      const link = await tabUntil(page, (active) => active.tag === "a");
      check(link !== null, "el enlace de administración no es alcanzable con el teclado");
      const linkFocus = await focusRing(page);
      check((linkFocus?.outline ?? 0) >= 2, "el foco del enlace de administración no es visible");
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/admin\/staff/, { timeout: 20000 });
      await waitFormReady(page);
      const staffMetrics = await measure(page);
      check(staffMetrics.small.length === 0, "hay objetivos táctiles menores de 44px en personal");
      observer.verify("teclado y foco");
      await context.close();
    });
  }
} catch (error) {
  const detail = sanitize(error?.message ?? String(error));
  failures.push(`[suite] ${detail}`);
  console.error(`  FALLA suite: ${detail}`);
} finally {
  await browser.close();
}

console.log("\n================ resumen ================");
console.log(`${scenarios} escenarios; ${checks} comprobaciones; ${failures.length} fallos.`);
if (findings.length > 0) {
  console.log("Hallazgos visuales:");
  for (const finding of findings) console.log(`  - ${finding}`);
}
if (failures.length > 0) {
  console.error(`${failures.length} comprobaciones fallidas:`);
  for (const failure of failures) console.error(`  - ${failure}`);
} else if (findings.length > 0) {
  // Una línea base con hallazgos no es una aprobación: quedan defectos por corregir.
  console.log(
    `LÍNEA BASE CON ${findings.length} HALLAZGOS: no constituye aprobación; se corrigen y se vuelve a medir.`,
  );
} else {
  console.log("Todas las comprobaciones de interfaz pasaron.");
}
console.log(`Capturas en ${path.relative(process.cwd(), CAPTURE_DIR)}`);
process.exit(failures.length === 0 && !(ONLY_VISUAL && findings.length > 0) ? 0 : 1);
