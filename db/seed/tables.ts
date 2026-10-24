import type { SeedContext } from "void/seed";
import { DEVELOPMENT_VENUE_ID } from "./venues";
import { DEVELOPMENT_WAITER, ISOLATION_ADMIN, ISOLATION_VENUE_ID } from "./menu";

// Mesas y fixtures sintéticos de ejemplo (T04), solo para el D1 local del desarrollo.
// IDs deterministas y repetición segura: `void db seed` reinicia la base y los inserts
// usan onConflictDoNothing, así que repetir el módulo no duplica filas ni órdenes.
//
// ORDEN REQUERIDO: seedTablesFixtures va al FINAL de `db/seed.ts`, después de
// seedVenues, seedAuth y seedMenu, porque los fixtures de apertura usan el personal
// creado por seedAuth (dev-user-admin) y seedMenu (dev-user-mesero, dev-user-local-b):
//
//   import { seedTablesFixtures } from "./seed/tables";
//   ...
//   await seedVenues(context);
//   await seedAuth(context);
//   await seedMenu(context);
//   await seedTablesFixtures(context); // <- añadir al final de db/seed.ts

type SeedTable = {
  id: string;
  label: string;
  zone: string;
  seats: number;
  active: boolean;
};

/** 8–12 mesas del local principal en 3 zonas (salón, terraza, barra); una inactiva. */
export const seedTables: SeedTable[] = [
  { id: "dev-table-salon-1", label: "Mesa 1", zone: "Salón", seats: 4, active: true },
  { id: "dev-table-salon-2", label: "Mesa 2", zone: "Salón", seats: 4, active: true },
  { id: "dev-table-salon-3", label: "Mesa 3", zone: "Salón", seats: 6, active: true },
  { id: "dev-table-salon-4", label: "Mesa 4", zone: "Salón", seats: 2, active: true },
  { id: "dev-table-terraza-1", label: "Terraza 1", zone: "Terraza", seats: 4, active: true },
  { id: "dev-table-terraza-2", label: "Terraza 2", zone: "Terraza", seats: 4, active: true },
  { id: "dev-table-terraza-3", label: "Terraza 3", zone: "Terraza", seats: 8, active: true },
  { id: "dev-table-terraza-4", label: "Terraza 4", zone: "Terraza", seats: 2, active: false },
  { id: "dev-table-barra-1", label: "Barra 1", zone: "Barra", seats: 2, active: true },
  { id: "dev-table-barra-2", label: "Barra 2", zone: "Barra", seats: 2, active: true },
];

/**
 * Fixtures de aislamiento y estados en Local B (NUNCA visibles desde el local
 * principal): dos cuentas abiertas, una con "pidiendo la cuenta", y una cerrada
 * hace 2 horas para el listado del día de negocio. Los montos usan la regla de T04:
 * Σ líneas con redondeo por línea (2150 + 6300 = 8450 CLP).
 */
export const ISOLATION_TABLES: SeedTable[] = [
  { id: "dev-table-lb-1", label: "Mesa de Local B 1", zone: "Salón", seats: 4, active: true },
  { id: "dev-table-lb-2", label: "Mesa de Local B 2", zone: "Terraza", seats: 2, active: true },
];

export const HOUR_MS = 60 * 60 * 1000;

type SeedOrderFixture = {
  id: string;
  tableId: string;
  guestsCount: number;
  billRequestedAt: boolean;
  openedHoursAgo: number;
  status: "abierta" | "cerrada";
  closedHoursAgo?: number;
};

export const isolationOrderFixtures: SeedOrderFixture[] = [
  {
    id: "dev-order-lb-ocupada",
    tableId: "dev-table-lb-1",
    guestsCount: 3,
    billRequestedAt: false,
    openedHoursAgo: 2,
    status: "abierta",
  },
  {
    id: "dev-order-lb-cuenta",
    tableId: "dev-table-lb-2",
    guestsCount: 2,
    billRequestedAt: true,
    openedHoursAgo: 3,
    status: "abierta",
  },
  {
    id: "dev-order-lb-cerrada",
    tableId: "dev-table-lb-2",
    guestsCount: 4,
    billRequestedAt: false,
    openedHoursAgo: 7,
    status: "cerrada",
    closedHoursAgo: 2,
  },
];

// Ítems de la cuenta abierta principal en Local B: snapshots de precio vigentes al agregar.
type SeedOrderItem = {
  id: string;
  orderId: string;
  unitPriceClp: number;
  // Cantidad en milésimas: 500 = 0.5 unidades (regla de montos de T04).
  qtyMilli: number;
};

export const isolationOrderItems: SeedOrderItem[] = [
  { id: "dev-item-lb-1", orderId: "dev-order-lb-ocupada", unitPriceClp: 4300, qtyMilli: 500 },
  { id: "dev-item-lb-2", orderId: "dev-order-lb-ocupada", unitPriceClp: 4400, qtyMilli: 1500 },
];

export async function seedTablesFixtures(
  context: SeedContext<typeof import("../schema")>,
): Promise<void> {
  const { db, schema } = context;
  const now = Date.now();
  await db
    .insert(schema.tables)
    .values(seedTables.map((table) => ({ ...table, venueId: DEVELOPMENT_VENUE_ID })))
    .onConflictDoNothing();
  await db
    .insert(schema.tables)
    .values(ISOLATION_TABLES.map((table) => ({ ...table, venueId: ISOLATION_VENUE_ID })))
    .onConflictDoNothing();
  const orderRows = isolationOrderFixtures.map((fixture) => ({
    id: fixture.id,
    venueId: ISOLATION_VENUE_ID,
    tableId: fixture.tableId,
    status: fixture.status,
    guestsCount: fixture.guestsCount,
    notes: "Fixtures sintéticos de T04 (solo desarrollo).",
    billRequestedAt:
      fixture.billRequestedAt && fixture.status === "abierta"
        ? new Date(now - 30 * 60 * 1000)
        : null,
    openedBy: ISOLATION_ADMIN.id,
    openedAt: new Date(now - fixture.openedHoursAgo * HOUR_MS),
    closedAt:
      fixture.status === "cerrada" && fixture.closedHoursAgo !== undefined
        ? new Date(now - fixture.closedHoursAgo * HOUR_MS)
        : null,
    closedBy: fixture.status === "cerrada" ? ISOLATION_ADMIN.id : null,
  }));
  await db.insert(schema.orders).values(orderRows).onConflictDoNothing();
  await db
    .insert(schema.orderItems)
    .values(
      isolationOrderItems.map((item) => ({
        id: item.id,
        venueId: ISOLATION_VENUE_ID,
        orderId: item.orderId,
        productId: "dev-product-localb",
        productName: "Café exclusivo de Local B",
        categoryId: "dev-cat-localb",
        categoryName: "Carta de Local B",
        unitPriceClp: item.unitPriceClp,
        qtyMilli: item.qtyMilli,
        notes: "",
        createdAt: new Date(now - 4 * HOUR_MS),
      })),
    )
    .onConflictDoNothing();
  // El mesero del local principal queda registrado en una apertura solo si el
  // fixture lo requiere: en este seed las aperturas son del admin de Local B.
  void DEVELOPMENT_WAITER;
}
