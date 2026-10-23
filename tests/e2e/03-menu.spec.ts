import { mkdir } from "node:fs/promises";
import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { DEVELOPMENT_ADMIN } from "../../db/seed/auth";
import { DEVELOPMENT_WAITER, ISOLATION_ADMIN } from "../../db/seed/menu";

/**
 * Pruebas E2E de T03 sobre el seed sintético (solo D1 local del worktree).
 * Antes de ejecutar: `vp env exec -- npx void db seed` y el servidor del worktree en
 * el puerto asignado (5183). Capturas en `.tmp/mesas-t03/`.
 * Las contraseñas del seed son datos de ejemplo y jamás de producción.
 */

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5183";
const HEADER = "X-Venue-Id";
const ADMIN_EMAIL = DEVELOPMENT_ADMIN.email;
const ADMIN_SEED_PASSWORD = DEVELOPMENT_ADMIN.password;
const ADMIN_E2E_PASSWORD = "Mesas-E2E-Admin-2026!";
const WAITER_EMAIL = DEVELOPMENT_WAITER.email;
const WAITER_PASSWORD = DEVELOPMENT_WAITER.password;
const ISOLATION_EMAIL = ISOLATION_ADMIN.email;
const ISOLATION_PASSWORD = ISOLATION_ADMIN.password;

type SessionBody = {
  user: { id: string } | null;
  activeVenue: { id: string; name: string; role: string } | null;
  needsPasswordChange?: boolean;
};

type PlaywrightFixtures = { request: { newContext(options?: object): Promise<APIRequestContext> } };

function venueHeaders(venueId?: string): Record<string, string> {
  const headers: Record<string, string> = { Origin: BASE };
  if (venueId !== undefined) headers[HEADER] = venueId;
  return headers;
}

/** Nombres sintéticos únicos por proyecto y corrida; sufijo compartido con la purga. */
function uniqueName(prefix: string): string {
  return `${prefix} ${test.info().project.name} ${Date.now().toString(36)}`;
}

async function sessionInfo(client: APIRequestContext): Promise<SessionBody> {
  const response = await client.get("/api/venues/session", {
    headers: { Origin: BASE },
  });
  expect(response.ok(), "la sesión debe ser consultable").toBe(true);
  return (await response.json()) as SessionBody;
}

/** Inicia sesión por API con correos y contraseñas sintéticos del seed. */
async function loginClient(
  playwright: PlaywrightFixtures,
  email: string,
  password: string,
): Promise<APIRequestContext> {
  const client = await playwright.request.newContext({ baseURL: BASE });
  const signed = await client.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: venueHeaders(),
  });
  expect(
    signed.ok(),
    `login sintético falló para ${email}: revisa que void db seed se ejecutó`,
  ).toBe(true);
  return client;
}

/**
 * Cliente admin por API: acepta la contraseña del seed o la de E2E (segunda corrida sin
 * reseed) y completa el cambio obligatorio de la primera vez. Cambiar la clave revoca las
 * sesiones: el helper vuelve a iniciar sesión con la nueva y comprueba que el navegador
 * queda con `needsPasswordChange=false` y un local activo.
 */
async function adminClient(
  playwright: PlaywrightFixtures,
): Promise<{ client: APIRequestContext; venueId: string; headers: Record<string, string> }> {
  const probe = await playwright.request.newContext({ baseURL: BASE });
  const seeded = await probe.post("/api/auth/sign-in/email", {
    data: { email: ADMIN_EMAIL, password: ADMIN_SEED_PASSWORD },
    headers: venueHeaders(),
  });
  await probe.dispose();
  let client = await loginClient(
    playwright,
    ADMIN_EMAIL,
    seeded.ok() ? ADMIN_SEED_PASSWORD : ADMIN_E2E_PASSWORD,
  );
  let info = await sessionInfo(client);
  if (info.needsPasswordChange) {
    const changed = await client.post("/api/auth/change-password", {
      data: { currentPassword: ADMIN_SEED_PASSWORD, newPassword: ADMIN_E2E_PASSWORD },
      headers: venueHeaders(),
    });
    expect(changed.ok(), "no se pudo definir la contraseña E2E del admin sintético").toBe(true);
    // Revocación tras el cambio: reingreso defensivo con la contraseña E2E.
    await client.dispose();
    client = await loginClient(playwright, ADMIN_EMAIL, ADMIN_E2E_PASSWORD);
    info = await sessionInfo(client);
  }
  expect(info.needsPasswordChange, "el admin no debe seguir debiendo el cambio de clave").toBe(
    false,
  );
  const venueId = info.activeVenue?.id ?? "";
  expect(venueId, "el admin de ejemplo debe tener un local activo").not.toBe("");
  return { client, venueId, headers: venueHeaders(venueId) };
}

async function sessionInfoFromPage(page: Page): Promise<SessionBody> {
  const response = await page.request.get("/api/venues/session", {
    headers: { Origin: BASE },
  });
  expect(response.ok(), "la sesión del navegador debe ser consultable").toBe(true);
  return (await response.json()) as SessionBody;
}

/**
 * Sesión admin dentro del contexto del navegador (comparte cookies con `page`).
 * Tras el cambio obligatorio de clave, Better Auth revoca las sesiones: el helper
 * reingresa con la contraseña E2E y verifica `needsPasswordChange=false` y local activo.
 */
async function browserLoginAdmin(page: Page): Promise<void> {
  let password: string = ADMIN_SEED_PASSWORD;
  let response = await page.request.post("/api/auth/sign-in/email", {
    data: { email: ADMIN_EMAIL, password },
    headers: venueHeaders(),
  });
  if (!response.ok()) {
    password = ADMIN_E2E_PASSWORD;
    response = await page.request.post("/api/auth/sign-in/email", {
      data: { email: ADMIN_EMAIL, password },
      headers: venueHeaders(),
    });
  }
  expect(response.ok(), "no se pudo iniciar el admin de ejemplo").toBe(true);
  let session = await sessionInfoFromPage(page);
  if (session.needsPasswordChange) {
    const changed = await page.request.post("/api/auth/change-password", {
      data: { currentPassword: password, newPassword: ADMIN_E2E_PASSWORD },
      headers: venueHeaders(),
    });
    expect(changed.ok(), "no se pudo definir la contraseña E2E del admin").toBe(true);
    const signed = await page.request.post("/api/auth/sign-in/email", {
      data: { email: ADMIN_EMAIL, password: ADMIN_E2E_PASSWORD },
      headers: venueHeaders(),
    });
    expect(signed.ok(), "no se pudo reingresar con la contraseña E2E del admin").toBe(true);
    session = await sessionInfoFromPage(page);
  }
  expect(session.needsPasswordChange, "el navegador no debe quedar obligado a cambiar clave").toBe(
    false,
  );
  expect(session.activeVenue?.id ?? "", "el admin debe tener un local activo").not.toBe("");
}

/** Nombres sintéticos marcados T03: prefijos que comparten alta y purga. */
const T03_PRODUCT_MARKS = ["Producto T03 ", "Producto API T03 ", "Agua T03 "];
const T03_CATEGORY_MARKS = ["Categoría T03 ", "Categoría API T03 "];

type PurgeEntity = { id: string; name: string };

/** GET de purga: exige 2xx y que la forma contenga el array esperado (nunca `?? []`). */
async function purgeList(
  request: APIRequestContext,
  headers: Record<string, string>,
  path: string,
  key: "products" | "categories",
  label: string,
): Promise<PurgeEntity[]> {
  const response = await request.get(path, { headers });
  expect(
    response.ok(),
    `${label}: el GET debe responder 2xx (${response.status()} ${response.url()})`,
  ).toBe(true);
  const body: unknown = await response.json();
  const record = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const list = record[key];
  const shapeError = `${label}: la respuesta de ${path} debe incluir un array "${key}"`;
  expect(Array.isArray(list), shapeError).toBe(true);
  if (!Array.isArray(list)) throw new Error(shapeError);
  return list as PurgeEntity[];
}

/** DELETE de purga: primero 2xx y endpoint exacto; solo después se acepta el cuerpo. */
async function purgeDelete(
  request: APIRequestContext,
  headers: Record<string, string>,
  path: string,
  label: string,
): Promise<void> {
  const response = await request.delete(path, { headers });
  expect(
    response.ok(),
    `${label}: el DELETE debe responder 2xx (${response.status()} ${response.url()})`,
  ).toBe(true);
  expect(new URL(response.url()).pathname, `${label}: el DELETE debe ir al endpoint exacto`).toBe(
    path,
  );
  const body = (await response.json()) as { success?: unknown };
  expect(body.success, `${label}: el DELETE debe confirmar { success: true }`).toBe(true);
}

/**
 * Elimina sobras de corridas interrumpidas (mismo local, datos sintéticos): primero
 * productos marcados T03, luego sus categorías, ya vacías. Cada lectura y borrado valida
 * status, forma y endpoint exactos: un fallo HTTP no puede convertirse en una purga
 * exitosa silenciosa. Al final se comprueba que no queda ninguna sobra marcada; sin ello
 * los baselines compararían contra datos sospechosos.
 */
async function purgeT03Leftovers(request: APIRequestContext): Promise<void> {
  const session = await sessionInfo(request);
  const venueId = session.activeVenue?.id;
  if (!venueId) {
    expect(venueId, "la purga necesita un local activo").toBeTruthy();
    return;
  }
  const headers = venueHeaders(venueId);
  const products = await purgeList(
    request,
    headers,
    "/api/menu/products?includeInactive=1",
    "products",
    "purga de productos",
  );
  for (const product of products) {
    if (T03_PRODUCT_MARKS.some((mark) => product.name.startsWith(mark))) {
      await purgeDelete(
        request,
        headers,
        `/api/menu/products/${product.id}`,
        `purga del producto "${product.name}"`,
      );
    }
  }
  const categories = await purgeList(
    request,
    headers,
    "/api/menu/categories",
    "categories",
    "purga de categorías",
  );
  for (const category of categories) {
    if (T03_CATEGORY_MARKS.some((mark) => category.name.startsWith(mark))) {
      await purgeDelete(
        request,
        headers,
        `/api/menu/categories/${category.id}`,
        `purga de la categoría "${category.name}"`,
      );
    }
  }
  // Comprobación final: ninguna sobra marcada T03 queda en el local tras la purga.
  const remainingProducts = await purgeList(
    request,
    headers,
    "/api/menu/products?includeInactive=1",
    "products",
    "verificación final de productos",
  );
  expect(
    remainingProducts
      .filter((product) => T03_PRODUCT_MARKS.some((mark) => product.name.startsWith(mark)))
      .map((product) => product.name),
    "siguen quedando productos marcados T03 tras la purga",
  ).toEqual([]);
  const remainingCategories = await purgeList(
    request,
    headers,
    "/api/menu/categories",
    "categories",
    "verificación final de categorías",
  );
  expect(
    remainingCategories
      .filter((category) => T03_CATEGORY_MARKS.some((mark) => category.name.startsWith(mark)))
      .map((category) => category.name),
    "siguen quedando categorías marcadas T03 tras la purga",
  ).toEqual([]);
}

// --------------------------------- auditoría de UI ---------------------------------

type Audit = { console: string[]; failed: string[]; requestFailed: string[] };

function audit(page: Page): Audit {
  const captured: Audit = { console: [], failed: [], requestFailed: [] };
  page.on("console", (message) => {
    if (message.type() === "error") captured.console.push(message.text());
  });
  page.on("pageerror", (error) => captured.console.push(`pageerror: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      // El método forma parte de la auditoría: el fallo permitido es un método, status y
      // URL concretos; la misma URL con otro método (o viceversa) rompe el test.
      captured.failed.push(`${response.request().method()} ${response.status()} ${response.url()}`);
    }
  });
  page.on("requestfailed", (request) => {
    // Un fallo de red no es una respuesta HTTP: se audita con método, URL y causa para
    // que no pueda pasar desapercibido junto a los 4xx/5xx.
    captured.requestFailed.push(
      `${request.method()} ${request.url()} ${request.failure()?.errorText ?? "sin detalle"}`,
    );
  });
  return captured;
}

/**
 * Fallos que el flujo provoca a propósito y el auditor tolera de forma EXACTA: cada
 * línea ocurre una única vez. Los errores inesperados fallan salvo las excepciones
 * declaradas al cierre: el DELETE 409 concreto de la categoría del test, el GET 503
 * sintético del refresco y el PATCH 500 sintético de A4, todos exigidos una sola vez.
 */
type ExpectedFailure = { failed: string[]; console: string[]; requestFailed?: string[] };

async function expectClean(
  captured: Audit,
  label: string,
  expected?: ExpectedFailure,
): Promise<void> {
  const expectedFailed = expected?.failed ?? [];
  const expectedConsole = expected?.console ?? [];
  const expectedRequestFailed = expected?.requestFailed ?? [];
  // Exigencia de exactitud: el fallo esperado debe ocurrir una vez (ni cero: eso
  // significaría que la operación provocada no ocurrió; ni dos: alguien coló un
  // fallo extra calzado a la excusa).
  for (const line of expectedFailed) {
    expect(
      captured.failed.filter((candidate) => candidate === line),
      `el fallo esperado debe ocurrir exactamente una vez en ${label}: ${line}`,
    ).toHaveLength(1);
  }
  const unexpectedFailed = captured.failed.filter((line) => !expectedFailed.includes(line));
  expect(unexpectedFailed, `sin respuestas 4xx/5xx inesperadas en ${label}`).toEqual([]);
  // El aviso de consola correlacionado con cada respuesta fallida esperada también se
  // consume una única vez; avisos duplicados o de otro origen rompen la suite.
  for (const text of expectedConsole) {
    expect(
      captured.console.filter((candidate) => candidate === text),
      `el aviso de consola esperado debe ocurrir exactamente una vez en ${label}: ${text}`,
    ).toHaveLength(1);
  }
  const unexpectedConsole = captured.console.filter((text) => !expectedConsole.includes(text));
  expect(unexpectedConsole, `consola del navegador limpia en ${label}`).toEqual([]);
  for (const line of expectedRequestFailed) {
    expect(
      captured.requestFailed.filter((candidate) => candidate === line),
      `el fallo de red esperado debe ocurrir exactamente una vez en ${label}: ${line}`,
    ).toHaveLength(1);
  }
  const unexpectedRequestFailed = captured.requestFailed.filter(
    (line) => !expectedRequestFailed.includes(line),
  );
  expect(unexpectedRequestFailed, `sin fallos de red inesperados en ${label}`).toEqual([]);
}

async function expectNoOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `overflow horizontal en ${label}`).toBeLessThanOrEqual(1);
}

async function screenshot(page: Page, name: string): Promise<void> {
  await mkdir(".tmp/mesas-t03", { recursive: true });
  // `caret: "initial"` evita inyectar estilos que React interpretaría como desajuste de hidratación.
  await page.screenshot({
    path: `.tmp/mesas-t03/${name}-${test.info().project.name}.png`,
    fullPage: true,
    caret: "initial",
  });
}

function categoryRow(page: Page, name: string) {
  return page
    .locator('[data-testid="menu-category-row"]')
    .filter({ has: page.getByRole("button", { name: `Eliminar categoría ${name}` }) });
}

function productRow(page: Page, name: string) {
  return page
    .locator('[data-testid="menu-product-row"]')
    .filter({ has: page.locator(".mesas-product__name", { hasText: name }) });
}

/**
 * Envía la búsqueda y espera la respuesta real del servidor; devuelve su cuerpo para
 * comparar el DOM contra la API en vez de contra conteos fijos.
 */
async function submitSearch(
  page: Page,
): Promise<{ products: Array<{ id: string; name: string }> }> {
  const response = page.waitForResponse((candidate) => {
    const url = new URL(candidate.url());
    return url.pathname === "/api/menu/products" && candidate.request().method() === "GET";
  });
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  const matched = await response;
  await expect(page.getByRole("button", { name: "Buscar", exact: true })).toBeEnabled();
  return (await matched.json()) as { products: Array<{ id: string; name: string }> };
}

// --------------------------------- pantallas ---------------------------------

test.describe("pantalla de administración del menú", () => {
  test("valida precios, confirmaciones y administra categorías y productos", async ({ page }) => {
    test.setTimeout(180_000);
    await browserLoginAdmin(page);
    const captured = audit(page);
    // Los borrados piden confirmación nativa: el test decide aceptar o rechazar.
    let acceptDialogs = true;
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(`${dialog.type()}: ${dialog.message()}`);
      if (acceptDialogs) void dialog.accept();
      else void dialog.dismiss();
    });
    // Sobras sintéticas de corridas interrumpidas: fuera antes de medir el baseline.
    await purgeT03Leftovers(page.request);

    const categoryName = uniqueName("Categoría T03");
    const productName = uniqueName("Producto T03");
    const freeName = uniqueName("Agua T03");

    await page.goto("/admin/menu");
    await expect(page.getByRole("heading", { name: "Menú del local" })).toBeVisible();
    // Espera la hidratación: los formularios se habilitan recién en el cliente.
    await expect(page.locator("#menu-new-product")).toBeEnabled();
    // Baseline dinámico alineado con la API tras la purga: nada de conteos fijos por sobras.
    const adminSession = await sessionInfoFromPage(page);
    const adminHeaders = venueHeaders(adminSession.activeVenue!.id);
    const baseline = (await (
      await page.request.get("/api/menu/products?includeInactive=1", { headers: adminHeaders })
    ).json()) as { products: Array<{ id: string; active: boolean }> };
    const baselineTotal = baseline.products.length;
    const baselineInactive = baseline.products.filter((product) => !product.active).length;
    expect(baselineTotal, "el baseline del catálogo no puede quedar vacío").toBeGreaterThan(0);
    await expect(page.locator(".mesas-product")).toHaveCount(baselineTotal);
    await expect(page.locator(".mesas-product--off")).toHaveCount(baselineInactive);
    await expect(page.locator('[data-testid="menu-show-inactive"]')).toBeChecked();
    await expectNoOverflow(page, "admin-inicial");
    await expectClean(captured, "admin-inicial");
    await screenshot(page, "t03-admin-inicial");

    // Precio decimal o negativo: error visible en el formulario y nada creado en el servidor.
    await page.locator("#menu-new-product").fill(productName);
    await page.locator("#menu-new-product-price").fill("6900.5");
    await page.getByRole("button", { name: "Agregar producto" }).click();
    await expect(page.locator('[data-testid="menu-product-error"]')).toContainText("entero");
    await expect(productRow(page, productName)).toHaveCount(0);

    await page.locator("#menu-new-product-price").fill("-1");
    await page.getByRole("button", { name: "Agregar producto" }).click();
    await expect(page.locator('[data-testid="menu-product-error"]')).toContainText("entero");
    await expect(productRow(page, productName)).toHaveCount(0);

    // Precio vacío: no se convierte en 0 en silencio; nombre y precio se conservan.
    await page.locator("#menu-new-product-price").fill("   ");
    await page.getByRole("button", { name: "Agregar producto" }).click();
    await expect(page.locator('[data-testid="menu-product-error"]')).toContainText(
      "Escribe el precio",
    );
    await expect(page.locator("#menu-new-product")).toHaveValue(productName);
    await expect(page.locator("#menu-new-product-price")).toHaveValue("   ");
    await expect(productRow(page, productName)).toHaveCount(0);

    // Orden de categoría vacío o inválido: error visible, sin guardar y conservando el nombre.
    const categoryRows = page.locator('[data-testid="menu-category-row"]');
    const initialCategoryCount = await categoryRows.count();
    await page.locator("#menu-new-category").fill(categoryName);
    await page.locator("#menu-new-category-order").fill("");
    await page.getByRole("button", { name: "Agregar categoría" }).click();
    await expect(page.locator('[data-testid="menu-category-create-error"]')).toContainText(
      "El orden debe ser un entero",
    );
    await expect(categoryRows).toHaveCount(initialCategoryCount);
    await page.locator("#menu-new-category-order").fill("abc");
    await page.getByRole("button", { name: "Agregar categoría" }).click();
    await expect(page.locator('[data-testid="menu-category-create-error"]')).toContainText(
      "El orden debe ser un entero",
    );
    await expect(categoryRows).toHaveCount(initialCategoryCount);
    await expect(page.locator("#menu-new-category")).toHaveValue(categoryName);

    // Alta de categoría con orden entero.
    await page.locator("#menu-new-category-order").fill("7");
    await page.getByRole("button", { name: "Agregar categoría" }).click();
    await expect(page.locator(".mesas-alert--success")).toContainText(categoryName);
    await expect(categoryRow(page, categoryName)).toBeVisible();

    // Alta de producto con precio entero CLP y categoría del local.
    await page.locator("#menu-new-product").fill(productName);
    await page.locator("#menu-new-product-price").fill("6900");
    await page.locator("#menu-new-product-category").selectOption({ label: categoryName });
    await page.getByRole("button", { name: "Agregar producto" }).click();
    const row = productRow(page, productName);
    await expect(row).toBeVisible();
    await expect(row).toContainText("6.900");
    await expect(page.locator(".mesas-alert--success")).toContainText("creado con precio");

    // Precio 0 literal: producto gratuito válido, mostrado con el formato CLP correcto.
    await page.locator("#menu-new-product").fill(freeName);
    await page.locator("#menu-new-product-price").fill("0");
    await page.locator("#menu-new-product-category").selectOption({ label: categoryName });
    await page.getByRole("button", { name: "Agregar producto" }).click();
    const freeRow = productRow(page, freeName);
    await expect(freeRow).toBeVisible();
    await expect(freeRow).toContainText(/\$0/);
    await expect(page.locator(".mesas-alert--success")).toContainText("precio $0");

    // Edición: el precio se guarda como entero y se muestra con formato chileno. La
    // respuesta real fija el endpoint exacto que después se usa para el fallo sintético.
    const firstEditResponse = page.waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return (
        candidate.request().method() === "PATCH" &&
        /^\/api\/menu\/products\/[^/]+$/.test(url.pathname)
      );
    });
    await row.getByRole("button", { name: "Editar" }).click();
    await page.locator("input[id^='product-edit-price-']").first().fill("7100");
    await page.getByRole("button", { name: "Guardar cambios" }).first().click();
    const firstEdit = await firstEditResponse;
    expect(firstEdit.ok(), "el PATCH de la primera edición debe confirmarse").toBe(true);
    const productPath = new URL(firstEdit.url()).pathname;
    await expect(row).toContainText("7.100");
    await expect(page.locator(".mesas-alert--success")).toContainText("actualizado");

    // PATCH 2xx con refresco posterior fallido: el guardado NO se reporta como fallido.
    // Se intercepta SOLO el GET de refresco siguiente y una única vez; el editor cierra y
    // el aviso pide recargar. Un 503 distinto del 500 sintético evita ambigüedad al
    // declarar los fallos esperados de la auditoría.
    const isRefreshGet = (url: URL) =>
      url.pathname === "/api/menu/products" && url.searchParams.get("includeInactive") === "1";
    let syntheticRefreshFails = 0;
    let syntheticRefreshUrl = "";
    const failRefreshOnce = async (route: Route) => {
      if (route.request().method() !== "GET" || syntheticRefreshFails > 0) {
        await route.fallback();
        return;
      }
      syntheticRefreshFails += 1;
      syntheticRefreshUrl = route.request().url();
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "INTERNAL_ERROR", message: "Fallo 503 sintético de refresco." },
        }),
      });
    };
    await page.route(isRefreshGet, failRefreshOnce);
    const refreshedEditResponse = page.waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return candidate.request().method() === "PATCH" && url.pathname === productPath;
    });
    await row.getByRole("button", { name: "Editar" }).click();
    await page.locator("input[id^='product-edit-price-']").first().fill("7300");
    await page.getByRole("button", { name: "Guardar cambios" }).first().click();
    const refreshedEdit = await refreshedEditResponse;
    expect(refreshedEdit.ok(), "el PATCH debe confirmarse antes del fallo de refresco").toBe(true);
    await expect(page.locator(".mesas-alert--success")).toContainText("actualizado");
    await expect(page.locator(".mesas-alert--success")).toContainText(/no se pudo refrescar/i);
    // El editor se cierra pese al refresco fallido: el guardado sí ocurrió.
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    expect(syntheticRefreshFails, "el refresco fallido debe activarse exactamente una vez").toBe(1);
    await page.unroute(isRefreshGet, failRefreshOnce);
    // La fila conserva el último listado conocido; al recargar aparece el valor del servidor.
    await expect(row).toContainText("7.100");
    await page.reload();
    await expect(page.locator("#menu-new-product")).toBeEnabled();
    await expect(row).toContainText("7.300");

    // Si el PATCH falla (aquí un 500 sintético), el formulario NO se cierra y conserva
    // los valores escritos. La ruta solo intercepta el PATCH del producto exacto: otros
    // métodos y URLs pasan de largo. El 500 declarado se exige una única vez al cierre.
    let syntheticPatchFails = 0;
    let syntheticPatchUrl = "";
    await page.route("**/api/menu/products/**", async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() !== "PATCH" || url.pathname !== productPath) {
        await route.fallback();
        return;
      }
      syntheticPatchFails += 1;
      syntheticPatchUrl = route.request().url();
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "INTERNAL_ERROR", message: "Fallo 500 sintético de prueba." },
        }),
      });
    });
    await row.getByRole("button", { name: "Editar" }).click();
    const failingEditPrice = page.locator("input[id^='product-edit-price-']").first();
    await failingEditPrice.fill("9900");
    await page.getByRole("button", { name: "Guardar cambios" }).first().click();
    await expect(page.locator(".mesas-alert--error")).toContainText(
      "Fallo 500 sintético de prueba.",
    );
    // El formulario sigue abierto y los valores escritos intactos; la fila no cambió.
    await expect(failingEditPrice).toHaveValue("9900");
    await expect(page.getByRole("button", { name: "Cerrar edición" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" }).first()).toBeVisible();
    await expect(row).toContainText("7.300");
    expect(syntheticPatchFails, "el guardado fallido debe activarse exactamente una vez").toBe(1);
    await page.unroute("**/api/menu/products/**");
    // Cerrar la edición manualmente: la fila mantiene el valor que el servidor conoce.
    await page.getByRole("button", { name: "Cerrar edición" }).first().click();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);

    // Precio vacío en edición: error visible, el valor guardado no cambia.
    await row.getByRole("button", { name: "Editar" }).click();
    await page.locator("input[id^='product-edit-price-']").first().fill("   ");
    await page.getByRole("button", { name: "Guardar cambios" }).first().click();
    await expect(page.locator('[data-testid="menu-edit-error"]')).toContainText(
      "Escribe el precio",
    );
    await expect(row).toContainText("7.300");
    await page.getByRole("button", { name: "Cerrar edición" }).first().click();

    // Activar/desactivar: el inactivo se oculta al desmarcar "Ver inactivos".
    await row.getByRole("button", { name: "Desactivar" }).click();
    await expect(row).toContainText("Inactivo");
    await page.locator('[data-testid="menu-show-inactive"]').uncheck();
    await expect(page.locator(".mesas-product--off")).toHaveCount(0);
    await page.locator('[data-testid="menu-show-inactive"]').check();
    await expect(row.getByRole("button", { name: "Activar" })).toBeVisible();
    await row.getByRole("button", { name: "Activar" }).click();
    await expect(row.locator(".mesas-tag")).toHaveCount(0);

    // Búsqueda del admin sin distinguir mayúsculas ni acentos.
    await page.locator('[data-testid="menu-search"]').fill("cafe");
    await expect(
      page.locator(".mesas-product__name").filter({ hasText: "Café Americano" }),
    ).toBeVisible();
    await expect(page.locator(".mesas-product__name").filter({ hasText: "Cazuela" })).toHaveCount(
      0,
    );
    await page.locator('[data-testid="menu-search"]').fill("");

    // Una categoría con productos no se elimina en cascada: 409 con mensaje claro.
    // La auditoría tolera SOLO la respuesta concreta que este click provoca: ese DELETE
    // exacto, su status y su URL quedan registrados abajo con exigencia de unicidad.
    const blockedDelete = page.waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return (
        candidate.request().method() === "DELETE" &&
        url.pathname.startsWith("/api/menu/categories/")
      );
    });
    await categoryRow(page, categoryName)
      .getByRole("button", { name: `Eliminar categoría ${categoryName}` })
      .click();
    const blocked = await blockedDelete;
    expect(blocked.request().method()).toBe("DELETE");
    expect(blocked.status(), "borrar una categoría con productos debe responder 409").toBe(409);
    const blockedDeleteUrl = blocked.url();
    await expect(page.locator(".mesas-alert--error")).toContainText(/aún tiene productos/i);
    await expect(row).toBeVisible();

    // Confirmación explícita: rechazar conserva el producto (sin petición); aceptar lo elimina.
    acceptDialogs = false;
    await row.getByRole("button", { name: `Eliminar ${productName}` }).click();
    await expect(row).toBeVisible();
    acceptDialogs = true;
    await row.getByRole("button", { name: `Eliminar ${productName}` }).click();
    await expect(row).toHaveCount(0);
    await expect(page.locator(".mesas-alert--success")).toContainText("Producto eliminado");

    // El producto gratuito de precio 0 también se elimina antes del cierre.
    await freeRow.getByRole("button", { name: `Eliminar ${freeName}` }).click();
    await expect(freeRow).toHaveCount(0);

    // La categoría quedó vacía: el borrado pide confirmación y se completa. La
    // correlación prueba además que es la MISMA categoría concreta que respondió 409.
    const finalCategoryDelete = page.waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return (
        candidate.request().method() === "DELETE" &&
        url.pathname.startsWith("/api/menu/categories/")
      );
    });
    await categoryRow(page, categoryName)
      .getByRole("button", { name: `Eliminar categoría ${categoryName}` })
      .click();
    const removedCategory = await finalCategoryDelete;
    expect(removedCategory.status(), "vaciar la categoría debe permitir borrarla").toBe(200);
    expect(removedCategory.url(), "los dos DELETE tocan la misma categoría concreta").toBe(
      blockedDeleteUrl,
    );
    await expect(categoryRow(page, categoryName)).toHaveCount(0);
    await expect(page.locator(".mesas-alert--success")).toContainText("Categoría eliminada");

    // Cada borrado pidió confirmación con el nombre del elemento.
    expect(dialogs.filter((line) => line.includes(productName)).length).toBeGreaterThanOrEqual(2);
    expect(dialogs.some((line) => line.includes(freeName))).toBe(true);
    expect(dialogs.some((line) => line.includes(categoryName))).toBe(true);

    // Navegación por teclado: solo controles interactivos y se alcanza la búsqueda.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.evaluate(() => (document.body as HTMLElement).focus());
    let reachedSearch = false;
    for (let step = 0; step < 80 && !reachedSearch; step += 1) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        return { tag: element?.tagName ?? "", id: element?.id ?? "" };
      });
      expect(
        ["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "BODY"].includes(focused.tag),
        `el foco debe recorrer solo controles (${focused.tag})`,
      ).toBe(true);
      reachedSearch = focused.id === "menu-admin-search";
    }
    expect(reachedSearch, "se alcanza la búsqueda del admin con Tab").toBe(true);

    await expectNoOverflow(page, "admin-final");
    // Fallos provocados a propósito por este flujo, cada uno con exigencia de unicidad:
    // el 409 del borrado bloqueado de LA categoría concreta del test, el 503 sintético
    // del refresco posterior a un PATCH exitoso y el 500 sintético del PATCH de producto.
    // Cualquier otro 4xx/5xx, cualquier variante de método/URL, cualquier repetición y
    // cualquier fallo de red inesperado rompen la suite; nada se oculta.
    await expectClean(captured, "admin-final", {
      failed: [
        `DELETE 409 ${blockedDeleteUrl}`,
        `GET 503 ${syntheticRefreshUrl}`,
        `PATCH 500 ${syntheticPatchUrl}`,
      ],
      console: [
        "Failed to load resource: the server responded with a status of 409 (Conflict)",
        "Failed to load resource: the server responded with a status of 503 (Service Unavailable)",
        "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
      ],
    });
    await screenshot(page, "t03-admin-final");
  });
});

test.describe("pantalla de consulta del menú", () => {
  test("muestra solo activos, busca sin acentos y ajusta cantidades locales", async ({ page }) => {
    test.setTimeout(180_000);
    await browserLoginAdmin(page);
    const captured = audit(page);
    // Sobras de corridas interrumpidas: el baseline activo exige un punto de partida limpio.
    await purgeT03Leftovers(page.request);

    await page.goto("/menu");
    await expect(page.getByRole("heading", { name: "Carta del local" })).toBeVisible();
    await expect(page.locator("#menu-consult-query")).toBeEnabled();
    // La meta viewport debe dejar un lienzo móvil real, no los 980 px por defecto.
    if (test.info().project.name === "movil") {
      expect(await page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(500);
    }
    const catalog = page.locator('[data-testid="menu-catalog"]');
    // Baseline activo calculado contra el servidor tras la purga: el DOM debe coincidir
    // con la API en vez de asumir un conteo fijo que las sobras de otra corrida rompen.
    const consultSession = await sessionInfoFromPage(page);
    const baselineList = (await (
      await page.request.get("/api/menu/products", {
        headers: venueHeaders(consultSession.activeVenue?.id),
      })
    ).json()) as { products: Array<{ id: string }> };
    const activeBaseline = baselineList.products.length;
    expect(
      activeBaseline,
      "el baseline activo tras la purga no puede quedar vacío",
    ).toBeGreaterThan(0);
    await expect(catalog.locator('[data-testid="menu-item"]')).toHaveCount(activeBaseline);
    // El producto inactivo del seed y el producto de otro local nunca aparecen aquí.
    await expect(catalog.getByText("Moka", { exact: true })).toHaveCount(0);
    await expect(catalog.getByText("Café exclusivo de Local B")).toHaveCount(0);
    await expect(catalog.getByText("Café Americano")).toBeVisible();
    await expect(catalog.getByText("2.900")).toBeVisible();
    await expectNoOverflow(page, "menu-inicial");
    await expectClean(captured, "menu-inicial");
    await screenshot(page, "t03-menu-inicial");

    // Cantidades solo en memoria de la pestaña (base para T05).
    const item = catalog.locator('[data-testid="menu-item"]').filter({ hasText: "Café Americano" });
    const quantity = item.locator('[data-testid="menu-qty-value"]');
    await expect(quantity).toHaveText("0");
    await item.locator('[data-testid="menu-qty-plus"]').click();
    await expect(quantity).toHaveText("1");
    await item.locator('[data-testid="menu-qty-plus"]').click();
    await expect(quantity).toHaveText("2");
    await item.locator('[data-testid="menu-qty-minus"]').click();
    await expect(quantity).toHaveText("1");
    await item.locator('[data-testid="menu-qty-minus"]').click();
    await expect(quantity).toHaveText("0");

    // Controles táctiles de cantidad: al menos 44×44 px.
    for (const button of [
      item.locator('[data-testid="menu-qty-plus"]'),
      item.locator('[data-testid="menu-qty-minus"]'),
    ]) {
      const box = await button.boundingBox();
      expect(box, "el botón de cantidad debe tener caja visible").not.toBeNull();
      expect(box!.width, "botón táctil de 44 px de ancho").toBeGreaterThanOrEqual(44);
      expect(box!.height, "botón táctil de 44 px de alto").toBeGreaterThanOrEqual(44);
    }

    // Búsqueda en el servidor: `cafe` encuentra `Café`; no trae otros locales.
    await page.locator('[data-testid="menu-consult-query"]').fill("cafe");
    const searched = await submitSearch(page);
    const results = catalog.locator('[data-testid="menu-item"]');
    expect(searched.products.length, "cafe debe encontrar productos").toBeGreaterThanOrEqual(1);
    // El DOM debe terminar igual a la respuesta y con todo el listado siendo café.
    await expect(results).toHaveCount(searched.products.length);
    await expect(results.filter({ hasText: /caf/i })).toHaveCount(searched.products.length);
    await expect(results.filter({ hasText: "Cazuela" })).toHaveCount(0);
    await expect(results.filter({ hasText: "Café exclusivo de Local B" })).toHaveCount(0);
    await screenshot(page, "t03-menu-busqueda");

    // Filtro por categoría del mismo local: el DOM refleja la respuesta del servidor.
    await page.locator('[data-testid="menu-consult-query"]').fill("");
    await page.locator('[data-testid="menu-consult-category"]').selectOption({ label: "Cafés" });
    const filtered = await submitSearch(page);
    await expect(catalog.locator('[data-testid="menu-item"]')).toHaveCount(
      filtered.products.length,
    );
    expect(filtered.products.length, "el seed deja cafés activos").toBeGreaterThanOrEqual(1);
    await expect(catalog.getByText("Café Americano")).toBeVisible();
    await expect(catalog.getByText("Completo italiano")).toHaveCount(0);
    await expect(catalog.getByText("Moka", { exact: true })).toHaveCount(0);

    // Filtro sin coincidencias: mensaje que nombra la categoría, sin cuadrícula en blanco.
    await page.locator('[data-testid="menu-consult-query"]').fill("completo");
    const noMatches = await submitSearch(page);
    expect(noMatches.products).toEqual([]);
    await expect(page.locator('[data-testid="menu-empty"]')).toContainText("Cafés");
    await expect(page.locator('[data-testid="menu-catalog"]')).toHaveCount(0);
    // La selección del filtro permanece visible para explicar el resultado vacío.
    await expect(page.locator('[data-testid="menu-consult-category"]')).toHaveValue(
      /dev-cat-cafes/,
    );
    await screenshot(page, "t03-menu-filtro-vacio");

    // Volver a "Todas" con el mismo término recupera las coincidencias de todas las categorías.
    await page.locator('[data-testid="menu-consult-category"]').selectOption({ value: "" });
    const restored = await submitSearch(page);
    await expect(
      page.locator('[data-testid="menu-catalog"] [data-testid="menu-item"]'),
    ).toHaveCount(restored.products.length);
    await expect(page.locator('[data-testid="menu-catalog"]')).toContainText("Completo italiano");

    await expectNoOverflow(page, "menu-final");
    await expectClean(captured, "menu-final");
    await screenshot(page, "t03-menu-final");
  });
});

// --------------------------------- casos de API ---------------------------------

test.describe("API del menú (contrato de T03)", () => {
  test("lectura, escritura, roles, aislamiento y encabezado de local", async ({ playwright }) => {
    test.setTimeout(180_000);
    const { client, venueId, headers } = await adminClient(playwright);
    // Sin sobras de corridas previas: los conteos y búsquedas parten del seed limpio.
    await purgeT03Leftovers(client);
    const productName = uniqueName("Producto API T03");
    const categoryName = uniqueName("Categoría API T03");

    // El encabezado del local es precondición: ausente o inválido → 400; distinto → 409.
    const missing = await client.get("/api/menu/products", { headers: { Origin: BASE } });
    expect(missing.status()).toBe(400);
    const mismatched = await client.get("/api/menu/products", {
      headers: venueHeaders("dev-venue-que-no-es-el-activo"),
    });
    expect(mismatched.status()).toBe(409);
    expect(((await mismatched.json()) as { error: { code: string } }).error.code).toBe(
      "VENUE_CONTEXT_CHANGED",
    );

    // Una escritura con encabezado discordante no se aplica ni crea filas.
    const before = (
      (await (await client.get("/api/menu/categories", { headers })).json()) as {
        categories: unknown[];
      }
    ).categories.length;
    const forbiddenWrite = await client.post("/api/menu/categories", {
      data: { name: "Imposible encabezado" },
      headers: venueHeaders("otra-sucursal-distinta"),
    });
    expect(forbiddenWrite.status()).toBe(409);
    const after = (
      (await (await client.get("/api/menu/categories", { headers })).json()) as {
        categories: unknown[];
      }
    ).categories.length;
    expect(after).toBe(before);

    // Lectura del local activo: por defecto solo activos.
    const activeList = (await (await client.get("/api/menu/products", { headers })).json()) as {
      products: Array<{ id: string; name: string; priceClp: number; active: boolean }>;
    };
    expect(activeList.products.map((product) => product.name)).toContain("Café Americano");
    expect(activeList.products.map((product) => product.name)).not.toContain("Moka");
    expect(activeList.products.every((product) => product.active)).toBe(true);
    expect(activeList.products.every((product) => Number.isInteger(product.priceClp))).toBe(true);

    // includeInactive=1 es parte de menu:manage y expone el inactivo del seed.
    const withInactive = (await (
      await client.get("/api/menu/products?includeInactive=1", { headers })
    ).json()) as { products: Array<{ name: string; active: boolean }> };
    expect(withInactive.products.find((product) => product.name === "Moka")?.active).toBe(false);

    // Validación estricta del servidor.
    const decimal = await client.post("/api/menu/products", {
      data: { name: "Precio inválido", priceClp: 6900.5, categoryId: "dev-cat-cafes" },
      headers,
    });
    expect(decimal.status()).toBe(400);
    const negative = await client.post("/api/menu/products", {
      data: { name: "Precio negativo", priceClp: -5, categoryId: "dev-cat-cafes" },
      headers,
    });
    expect(negative.status()).toBe(400);
    const emptyName = await client.post("/api/menu/products", {
      data: { name: "   ", priceClp: 1000, categoryId: "dev-cat-cafes" },
      headers,
    });
    expect(emptyName.status()).toBe(400);
    const extraField = await client.post("/api/menu/products", {
      data: { name: "Campo extra", priceClp: 1000, categoryId: "dev-cat-cafes", venueId },
      headers,
    });
    expect(extraField.status()).toBe(400);
    // Categoría de otro local → 404 sin revelar su existencia ni crear nada.
    const foreignCategory = await client.post("/api/menu/products", {
      data: { name: "Ajeno", priceClp: 1000, categoryId: "dev-cat-localb" },
      headers,
    });
    expect(foreignCategory.status()).toBe(404);
    // Filtrar por una categoría ajena o inexistente tampoco devuelve una lista vacía: 404.
    const foreignFilter = await client.get("/api/menu/products?category=dev-cat-localb", {
      headers,
    });
    expect(foreignFilter.status()).toBe(404);
    const missingFilter = await client.get("/api/menu/products?category=no-existe", { headers });
    expect(missingFilter.status()).toBe(404);
    // Una categoría propia sí filtra con normalidad.
    const ownFilter = await client.get("/api/menu/products?category=dev-cat-cafes", { headers });
    expect(ownFilter.ok()).toBe(true);
    const ownFilterBody = (await ownFilter.json()) as {
      products: Array<{ categoryName: string }>;
    };
    expect(ownFilterBody.products.length).toBeGreaterThan(0);
    expect(ownFilterBody.products.every((product) => product.categoryName === "Cafés")).toBe(true);

    // Crear, editar, activar y eliminar un producto propio; precio siempre entero.
    const created = (await (
      await client.post("/api/menu/products", {
        data: { name: productName, priceClp: 5500, categoryId: "dev-cat-cafes" },
        headers,
      })
    ).json()) as { product: { id: string; priceClp: number; active: boolean } };
    expect(created.product.priceClp).toBe(5500);
    expect(Number.isInteger(created.product.priceClp)).toBe(true);
    expect(created.product.active).toBe(true);
    const patched = (await (
      await client.patch(`/api/menu/products/${created.product.id}`, {
        data: { priceClp: 6900, active: false },
        headers,
      })
    ).json()) as { product: { priceClp: number; active: boolean } };
    expect(patched.product.priceClp).toBe(6900);
    expect(patched.product.active).toBe(false);
    // Mover el producto a una categoría ajena o inexistente responde 404 y no modifica la fila.
    const foreignMove = await client.patch(`/api/menu/products/${created.product.id}`, {
      data: { categoryId: "dev-cat-localb" },
      headers,
    });
    expect(foreignMove.status()).toBe(404);
    const unknownMove = await client.patch(`/api/menu/products/${created.product.id}`, {
      data: { categoryId: "no-existe" },
      headers,
    });
    expect(unknownMove.status()).toBe(404);
    const untouched = (await (
      await client.get(
        `/api/menu/products?includeInactive=1&q=${encodeURIComponent(productName)}`,
        { headers },
      )
    ).json()) as { products: Array<{ categoryId: string; priceClp: number; active: boolean }> };
    expect(untouched.products[0]?.categoryId).toBe("dev-cat-cafes");
    expect(untouched.products[0]?.priceClp).toBe(6900);
    expect(untouched.products[0]?.active).toBe(false);
    const removed = await client.delete(`/api/menu/products/${created.product.id}`, { headers });
    expect(removed.ok()).toBe(true);

    // Categoría con productos → 409 INVALID_INPUT; no hay borrado en cascada.
    const tempCategory = (await (
      await client.post("/api/menu/categories", {
        data: { name: categoryName, sortOrder: 99 },
        headers,
      })
    ).json()) as { category: { id: string; name: string } };
    expect(tempCategory.category.name).toBe(categoryName);
    await client.post("/api/menu/products", {
      data: { name: productName, priceClp: 3000, categoryId: tempCategory.category.id },
      headers,
    });
    const blockedDelete = await client.delete(`/api/menu/categories/${tempCategory.category.id}`, {
      headers,
    });
    expect(blockedDelete.status()).toBe(409);
    const blockedBody = (await blockedDelete.json()) as {
      error: { code: string; message: string };
    };
    expect(blockedBody.error.code).toBe("INVALID_INPUT");
    expect(blockedBody.error.message).toMatch(/productos/i);

    // El mesero consulta activos, pero no escribe ni puede pedir inactivos.
    const waiter = await loginClient(playwright, WAITER_EMAIL, WAITER_PASSWORD);
    const waiterSession = await sessionInfo(waiter);
    const waiterHeaders = venueHeaders(waiterSession.activeVenue!.id);
    const waiterList = await waiter.get("/api/menu/products", { headers: waiterHeaders });
    expect(waiterList.ok()).toBe(true);
    const waiterProducts = (await waiterList.json()) as { products: Array<{ active: boolean }> };
    expect(waiterProducts.products.length).toBeGreaterThan(0);
    expect(waiterProducts.products.every((product) => product.active)).toBe(true);
    const waiterInactive = await waiter.get("/api/menu/products?includeInactive=1", {
      headers: waiterHeaders,
    });
    expect(waiterInactive.status()).toBe(403);
    const waiterWrite = await waiter.post("/api/menu/categories", {
      data: { name: "Mesero no puede" },
      headers: waiterHeaders,
    });
    expect(waiterWrite.status()).toBe(403);

    // El admin de Local B no ve ni edita el menú del local principal.
    const otherClient = await loginClient(playwright, ISOLATION_EMAIL, ISOLATION_PASSWORD);
    const otherSession = await sessionInfo(otherClient);
    expect(otherSession.activeVenue!.id).not.toBe(venueId);
    const otherHeaders = venueHeaders(otherSession.activeVenue!.id);
    const otherList = (await (
      await otherClient.get("/api/menu/products", { headers: otherHeaders })
    ).json()) as { products: Array<{ id: string; name: string }> };
    expect(otherList.products.map((product) => product.name)).toContain(
      "Café exclusivo de Local B",
    );
    expect(otherList.products.map((product) => product.name)).not.toContain("Café Americano");
    const searchForeign = (await (
      await otherClient.get("/api/menu/products?q=Americano", { headers: otherHeaders })
    ).json()) as { products: Array<{ name: string }> };
    expect(searchForeign.products).toEqual([]);
    const foreignPatch = await otherClient.patch("/api/menu/products/dev-product-americano", {
      data: { priceClp: 1 },
      headers: otherHeaders,
    });
    expect(foreignPatch.status()).toBe(404);
    const foreignCategoryDelete = await otherClient.delete("/api/menu/categories/dev-cat-cafes", {
      headers: otherHeaders,
    });
    expect(foreignCategoryDelete.status()).toBe(404);
    // Su propio producto sí se administra; se restaura el precio sintético.
    const ownProduct = otherList.products.find(
      (product) => product.name === "Café exclusivo de Local B",
    )!;
    const ownPatch = await otherClient.patch(`/api/menu/products/${ownProduct.id}`, {
      data: { priceClp: 4300 },
      headers: otherHeaders,
    });
    expect(ownPatch.ok()).toBe(true);
    const ownRestore = await otherClient.patch(`/api/menu/products/${ownProduct.id}`, {
      data: { priceClp: 4200 },
      headers: otherHeaders,
    });
    expect(ownRestore.ok()).toBe(true);

    // Limpieza de los datos sintéticos de esta corrida.
    const leftover = (await (
      await client.get(
        `/api/menu/products?includeInactive=1&q=${encodeURIComponent(productName)}`,
        { headers },
      )
    ).json()) as { products: Array<{ id: string }> };
    for (const product of leftover.products) {
      expect((await client.delete(`/api/menu/products/${product.id}`, { headers })).ok()).toBe(
        true,
      );
    }
    const deletedCategory = await client.delete(
      `/api/menu/categories/${tempCategory.category.id}`,
      { headers },
    );
    expect(deletedCategory.ok()).toBe(true);

    await client.dispose();
    await waiter.dispose();
    await otherClient.dispose();
  });
});
