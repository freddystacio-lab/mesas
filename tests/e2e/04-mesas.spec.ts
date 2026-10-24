import { readdirSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { DEVELOPMENT_ADMIN } from "../../db/seed/auth";
import { DEVELOPMENT_WAITER, ISOLATION_ADMIN, ISOLATION_VENUE_ID } from "../../db/seed/menu";
import { DEVELOPMENT_VENUE_ID } from "../../db/seed/venues";
import { lineTotalClp, sumLineTotalsClp } from "../../src/features/tables/clp";
import { businessDayInterval, businessDayKey } from "../../src/features/tables/day";
import { statePresentation } from "../../src/features/tables/api";

/**
 * Pruebas E2E de T04 sobre el seed sintético (solo D1 local del worktree).
 * Antes de ejecutar: `vp env exec -- npx void db seed` y el servidor del worktree en
 * el puerto asignado (5184). Capturas en `.tmp/mesas-t04/`.
 * Las contraseñas del seed son datos de ejemplo y jamás de producción.
 *
 * Nota de aislamiento: `db/seed/tables.ts` se engancha a `db/seed.ts` por el
 * integrador, así que el local principal puede traer mesas demo del seed. Este spec
 * crea SUS mesas con la marca "Mesa T04" y filtra por esa marca cada listado (DOM y
 * API), sin asumir totales exactos del local. Las mesas y cuentas de Local B (y la
 * purga) se escriben directo en el D1 del worktree con `node:sqlite` (`DatabaseSync`
 * del runtime Node, sin dependencias nuevas; transacción manual `withTxn`).
 */

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5184";
const HEADER = "X-Venue-Id";
const ADMIN_EMAIL = DEVELOPMENT_ADMIN.email;
const ADMIN_SEED_PASSWORD = DEVELOPMENT_ADMIN.password;
const ADMIN_E2E_PASSWORD = "Mesas-E2E-Admin-2026!";
const WAITER_EMAIL = DEVELOPMENT_WAITER.email;
const WAITER_PASSWORD = DEVELOPMENT_WAITER.password;
const ISOLATION_EMAIL = ISOLATION_ADMIN.email;
const ISOLATION_PASSWORD = ISOLATION_ADMIN.password;
const MARK = "Mesa T04 ";
const TZ = "America/Santiago";
const CUTOFF = 0; // venues del seed usan los defaults (corte de medianoche).

type OpenOrderShape = {
  id: string;
  guestsCount: number;
  amountClp: number;
  openedAt: number;
  openedByName: string;
};

type TableShape = {
  id: string;
  label: string;
  zone: string;
  seats: number;
  active: boolean;
  state: "libre" | "ocupada" | "pidiendo_cuenta";
  openOrder: OpenOrderShape | null;
};

type OrderShape = {
  id: string;
  tableId: string;
  tableLabel: string;
  status: "abierta" | "cerrada";
  guestsCount: number;
  amountClp: number;
  billRequestedAt: number | null;
  openedAt: number;
  openedByName: string;
  closedAt: number | null;
};

type SessionBody = {
  user: { id: string } | null;
  activeVenue: { id: string; name: string; role: string } | null;
  needsPasswordChange?: boolean;
};

type PlaywrightFixtures = { request: { newContext(options?: object): Promise<APIRequestContext> } };

/** Forma exacta: las claves del objeto deben ser las declaradas, ni más ni menos. */
function expectKeys(record: object, keys: readonly string[], label: string): void {
  expect(Object.keys(record).sort(), `forma exacta de ${label}`).toEqual([...keys].sort());
}

function venueHeaders(venueId?: string): Record<string, string> {
  const headers: Record<string, string> = { Origin: BASE };
  if (venueId !== undefined) headers[HEADER] = venueId;
  return headers;
}

function uniqueName(prefix: string): string {
  return `${prefix} ${test.info().project.name} ${Date.now().toString(36)}`;
}

async function sessionInfo(client: APIRequestContext): Promise<SessionBody> {
  const response = await client.get("/api/venues/session", { headers: { Origin: BASE } });
  expect(response.ok(), "la sesión debe ser consultable").toBe(true);
  return (await response.json()) as SessionBody;
}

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
 * Cliente admin del local principal: acepta la contraseña del seed o la de E2E y
 * completa el cambio obligatorio de la primera vez (reingreso porque el cambio
 * revoca sesiones).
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

/** Admin del local principal dentro del navegador (cookies compartidas con `page`). */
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
  const session = await sessionInfoFromPage(page);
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
  }
  const final = await sessionInfoFromPage(page);
  expect(final.needsPasswordChange, "el navegador no debe quedar obligado a cambiar clave").toBe(
    false,
  );
  expect(final.activeVenue?.id ?? "", "el admin debe tener un local activo").not.toBe("");
}

/** Admin de Local B dentro del navegador: sesión sin cambio de clave pendiente. */
async function browserLoginIsolation(page: Page): Promise<void> {
  const response = await page.request.post("/api/auth/sign-in/email", {
    data: { email: ISOLATION_EMAIL, password: ISOLATION_PASSWORD },
    headers: venueHeaders(),
  });
  expect(response.ok(), "no se pudo iniciar el admin de Local B").toBe(true);
  const session = await sessionInfoFromPage(page);
  expect(session.needsPasswordChange, "Local B no debe deber cambio de clave").toBe(false);
  expect(session.activeVenue?.id, "Local B debe abrir en su propio local").toBe(ISOLATION_VENUE_ID);
}

async function expectNoOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `overflow horizontal en ${label}`).toBeLessThanOrEqual(1);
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
      captured.failed.push(`${response.request().method()} ${response.status()} ${response.url()}`);
    }
  });
  page.on("requestfailed", (request) => {
    captured.requestFailed.push(
      `${request.method()} ${request.url()} ${request.failure()?.errorText ?? "sin detalle"}`,
    );
  });
  return captured;
}

type ExpectedFailure = { failed: string[]; console: string[]; requestFailed?: string[] };

async function expectClean(
  captured: Audit,
  label: string,
  expected?: ExpectedFailure,
): Promise<void> {
  const expectedFailed = expected?.failed ?? [];
  const expectedConsole = expected?.console ?? [];
  const expectedRequestFailed = expected?.requestFailed ?? [];
  for (const line of expectedFailed) {
    expect(
      captured.failed.filter((candidate) => candidate === line),
      `el fallo esperado debe ocurrir exactamente una vez en ${label}: ${line}`,
    ).toHaveLength(1);
  }
  const unexpectedFailed = captured.failed.filter((line) => !expectedFailed.includes(line));
  expect(unexpectedFailed, `sin respuestas 4xx/5xx inesperadas en ${label}`).toEqual([]);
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

async function screenshot(page: Page, name: string): Promise<void> {
  await mkdir(".tmp/mesas-t04", { recursive: true });
  await page.screenshot({
    path: `.tmp/mesas-t04/${name}-${test.info().project.name}.png`,
    fullPage: true,
    caret: "initial",
  });
}

// --------------------------------- SQLite directo (D1 local) ---------------------------------

const D1_DIR = new URL("../../.void/v3/d1/miniflare-D1DatabaseObject/", import.meta.url);

/** Instancia de node:sqlite (DatabaseSync) contra el D1 local del worktree. */
type LocalDb = InstanceType<typeof DatabaseSync>;

/** El único .sqlite del worktree con tablas: el D1 local que sirve el dev actual. */
function openLocalDb(): LocalDb {
  const candidates = readdirSync(fileURLToPath(D1_DIR)).filter((file) => file.endsWith(".sqlite"));
  const files = candidates.filter((file) => {
    const probe = new DatabaseSync(fileURLToPath(new URL(file, D1_DIR)), { readOnly: true });
    try {
      return !!probe
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='staff'")
        .get();
    } finally {
      probe.close();
    }
  });
  expect(files.length, "solo debe existir el D1 local del worktree").toBe(1);
  // timeout: node:sqlite espera 0 ms por un candado; 5 s da paridad con el default de
  // better-sqlite3 y evita flakiness si el dev server escribe mientras el test purga.
  return new DatabaseSync(fileURLToPath(new URL(files[0], D1_DIR)), { timeout: 5000 });
}

/** Transacción manual: node:sqlite no trae el envoltorio `transaction()` de better-sqlite3. */
function withTxn(db: LocalDb, fn: () => void): void {
  db.exec("BEGIN");
  try {
    fn();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * Facturas de limpieza (idempotente): borra TODO lo marcado "Mesa T04" en los dos
 * locales (órdenes primero por la clave foránea) y las fixtures de Local B, en una
 * transacción. Deja Auth y Menú del seed intactos.
 */
function purgeT04(db: LocalDb): void {
  withTxn(db, () => {
    db.prepare(
      `DELETE FROM order_items WHERE (venue_id, order_id) IN (
         SELECT o.venue_id, o.id FROM orders o JOIN tables t
           ON t.venue_id = o.venue_id AND t.id = o.table_id
         WHERE o.venue_id IN (?, ?) AND o.id LIKE 'dev-order-lb-%'
           OR (o.venue_id IN (?, ?) AND t.label LIKE ?)
       )`,
    ).run(
      DEVELOPMENT_VENUE_ID,
      ISOLATION_VENUE_ID,
      DEVELOPMENT_VENUE_ID,
      ISOLATION_VENUE_ID,
      `${MARK}%`,
    );
    db.prepare(
      `DELETE FROM orders WHERE id LIKE 'dev-order-lb-%'
         OR (venue_id IN (?, ?) AND table_id IN (SELECT id FROM tables WHERE label LIKE ?))`,
    ).run(DEVELOPMENT_VENUE_ID, ISOLATION_VENUE_ID, `${MARK}%`);
    db.prepare(`DELETE FROM tables WHERE id LIKE 'dev-table-lb-%' OR label LIKE ?`).run(`${MARK}%`);
    // Comprobación dentro de la transacción: nada marcado sobrevive.
    const leftover = db
      .prepare(`SELECT COUNT(*) AS n FROM tables WHERE id LIKE 'dev-table-lb-%' OR label LIKE ?`)
      .get(`${MARK}%`) as { n: number };
    if (leftover.n !== 0) throw new Error(`Sobras T04 tras la purga: ${leftover.n}`);
  });
}

/**
 * Fixtures de Local B (estados derivados y cerradas del día): insersión idempotente
 * con IDs deterministas. El monto de la cuenta abierta sale de la regla de T04
 * (Σ líneas redondeadas): 4300×500 + 4400×1500 = 2150 + 6600.
 */
function insertLocalBFixtures(db: LocalDb): void {
  const now = Date.now();
  const day = businessDayKey(now, TZ, CUTOFF);
  const { startMs, endMs } = businessDayInterval(day, TZ, CUTOFF);
  // Cerrada SIEMPRE dentro del día de negocio vigente (a cualquier hora local):
  const closedAt = Math.max(startMs + 60_000, Math.min(now - 3_600_000, endMs - 60_000));
  withTxn(db, () => {
    db.prepare(
      `INSERT OR IGNORE INTO tables (id, venue_id, label, zone, seats, active) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run("dev-table-lb-1", ISOLATION_VENUE_ID, "Mesa de Local B 1", "Salón", 4, 1);
    db.prepare(
      `INSERT OR IGNORE INTO tables (id, venue_id, label, zone, seats, active) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run("dev-table-lb-2", ISOLATION_VENUE_ID, "Mesa de Local B 2", "Terraza", 2, 1);
    db.prepare(
      `INSERT OR IGNORE INTO orders (id, venue_id, table_id, status, guests_count, notes, bill_requested_at, opened_by, opened_at, closed_at, closed_by, updated_at)
       VALUES (?, ?, ?, 'abierta', ?, ?, NULL, ?, ?, NULL, NULL, ?)`,
    ).run(
      "dev-order-lb-ocupada",
      ISOLATION_VENUE_ID,
      "dev-table-lb-1",
      3,
      "Fixtures sintéticos de T04",
      ISOLATION_ADMIN.id,
      now - 2 * 3_600_000,
      now,
    );
    db.prepare(
      `INSERT OR IGNORE INTO orders (id, venue_id, table_id, status, guests_count, notes, bill_requested_at, opened_by, opened_at, closed_at, closed_by, updated_at)
       VALUES (?, ?, ?, 'abierta', ?, ?, ?, ?, ?, NULL, NULL, ?)`,
    ).run(
      "dev-order-lb-cuenta",
      ISOLATION_VENUE_ID,
      "dev-table-lb-2",
      2,
      "Fixtures sintéticos de T04",
      now - 30 * 60_000,
      ISOLATION_ADMIN.id,
      now - 3 * 3_600_000,
      now,
    );
    db.prepare(
      `INSERT OR IGNORE INTO orders (id, venue_id, table_id, status, guests_count, notes, bill_requested_at, opened_by, opened_at, closed_at, closed_by, updated_at)
       VALUES (?, ?, ?, 'cerrada', ?, ?, NULL, ?, ?, ?, ?, ?)`,
    ).run(
      "dev-order-lb-cerrada",
      ISOLATION_VENUE_ID,
      "dev-table-lb-2",
      4,
      "",
      ISOLATION_ADMIN.id,
      startMs,
      closedAt,
      ISOLATION_ADMIN.id,
      closedAt,
    );
    db.prepare(
      `INSERT OR IGNORE INTO order_items (id, venue_id, order_id, product_id, product_name, category_id, category_name, unit_price_clp, qty_milli, notes, created_at)
       VALUES (?, ?, ?, 'dev-product-localb', 'Café exclusivo de Local B', 'dev-cat-localb', 'Carta de Local B', ?, ?, '', ?)`,
    ).run(
      "dev-item-lb-1",
      ISOLATION_VENUE_ID,
      "dev-order-lb-ocupada",
      4300,
      500,
      now - 2 * 3_600_000,
    );
    db.prepare(
      `INSERT OR IGNORE INTO order_items (id, venue_id, order_id, product_id, product_name, category_id, category_name, unit_price_clp, qty_milli, notes, created_at)
       VALUES (?, ?, ?, 'dev-product-localb', 'Café exclusivo de Local B', 'dev-cat-localb', 'Carta de Local B', ?, ?, '', ?)`,
    ).run(
      "dev-item-lb-2",
      ISOLATION_VENUE_ID,
      "dev-order-lb-ocupada",
      4400,
      1500,
      now - 2 * 3_600_000,
    );
  });
}

function createTablesViaApi(
  page: Page,
  headers: Record<string, string>,
  rows: Array<{ label: string; zone?: string; seats?: number }>,
): Promise<Array<{ id: string }>> {
  return Promise.all(
    rows.map(async (row) => {
      const response = await page.request.post("/api/tables", {
        data: row,
        headers,
      });
      expect(response.ok(), `la mesa "${row.label}" debió crearse por API`).toBe(true);
      return ((await response.json()) as { table: { id: string } }).table;
    }),
  );
}

function cardByLabel(page: Page, label: string) {
  return page
    .locator('[data-testid="table-card"]')
    .filter({ has: page.locator(".mesas-table-card__label", { hasText: label }) });
}

/** Tarjetas propias del test: el seed demo puede añadir más mesas al local. */
function t04Cards(page: Page) {
  return page.locator('[data-testid="table-card"]').filter({ hasText: MARK });
}

/**
 * Ventana móvil/escritorio del contrato: al menos 44×44 px en controles primarios.
 */
async function expectTouchTarget(
  element: {
    boundingBox: () => Promise<{ width: number; height: number } | null>;
  },
  label: string,
): Promise<void> {
  const box = await element.boundingBox();
  expect(box, `caja visible de ${label}`).not.toBeNull();
  expect(box!.width, `${label} debe medir 44 px de ancho`).toBeGreaterThanOrEqual(44);
  expect(box!.height, `${label} debe medir 44 px de alto`).toBeGreaterThanOrEqual(44);
}

// --------------------------------- casos de API ---------------------------------

test.describe("API de mesas y cuentas (contrato de T04)", () => {
  test("contexto, roles, validación, aislamiento, día de negocio y concurrencia", async ({
    playwright,
  }) => {
    test.setTimeout(240_000);
    const { client, venueId, headers } = await adminClient(playwright);
    expect(venueId, "el admin de ejemplo debió abrir en el local principal").toBe(
      DEVELOPMENT_VENUE_ID,
    );
    const db = openLocalDb();
    purgeT04(db);
    insertLocalBFixtures(db);
    const today = businessDayKey(Date.now(), TZ, CUTOFF);
    const { startMs, endMs } = businessDayInterval(today, TZ, CUTOFF);

    // Lista final del test y formas exactas.
    const TABLE_KEYS = ["active", "id", "label", "openOrder", "seats", "state", "zone"];
    const OPEN_ORDER_KEYS = ["amountClp", "guestsCount", "id", "openedAt", "openedByName"];
    const ORDER_KEYS = [
      "amountClp",
      "billRequestedAt",
      "closedAt",
      "guestsCount",
      "id",
      "openedAt",
      "openedByName",
      "status",
      "tableId",
      "tableLabel",
    ];

    // ---- 1. Contexto: el encabezado X-Venue-Id es precondición y se valida en servidor.
    const missing = await client.get("/api/tables", { headers: { Origin: BASE } });
    expect(missing.status(), "sin encabezado debe ser 400").toBe(400);
    const malformed = await client.get("/api/tables", { headers: venueHeaders("! id inválido") });
    expect(malformed.status(), "encabezado inválido debe ser 400").toBe(400);
    const mismatched = await client.get("/api/tables", {
      headers: venueHeaders("dev-venue-que-no-es-el-activo"),
    });
    expect(mismatched.status(), "encabezado ajeno al local activo debe ser 409").toBe(409);
    expect(((await mismatched.json()) as { error: { code: string } }).error.code).toBe(
      "VENUE_CONTEXT_CHANGED",
    );

    // ---- 2. Alta y forma exacta del listado.
    const unoCreated = (await (
      await client.post("/api/tables", {
        data: { label: "Mesa T04 API Uno", zone: " Salón T04 ", seats: 4 },
        headers,
      })
    ).json()) as { table: TableShape };
    expect(unoCreated.table.zone, "la zona debe recortarse").toBe("Salón T04");
    expect(unoCreated.table.seats).toBe(4);
    expect(unoCreated.table.active).toBe(true);
    expect(unoCreated.table.state).toBe("libre");
    expect(unoCreated.table.openOrder).toBeNull();
    expectKeys(unoCreated.table, TABLE_KEYS, "mesa creada por POST");
    const unoId = unoCreated.table.id;

    const tresCreated = (await (
      await client.post("/api/tables", { data: { label: "Mesa T04 API Tres" }, headers })
    ).json()) as { table: TableShape };
    expect(tresCreated.table.seats, "asientos por defecto 2").toBe(2);
    expect(tresCreated.table.zone, "zona por defecto 'salón'").toBe("salón");
    const tresId = tresCreated.table.id;
    const dosCreated = (await (
      await client.post("/api/tables", {
        data: { label: "Mesa T04 API Dos", zone: "Terraza T04", seats: 2 },
        headers,
      })
    ).json()) as { table: TableShape };
    const dosId = dosCreated.table.id;
    expect(dosId).not.toBe(unoId);

    const initialList = (await (await client.get("/api/tables", { headers })).json()) as {
      tables: TableShape[];
    };
    // El seed conecta mesas demo al local: se compara SOLO el subconjunto marcado por
    // este test, conservando entre ellas el orden contractual del servidor.
    expect(
      initialList.tables
        .filter((table) => table.label.startsWith(MARK))
        .map((table) => table.label),
      "el GET refleja la creación en el orden del servidor",
    ).toEqual(["Mesa T04 API Uno", "Mesa T04 API Dos", "Mesa T04 API Tres"]);
    for (const table of initialList.tables.filter((table) => table.label.startsWith(MARK))) {
      expectKeys(table, TABLE_KEYS, `mesa ${table.label}`);
      expect(table.openOrder).toBeNull();
      expect(table.state).toBe("libre");
    }

    // ---- 3. Validación estricta: nada crea filas.
    for (const [name, body] of [
      ["label de solo espacios", { label: "   " }],
      ["label de 81 caracteres", { label: "a".repeat(81) }],
      ["seats cero", { label: "Mesa inválida seats 0", seats: 0 }],
      ["seats decimal", { label: "Mesa inválida seats 1.5", seats: 1.5 }],
      ["zona vacía", { label: "Mesa inválida zona", zone: "   " }],
      ["campo extra venueId", { label: "Mesa inválida extra", venueId }],
      ["sin label", { zone: "Terraza" }],
    ] as Array<[string, Record<string, unknown>]>) {
      const response = await client.post("/api/tables", { data: body, headers });
      expect(response.status(), `${name} debe responder 400`).toBe(400);
    }
    const emptyPatch = await client.patch(`/api/tables/${unoId}`, { data: {}, headers });
    expect(emptyPatch.status(), "PATCH sin campos debe ser 400").toBe(400);
    const junkPatch = await client.patch(`/api/tables/${unoId}`, {
      data: { status: "ocupa" },
      headers,
    });
    expect(junkPatch.status(), "PATCH con campo ajeno debe ser 400").toBe(400);
    // La lista sigue intacta: un 400 no debe crear filas (las demo del seed pueden
    // aparecer en el listado; se verifica solo el subconjunto marcado de este test).
    expect(
      (
        (await (await client.get("/api/tables?includeInactive=1", { headers })).json()) as {
          tables: TableShape[];
        }
      ).tables
        .filter((table) => table.label.startsWith(MARK))
        .map((table) => table.label),
    ).toEqual(["Mesa T04 API Uno", "Mesa T04 API Dos", "Mesa T04 API Tres"]);
    // includeInactive con un valor distinto de "1" → 400.
    const badInclude = await client.get("/api/tables?includeInactive=0", { headers });
    expect(badInclude.status(), "includeInactive=0 debe ser 400").toBe(400);
    const badIncludeBool = await client.get("/api/tables?includeInactive=true", { headers });
    expect(badIncludeBool.status(), "includeInactive=true debe ser 400").toBe(400);

    // ---- 4. Etiqueta duplicada y carrera de creación de mesas: nunca 500.
    const duplicate = await client.post("/api/tables", {
      data: { label: "Mesa T04 API Uno" },
      headers,
    });
    expect(duplicate.status(), "etiqueta duplicada debe ser 409").toBe(409);
    expect(((await duplicate.json()) as { error: { code: string } }).error.code).toBe(
      "INVALID_INPUT",
    );
    const raceLabel = uniqueName("Mesa T04 Raza");
    const raceTables = await Promise.all([
      client.post("/api/tables", { data: { label: raceLabel }, headers }),
      client.post("/api/tables", { data: { label: raceLabel }, headers }),
    ]);
    expect(
      raceTables.map((response) => response.status()).sort((a, b) => a - b),
      "dos altas concurrentes de la misma mesa: una 201 y una 409, nunca 500",
    ).toEqual([201, 409]);
    const raceWinner = raceTables.findIndex((response) => response.status() === 201);
    expect(raceWinner, "una de las dos debió ganar la carrera").toBeGreaterThanOrEqual(0);
    const raceTableId = ((await raceTables[raceWinner].json()) as { table: { id: string } }).table
      .id;
    expect(
      (
        (await (await client.get("/api/tables", { headers })).json()) as { tables: TableShape[] }
      ).tables.filter((table) => table.label === raceLabel),
      "solo una mesa con la etiqueta de la carrera",
    ).toHaveLength(1);

    // ---- 5. Escritura con encabezado discordante: no cambia filas ni abre cuentas.
    const forbiddenTables = await client.post("/api/tables", {
      data: { label: "Mesa imposible encabezado" },
      headers: venueHeaders("otra-sucursal-distinta"),
    });
    expect(forbiddenTables.status()).toBe(409);
    const forbiddenOrder = await client.post("/api/orders", {
      data: { tableId: tresId },
      headers: venueHeaders("otra-sucursal-distinta"),
    });
    expect(forbiddenOrder.status(), "abrir cuenta con local cambiado debe ser 409").toBe(409);
    const tresAfter = (
      (await (await client.get("/api/tables", { headers })).json()) as { tables: TableShape[] }
    ).tables.find((table) => table.id === tresId);
    expect(tresAfter?.state, "la mesa ajena al encabezado sigue libre").toBe("libre");

    // ---- 6. Mesero: consulta y abre cuentas, pero no administra mesas ni usa inactivos.
    const waiter = await loginClient(playwright, WAITER_EMAIL, WAITER_PASSWORD);
    const waiterSession = await sessionInfo(waiter);
    const waiterHeaders = venueHeaders(waiterSession.activeVenue!.id);
    const waiterList = (await (
      await waiter.get("/api/tables", { headers: waiterHeaders })
    ).json()) as { tables: TableShape[] };
    expect(
      waiterList.tables.every((table) => table.active),
      "el mesero ve solo mesas activas",
    ).toBe(true);
    const waiterInactive = await waiter.get("/api/tables?includeInactive=1", {
      headers: waiterHeaders,
    });
    expect(waiterInactive.status(), "el mesero no puede pedir inactivas").toBe(403);
    const waiterCreate = await waiter.post("/api/tables", {
      data: { label: "Mesa T04 MeseroProhibido" },
      headers: waiterHeaders,
    });
    expect(waiterCreate.status(), "el mesero no puede crear mesas").toBe(403);
    const waiterPatch = await waiter.patch(`/api/tables/${unoId}`, {
      data: { seats: 9 },
      headers: waiterHeaders,
    });
    expect(waiterPatch.status(), "el mesero no puede editar mesas").toBe(403);
    const waiterOrders = (await (
      await waiter.get("/api/orders", { headers: waiterHeaders })
    ).json()) as { businessDay: string; orders: OrderShape[] };
    expectKeys(waiterOrders, ["businessDay", "orders"], "GET /api/orders mesero");
    const meseroOrder = (await (
      await waiter.post("/api/orders", { data: { tableId: unoId }, headers: waiterHeaders })
    ).json()) as { order: OrderShape };
    expect(meseroOrder.order.guestsCount, "comensales por defecto 2").toBe(2);
    expect(meseroOrder.order.amountClp, "cuenta nueva sin líneas cobra $0").toBe(0);
    expect(meseroOrder.order.status).toBe("abierta");
    expect(meseroOrder.order.tableLabel).toBe("Mesa T04 API Uno");
    expect(meseroOrder.order.billRequestedAt).toBeNull();
    expect(meseroOrder.order.closedAt).toBeNull();
    expectKeys(meseroOrder.order, ORDER_KEYS, "cuenta creada por el mesero");
    expect(meseroOrder.order.openedByName, "solo el nombre del personal, sin correo").not.toContain(
      "@",
    );

    // ---- 7. Validación de apertura de cuenta (servidor).
    for (const [name, body, status] of [
      ["sin tableId", {}, 400],
      ["guestsCount 0", { tableId: tresId, guestsCount: 0 }, 400],
      ["guestsCount decimal", { tableId: tresId, guestsCount: 2.5 }, 400],
      ["campo extra venueId", { tableId: tresId, venueId }, 400],
      ["mesa que no existe", { tableId: "no-existe-t4" }, 404],
      ["mesa ajena de Local B", { tableId: "dev-table-lb-1" }, 404],
    ] as Array<[string, Record<string, unknown>, number]>) {
      const response = await client.post("/api/orders", { data: body, headers });
      expect(response.status(), `${name} debe responder ${status}`).toBe(status);
    }

    // ---- 8. Mesa inactiva: PATCH desactiva una libre y bloquea la ocupada.
    const deactivateDos = (await (
      await client.patch(`/api/tables/${dosId}`, { data: { active: false }, headers })
    ).json()) as { table: TableShape };
    expect(deactivateDos.table.active).toBe(false);
    const defaultAfterDos = (await (await client.get("/api/tables", { headers })).json()) as {
      tables: TableShape[];
    };
    expect(
      defaultAfterDos.tables.find((table) => table.id === dosId),
      "el listado por defecto oculta la inactiva",
    ).toBeUndefined();
    const withInactive = (await (
      await client.get("/api/tables?includeInactive=1", { headers })
    ).json()) as { tables: TableShape[] };
    expect(withInactive.tables.find((table) => table.id === dosId)?.active).toBe(false);
    const orderInactive = await client.post("/api/orders", { data: { tableId: dosId }, headers });
    expect(orderInactive.status(), "abrir cuenta en mesa inactiva debe ser 404").toBe(404);
    const blockClosure = await client.patch(`/api/tables/${unoId}`, {
      data: { active: false },
      headers,
    });
    expect(blockClosure.status(), "desactivar una mesas con cuenta abierta debe ser 409").toBe(409);
    expect(((await blockClosure.json()) as { error: { message: string } }).error.message).toMatch(
      /cuenta abierta/,
    );
    const duplicatePatch = await client.patch(`/api/tables/${dosId}`, {
      data: { label: "Mesa T04 API Uno" },
      headers,
    });
    expect(duplicatePatch.status(), "cambiar a etiqueta duplicada debe ser 409").toBe(409);

    // ---- 9. Carrera de apertura en la misma mesa: 201 + 409, nunca 500.
    const raceOpen = await Promise.all([
      client.post("/api/orders", { data: { tableId: raceTableId }, headers }),
      client.post("/api/orders", { data: { tableId: raceTableId }, headers }),
    ]);
    expect(
      raceOpen.map((response) => response.status()).sort((a, b) => a - b),
      "dos aperturas concurrentes: una 201 y una 409",
    ).toEqual([201, 409]);
    const raceWinnerOrder = raceOpen.findIndex((response) => response.status() === 201);
    expect(raceWinnerOrder).toBeGreaterThanOrEqual(0);
    const raceOrder = ((await raceOpen[raceWinnerOrder].json()) as { order: OrderShape }).order;
    expect(raceOrder.guestsCount, "la apertura sin comensales usa 2").toBe(2);
    expectKeys(raceOrder, ORDER_KEYS, "cuenta ganadora de la carrera");

    // ---- 10. GET /api/orders del local principal: día de negocio y formas.
    const mainOrders = (await (await client.get("/api/orders", { headers })).json()) as {
      businessDay: string;
      orders: OrderShape[];
    };
    expect(mainOrders.businessDay, "el día de negocio del root coincide con la regla").toBe(today);
    expect(
      mainOrders.orders
        .filter((order) => order.status === "abierta")
        .map((order) => order.id)
        .sort(),
      "solo las cuentas creadas por este test quedan abiertas; el orden no es contractual",
    ).toEqual([raceOrder.id, meseroOrder.order.id].sort());
    for (const order of mainOrders.orders) {
      expectKeys(order, ORDER_KEYS, `cuenta ${order.id}`);
      expect(order.amountClp, "sin ítems el monto siempre cero").toBe(0);
    }

    // ---- 11. Local B: fixtures visibles solo desde su local.
    const otherClient = await loginClient(playwright, ISOLATION_EMAIL, ISOLATION_PASSWORD);
    const otherSession = await sessionInfo(otherClient);
    expect(otherSession.activeVenue!.id, "Local B abre en su propio local").toBe(
      ISOLATION_VENUE_ID,
    );
    const otherHeaders = venueHeaders(otherSession.activeVenue!.id);
    const otherList = (await (
      await otherClient.get("/api/tables", { headers: otherHeaders })
    ).json()) as { tables: TableShape[] };
    const lbOne = otherList.tables.find((table) => table.id === "dev-table-lb-1");
    const lbTwo = otherList.tables.find((table) => table.id === "dev-table-lb-2");
    expect(lbOne?.state, "Local B 1 con cuenta sin marca → ocupada").toBe("ocupada");
    expect(lbTwo?.state, "Local B 2 con marca de pidiendo cuenta → pidiendo_cuenta").toBe(
      "pidiendo_cuenta",
    );
    // Regla de dinero concertada: Σ líneas redondeadas, no redondeo final.
    expect(lineTotalClp(4300, 500)).toBe(2150);
    expect(lineTotalClp(4400, 1500)).toBe(6600);
    const expectedLbAmount = sumLineTotalsClp([
      { unitPriceClp: 4300, qtyMilli: 500 },
      { unitPriceClp: 4400, qtyMilli: 1500 },
    ]);
    expect(expectedLbAmount).toBe(8750);
    expect(lbOne?.openOrder?.amountClp, "monto por líneas y no float").toBe(expectedLbAmount);
    expect(lbTwo?.openOrder?.amountClp).toBe(0);
    expect(lbOne?.openOrder?.guestsCount).toBe(3);
    expectKeys(lbOne?.openOrder ?? {}, OPEN_ORDER_KEYS, "openOrder de Local B 1");
    expect(lbOne?.openOrder?.openedByName ?? "@", "openOrder no expone correo").not.toContain("@");
    // La marca billRequestedAt jamás sale por la API.
    expect(JSON.stringify(lbTwo?.openOrder), "openOrder no filtra billRequested").not.toContain(
      "billRequestedAt",
    );
    const mainSeesLocalB = (
      (await (await client.get("/api/tables", { headers })).json()) as { tables: TableShape[] }
    ).tables.filter((table) => table.id.startsWith("dev-table-lb"));
    expect(mainSeesLocalB, "el local principal jamás ve mesas de Local B").toEqual([]);

    // Alta y apertura propias de Local B para validar roles y montos en tiempo real.
    const lbOwn = (await (
      await otherClient.post("/api/tables", {
        data: { label: `${MARK}LB Uno`, zone: "Terraza" },
        headers: otherHeaders,
      })
    ).json()) as { table: TableShape };
    const lbOwnOrder = (await (
      await otherClient.post("/api/orders", {
        data: { tableId: lbOwn.table.id, guestsCount: 5 },
        headers: otherHeaders,
      })
    ).json()) as { order: OrderShape };
    expect(lbOwnOrder.order.guestsCount).toBe(5);
    const lbForeignOpen = await otherClient.post("/api/orders", {
      data: { tableId: unoId },
      headers: otherHeaders,
    });
    expect(lbForeignOpen.status(), "Local B no abre cuentas en el local principal").toBe(404);
    const otherOrders = (await (
      await otherClient.get("/api/orders", { headers: otherHeaders })
    ).json()) as { businessDay: string; orders: OrderShape[] };
    expect(otherOrders.businessDay).toBe(today);
    const otherOpen = otherOrders.orders
      .filter((order) => order.status === "abierta")
      .map((order) => order.id)
      .sort();
    expect(otherOpen, "las abiertas de Local B: two fixtures + la propia").toEqual(
      ["dev-order-lb-cuenta", "dev-order-lb-ocupada", lbOwnOrder.order.id].sort(),
    );
    const otherClosed = otherOrders.orders.filter((order) => order.status === "cerrada");
    expect(otherClosed.map((order) => order.id)).toEqual(["dev-order-lb-cerrada"]);
    for (const order of otherClosed) {
      const closedAt = order.closedAt;
      expect(
        typeof closedAt === "number" && closedAt >= startMs && closedAt < endMs,
        "la cerrada del día pertenece al intervalo del día de negocio",
      ).toBe(true);
    }

    // ---- 12. Limpieza: purga SQLite y réplicas vacías por API.
    purgeT04(db);
    const cleanedMain = (await (
      await client.get("/api/tables?includeInactive=1", { headers })
    ).json()) as { tables: TableShape[] };
    expect(
      cleanedMain.tables.filter((table) => table.label.startsWith(MARK)),
      "no quedan mesas marcadas en el local principal",
    ).toEqual([]);
    const cleanedOther = (await (
      await otherClient.get("/api/tables", { headers: otherHeaders })
    ).json()) as { tables: TableShape[] };
    expect(cleanedOther.tables, "Local B queda sin mesas tras la purga").toEqual([]);
    const cleanedOtherOrders = (await (
      await otherClient.get("/api/orders", { headers: otherHeaders })
    ).json()) as { businessDay: string; orders: OrderShape[] };
    expect(cleanedOtherOrders.orders, "Local B queda sin cuentas tras la purga").toEqual([]);
    db.close();
    await client.dispose();
    await waiter.dispose();
    await otherClient.dispose();
  });
});

// --------------------------------- UI del mapa ---------------------------------

test.describe("pantalla del mapa de mesas", () => {
  test("estados, polling, apertura de cuenta y auditoría en el viewport del contrato", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await browserLoginAdmin(page);
    const captured = audit(page);
    const isMobile = test.info().project.name === "movil";
    const size = { width: isMobile ? 390 : 820, height: isMobile ? 844 : 1180 };
    await page.setViewportSize(size);
    const db = openLocalDb();
    purgeT04(db);

    // Mesas sintéticas por API en el navegador (sesión compartida): dos en una zona.
    const uiSession = await sessionInfoFromPage(page);
    const uiHeaders = venueHeaders(uiSession.activeVenue!.id);
    const [tableUno, tableDos, tableBarra] = await createTablesViaApi(page, uiHeaders, [
      { label: "Mesa T04 UI Salón 1", zone: "Salón T04 UI", seats: 4 },
      { label: "Mesa T04 UI Salón 2", zone: "Salón T04 UI", seats: 4 },
      { label: "Mesa T04 UI Barra", zone: "Barra T04 UI", seats: 2 },
    ]);
    expect(
      tableUno.id && tableDos.id && tableBarra.id,
      "las tres mesas debieron crearse",
    ).toBeTruthy();

    await page.goto("/tables");
    await expect(page.getByRole("heading", { name: "Mapa de mesas" })).toBeVisible();
    // Hidratación: los handlers solo existen con JavaScript.
    await expect(page.locator('[data-testid="table-open-button"]').first()).toBeEnabled();
    if (isMobile) {
      expect(await page.evaluate(() => window.innerWidth)).toBe(390);
      expect(await page.evaluate(() => window.innerHeight)).toBe(844);
    } else {
      expect(await page.evaluate(() => window.innerWidth)).toBe(820);
      expect(await page.evaluate(() => window.innerHeight)).toBe(1180);
    }
    // Agrupación por zona: un encabezado por zona y tres tarjetas PROPIAS en total.
    // El nivel de tolerancia es por marca: el seed demo añade mesas al local y no se
    // asume el total exacto de tarjetas del DOM ni del listado de la API.
    await expect(page.locator(".mesas-zone__title", { hasText: "Salón T04 UI" })).toHaveCount(1);
    await expect(page.locator(".mesas-zone__title", { hasText: "Barra T04 UI" })).toHaveCount(1);
    await expect(t04Cards(page)).toHaveCount(3);
    const initialList = (await (
      await page.request.get("/api/tables", { headers: uiHeaders })
    ).json()) as { tables: TableShape[] };
    expect(
      initialList.tables.filter((table) => table.label.startsWith(MARK)),
      "el DOM debe coincidir con la API para las mesas creadas por este test",
    ).toHaveLength(3);
    await expect(t04Cards(page).locator('[data-testid="table-state"]')).toHaveText(
      Array(3).fill(stateText("libre")),
    );
    await expectNoOverflow(page, "mapa-inicial");
    await expectClean(captured, "mapa-inicial");
    await screenshot(page, "t04-ui-map-inicial");

    // Sondeo 3 s: cuenta peticiones GET /api/tables.
    let hits = 0;
    const hitListener = (request: { url(): string }): void => {
      try {
        if (new URL(request.url()).pathname === "/api/tables") hits += 1;
      } catch {
        // URLs inválidas se ignoran; el sondeo solo usa rutas bien formadas.
      }
    };
    page.on("request", hitListener);
    const atStart = hits;
    await page.waitForTimeout(7200);
    expect(
      hits - atStart,
      "el sondeo de 3 s refresca al menos dos veces en 7.2 s",
    ).toBeGreaterThanOrEqual(2);

    // Pestaña oculta: cero refrescos; al volver, refresco inmediato por visibilitychange.
    const atHidden = hits;
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        get: () => true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(7000);
    expect(hits - atHidden, "con la pestaña oculta el sondeo se detiene").toBe(0);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        get: () => document.visibilityState === "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Al volver al primer plano hay refresco inmediato también si el refetch quedó
    // aplazado (`due` corre al terminar el vuelo) y con latencia del server dev.
    const atResume = hits;
    await expect.poll(() => hits - atResume, { timeout: 4000 }).toBeGreaterThanOrEqual(1);

    // Apertura de cuenta desde la tarjeta: comensales 2 por defecto y +1.
    const cardUno = cardByLabel(page, "Mesa T04 UI Salón 1");
    await expectTouchTarget(
      cardUno.getByRole("button", { name: "Abrir cuenta en Mesa T04 UI Salón 1" }),
      "botón Abrir cuenta",
    );
    await cardUno.getByRole("button", { name: "Abrir cuenta en Mesa T04 UI Salón 1" }).click();
    const guestsValue = cardUno.locator('[data-testid="table-open-guests-value"]');
    await expect(guestsValue).toHaveText("2");
    await cardUno
      .getByRole("button", { name: "Agregar un comensal en Mesa T04 UI Salón 1" })
      .click();
    await expect(guestsValue).toHaveText("3");
    await expectTouchTarget(
      cardUno.locator('[data-testid="table-open-guests-add"]'),
      "botón + de comensales",
    );
    await expectTouchTarget(
      cardUno.locator('[data-testid="table-open-guests-remove"]'),
      "botón − de comensales",
    );
    await expectTouchTarget(
      cardUno.locator('[data-testid="table-open-confirm"]'),
      "botón Abrir cuenta del panel",
    );
    await cardUno.locator('[data-testid="table-open-confirm"]').click();
    await expect(page.locator(".mesas-alert--success")).toContainText("Cuenta abierta");
    // Refresco inmediato tras abrir (no espera el siguiente ciclo de 3 s).
    await expect(cardUno).toContainText("Ocupada");
    await expect(cardUno.locator('[data-testid="table-amount"]')).toContainText("$0");
    await expect(cardUno.locator('[data-testid="table-guests"]')).toContainText("3 comensales");
    // El enlace navega a la cuenta de T05; aquí solo se valida su destino.
    const accountHref = await cardUno.locator('[data-testid="table-link"]').getAttribute("href");
    expect(accountHref, "la mesa ocupada apunta a /orders/account/:orderId").toMatch(
      /^\/orders\/account\/[a-f0-9-]+$/,
    );
    await expectTouchTarget(cardUno.locator('[data-testid="table-link"]'), "enlace a la cuenta");

    // Apertura por API en la mesa 2: el sondeo la marca ocupada sin recargar.
    const openedByApi = await page.request.post("/api/orders", {
      data: { tableId: tableDos.id },
      headers: uiHeaders,
    });
    expect(openedByApi.status(), "la apertura por API debió responder 201").toBe(201);
    const cardDos = cardByLabel(page, "Mesa T04 UI Salón 2");
    await expect(cardDos.locator('[data-testid="table-state"]')).toContainText("Ocupada");

    await expectNoOverflow(page, "mapa-intermedio");
    await screenshot(page, "t04-ui-map-intermedio");

    // Fallo de refresco sintético (una sola vez): aviso de error y recuperación sola.
    let syntheticFails = 0;
    let syntheticUrl = "";
    const failOnce = async (route: Route): Promise<void> => {
      if (route.request().method() !== "GET" || syntheticFails > 0) {
        await route.fallback();
        return;
      }
      syntheticFails += 1;
      syntheticUrl = route.request().url();
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "INTERNAL_ERROR", message: "Fallo 503 sintético." },
        }),
      });
    };
    await page.route("**/api/tables", failOnce);
    await expect(page.locator(".mesas-alert--error")).toContainText(/503/, { timeout: 8000 });
    expect(syntheticFails, "el 503 debe activarse exactamente una vez").toBe(1);
    await page.unroute("**/api/tables", failOnce);
    await page.waitForTimeout(5000);
    await expect(
      page.locator(".mesas-alert--error"),
      "el siguiente ciclo del sondeo recupera el mapa",
    ).toHaveCount(0);
    await expect(t04Cards(page), "el mapa recupera las tres tarjetas propias").toHaveCount(3);

    await expectNoOverflow(page, "mapa-final");
    // Fallo provocado a propósito por este flujo, con exigencia de unicidad.
    await expectClean(captured, "mapa-final", {
      failed: [`GET 503 ${syntheticUrl}`],
      console: [
        "Failed to load resource: the server responded with a status of 503 (Service Unavailable)",
      ],
    });
    await screenshot(page, "t04-ui-map-final");

    purgeT04(db);
    db.close();
  });
});

// Texto visible del estado en la tarjeta: la tarjeta muestra ícono y etiqueta juntos
// (spans de `data-testid="table-state"`), así que el texto semántico visible incluye
// el indicador `○ ● ◔`; lo reconstruye del contrato compartido, no se duplica a mano.
function stateText(state: TableShape["state"]): string {
  const presentation = statePresentation[state];
  return `${presentation.icon}${presentation.label}`;
}

test.describe("pantalla del mapa vacía (Local B)", () => {
  test("muestra el estado vacío con guía, sin tarjetas ni fallos", async ({ page }) => {
    test.setTimeout(120_000);
    await browserLoginIsolation(page);
    const captured = audit(page);
    const isMobile = test.info().project.name === "movil";
    const size = { width: isMobile ? 390 : 820, height: isMobile ? 844 : 1180 };
    await page.setViewportSize(size);
    const db = openLocalDb();
    // Local B debe quedar sin mesas: el test de API y el del mapa se limpian al cierre.
    purgeT04(db);
    await page.goto("/tables");
    await expect(page.getByRole("heading", { name: "Mapa de mesas" })).toBeVisible();
    await expect(page.locator('[data-testid="tables-empty"]')).toContainText("No hay mesas");
    await expect(page.locator('[data-testid="table-card"]')).toHaveCount(0);
    if (isMobile) {
      expect(await page.evaluate(() => window.innerWidth)).toBe(390);
    }
    await expectNoOverflow(page, "mapa-vacio");
    await expectClean(captured, "mapa-vacio");
    await screenshot(page, "t04-ui-map-vacio");
    db.close();
  });
});
