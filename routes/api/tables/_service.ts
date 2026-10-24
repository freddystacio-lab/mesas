import type { CloudContext } from "void";
import { and, eq, inArray, sql } from "void/db";
import * as v from "valibot";
import { orders, orderItems, tables, userTable, venues } from "../../../db/schema";
import { authDatabase } from "../../../shared/auth/database";
import { can, requireVenue } from "../../../shared/rbac";
import type { VenueContext } from "../../../shared/auth/contracts";
import { fail } from "../../../shared/auth/http";
import { idSchema } from "../../../shared/validation/venues";
import { deriveTableState } from "../../../src/features/tables/state";
import {
  ClpOverflowError,
  sumLineTotalsClp,
  type MoneyLine,
} from "../../../src/features/tables/clp";
import {
  tableIdParamSchema,
  tablesListQuerySchema,
  type CreateTableInput,
  type UpdateTableInput,
} from "../../../shared/validation/tables";
import type {
  OrderSummary,
  TableOpenOrder,
  TableOverview,
} from "../../../src/features/tables/types";

// Columnas públicas de mesa. La zona es texto del local; el estado y la cuenta
// abierta se derivan más abajo, nunca se almacenan.
export const tableColumns = {
  id: tables.id,
  label: tables.label,
  zone: tables.zone,
  seats: tables.seats,
  active: tables.active,
};

export function parseTableId(raw: string): string {
  const parsed = v.safeParse(tableIdParamSchema, raw ?? "");
  if (!parsed.success) fail(400, "INVALID_INPUT", "Identificador de mesa inválido.");
  return parsed.output;
}

/**
 * Precondición de las rutas de mesas y cuentas de T04: sesión, pertenencia y local
 * activo verificados en servidor, más el encabezado `X-Venue-Id` presente y
 * coincidente con el local activo. Lo que mande el cliente en body/query nunca
 * autoriza ni selecciona el local de las consultas.
 */
export async function tablesVenueContext(
  c: CloudContext,
  expectedVenueId: unknown,
): Promise<VenueContext> {
  const context = await requireVenue(c);
  const expected = v.safeParse(idSchema, expectedVenueId);
  if (!expected.success)
    fail(400, "INVALID_INPUT", "Falta un local esperado válido en el encabezado X-Venue-Id.");
  if (expected.output !== context.venue.id)
    fail(409, "VENUE_CONTEXT_CHANGED", "El local cambió. Confirma el contexto antes de continuar.");
  return context;
}

/** Escritura de mesas: contexto + permiso `tables:manage` (solo admin activo). */
export async function requireTablesManage(
  c: CloudContext,
  expectedVenueId: unknown,
): Promise<VenueContext> {
  const context = await tablesVenueContext(c, expectedVenueId);
  if (!can(context, "tables:manage"))
    fail(403, "FORBIDDEN", "Solo el administrador puede administrar mesas.");
  return context;
}

/**
 * Predicado de escritura: el actor sigue siendo administrador activo DENTRO de la
 * sentencia; una revocación concurrente no permite altas ni cambios.
 */
export const actorIsTablesAdmin = (context: VenueContext) =>
  sql`exists (select 1 from staff as actor where actor.user_id = ${context.user.id} and actor.venue_id = ${context.venue.id} and actor.active = 1 and actor.role = 'admin')`;

/**
 * Predicado de escritura de cuentas: el actor sigue siendo personal activo del local
 * dentro de la sentencia (evita un 500 por clave foránea si su membresía se revoca
 * justo antes del INSERT).
 */
export const actorStaffActive = (context: VenueContext) =>
  sql`exists (select 1 from staff as actor where actor.user_id = ${context.user.id} and actor.venue_id = ${context.venue.id} and actor.active = 1)`;

export function parseTablesListQuery(params: { includeInactive: string | null }): boolean {
  const parsed = v.safeParse(tablesListQuerySchema, {
    includeInactive: params.includeInactive ?? undefined,
  });
  if (!parsed.success)
    fail(400, "INVALID_INPUT", "El parámetro includeInactive solo admite el valor 1.");
  return parsed.output.includeInactive === "1";
}

/** Mesa pública del local verificado, o null si no existe allí (aidosa por local). */
export async function findTable(
  c: CloudContext,
  venueId: string,
  tableId: string,
): Promise<{ id: string; label: string; zone: string; seats: number; active: boolean } | null> {
  const [row] = await authDatabase(c)
    .select(tableColumns)
    .from(tables)
    .where(and(eq(tables.venueId, venueId), eq(tables.id, tableId)))
    .limit(1);
  return row ?? null;
}

/** Filas crudas de cuentas abiertas del local (para derivar estado y monto). */
type OpenOrderRow = {
  id: string;
  tableId: string;
  guestsCount: number;
  openedAtMs: number;
  openedByName: string;
  billRequestedAtMs: number | null;
};

/** Drizzle entrega `timestamp_ms` como Date; convertimos a los números del contrato. */
async function listOpenOrderRows(c: CloudContext, venueId: string): Promise<OpenOrderRow[]> {
  const rows = await authDatabase(c)
    .select({
      id: orders.id,
      tableId: orders.tableId,
      guestsCount: orders.guestsCount,
      openedAt: orders.openedAt,
      openedByName: userTable.name,
      billRequestedAt: orders.billRequestedAt,
    })
    .from(orders)
    .innerJoin(userTable, eq(userTable.id, orders.openedBy))
    .where(and(eq(orders.venueId, venueId), eq(orders.status, "abierta")));
  return rows.map((row) => ({
    id: row.id,
    tableId: row.tableId,
    guestsCount: row.guestsCount,
    openedAtMs: row.openedAt.getTime(),
    openedByName: row.openedByName,
    billRequestedAtMs: row.billRequestedAt === null ? null : row.billRequestedAt.getTime(),
  }));
}

/**
 * Monto en curso por cuenta: suma de los totales de línea redondeados al peso
 * (mitad hacia arriba por línea). Solo consulta ítems del propio local.
 */
async function amountByOrderId(
  c: CloudContext,
  venueId: string,
  orderIds: string[],
): Promise<Map<string, number>> {
  const amounts = new Map<string, number>();
  if (orderIds.length === 0) return amounts;
  const lines = await authDatabase(c)
    .select({
      orderId: orderItems.orderId,
      unitPriceClp: orderItems.unitPriceClp,
      qtyMilli: orderItems.qtyMilli,
    })
    .from(orderItems)
    .innerJoin(
      orders,
      and(eq(orders.venueId, orderItems.venueId), eq(orders.id, orderItems.orderId)),
    )
    .where(and(eq(orderItems.venueId, venueId), inArray(orderItems.orderId, orderIds)));
  const grouped = new Map<string, MoneyLine[]>();
  for (const line of lines) {
    const list = grouped.get(line.orderId) ?? [];
    list.push({ unitPriceClp: line.unitPriceClp, qtyMilli: line.qtyMilli });
    grouped.set(line.orderId, list);
  }
  for (const [orderId, orderLines] of grouped) {
    try {
      amounts.set(orderId, sumLineTotalsClp(orderLines));
    } catch (error) {
      if (error instanceof ClpOverflowError)
        fail(500, "INTERNAL_ERROR", `El monto de la cuenta ${orderId} excede el rango admitido.`);
      throw error;
    }
  }
  return amounts;
}

/** Mapa de mesas del local verificado: estado live derivado y cuenta abierta resumida. */
export async function listTablesOverview(
  c: CloudContext,
  venueId: string,
  options: { includeInactive?: boolean; onlyTableId?: string },
): Promise<TableOverview[]> {
  const db = authDatabase(c);
  const conditions = [eq(tables.venueId, venueId)];
  if (!options.includeInactive) conditions.push(eq(tables.active, true));
  const rows = await db
    .select(tableColumns)
    .from(tables)
    .where(and(...conditions))
    .orderBy(tables.zone, tables.label, tables.id);
  const target = options.onlyTableId
    ? [...rows].filter((row) => row.id === options.onlyTableId)
    : rows;
  const openRows = await listOpenOrderRows(c, venueId);
  const openByTable = new Map<string, OpenOrderRow>();
  for (const row of openRows) openByTable.set(row.tableId, row);
  const amounts = await amountByOrderId(
    c,
    venueId,
    [...openByTable.values()].map((row) => row.id),
  );
  return target.map((table) => {
    const open = openByTable.get(table.id) ?? null;
    const openOrder: TableOpenOrder | null = open
      ? {
          id: open.id,
          guestsCount: open.guestsCount,
          amountClp: amounts.get(open.id) ?? 0,
          openedAt: open.openedAtMs,
          openedByName: open.openedByName,
        }
      : null;
    return {
      id: table.id,
      label: table.label,
      zone: table.zone,
      seats: table.seats,
      active: table.active,
      // El derivador recibe el bloque de cuenta o null: `{ billRequestedAt: null }`
      // significa «cuenta abierta sin marca», NO «mesa libre».
      state: deriveTableState(open ? { billRequestedAt: open.billRequestedAtMs } : null),
      openOrder,
    };
  });
}

/** Resumen único de una mesa con su estado (lectura tras escribir/administrar). */
export async function loadTableOverview(
  c: CloudContext,
  venueId: string,
  tableId: string,
): Promise<TableOverview> {
  const [overview] = await listTablesOverview(c, venueId, {
    includeInactive: true,
    onlyTableId: tableId,
  });
  if (!overview)
    fail(500, "INTERNAL_ERROR", "No se pudo leer la mesa recién escrita en este local.");
  return overview;
}

/** Cuenta abierta de una mesa concreta (para explicar por qué un conflicto ocurrió). */
export async function findOpenOrder(
  c: CloudContext,
  venueId: string,
  tableId: string,
): Promise<{ id: string; openedAtMs: number } | null> {
  const [row] = await authDatabase(c)
    .select({ id: orders.id, openedAt: orders.openedAt })
    .from(orders)
    .where(
      and(eq(orders.venueId, venueId), eq(orders.tableId, tableId), eq(orders.status, "abierta")),
    )
    .limit(1);
  return row ? { id: row.id, openedAtMs: row.openedAt.getTime() } : null;
}

/** Lectura del resumen de UNA cuenta del local (monto por redondeo de líneas). */
export async function findOrderSummary(
  c: CloudContext,
  venueId: string,
  orderId: string,
): Promise<OrderSummary | null> {
  const [row] = await authDatabase(c)
    .select(orderSummaryColumns())
    .from(orders)
    .innerJoin(userTable, eq(userTable.id, orders.openedBy))
    .innerJoin(tables, and(eq(tables.venueId, orders.venueId), eq(tables.id, orders.tableId)))
    .where(and(eq(orders.venueId, venueId), eq(orders.id, orderId)))
    .limit(1);
  if (!row) return null;
  const amounts = await amountByOrderId(c, venueId, [orderId]);
  return {
    id: row.id,
    tableId: row.tableId,
    tableLabel: row.tableLabel,
    status: row.status,
    guestsCount: row.guestsCount,
    amountClp: amounts.get(row.id) ?? 0,
    billRequestedAt: row.billRequestedAt?.getTime() ?? null,
    openedAt: row.openedAt.getTime(),
    openedByName: row.openedByName,
    closedAt: row.closedAt?.getTime() ?? null,
  };
}

/**
 * Resumen de cuentas del local: abiertas siempre y cerradas del día de negocio
 * vigente (intervalo calculado con la zona horaria y corte del local, ver T04).
 */
export async function listOrderSummaries(
  c: CloudContext,
  venueId: string,
  options: { businessDayStartMs: number; businessDayEndMs: number },
): Promise<OrderSummary[]> {
  const db = authDatabase(c);
  const openOrders = await db
    .select(orderSummaryColumns())
    .from(orders)
    .innerJoin(userTable, eq(userTable.id, orders.openedBy))
    .innerJoin(tables, and(eq(tables.venueId, orders.venueId), eq(tables.id, orders.tableId)))
    .where(and(eq(orders.venueId, venueId), eq(orders.status, "abierta")));
  const closedOrders = await db
    .select(orderSummaryColumns())
    .from(orders)
    .innerJoin(userTable, eq(userTable.id, orders.openedBy))
    .innerJoin(tables, and(eq(tables.venueId, orders.venueId), eq(tables.id, orders.tableId)))
    .where(
      and(
        eq(orders.venueId, venueId),
        eq(orders.status, "cerrada"),
        sql`${orders.closedAt} >= ${options.businessDayStartMs}`,
        sql`${orders.closedAt} < ${options.businessDayEndMs}`,
      ),
    );
  const ids = [...openOrders, ...closedOrders].map((row) => row.id);
  const amounts = await amountByOrderId(c, venueId, ids);
  const toSummary = (row: OpenSummaryRow): OrderSummary => ({
    id: row.id,
    tableId: row.tableId,
    tableLabel: row.tableLabel,
    status: row.status,
    guestsCount: row.guestsCount,
    amountClp: amounts.get(row.id) ?? 0,
    billRequestedAt: row.billRequestedAt?.getTime() ?? null,
    openedAt: row.openedAt.getTime(),
    openedByName: row.openedByName,
    closedAt: row.closedAt?.getTime() ?? null,
  });
  return [
    ...openOrders.map(toSummary).sort(byOpened),
    ...closedOrders.map(toSummary).sort(byOpened),
  ];
}

type OpenSummaryRow = {
  id: string;
  tableId: string;
  tableLabel: string;
  status: "abierta" | "cerrada";
  guestsCount: number;
  openedAt: Date;
  openedByName: string;
  billRequestedAt: Date | null;
  closedAt: Date | null;
};

function orderSummaryColumns() {
  return {
    id: orders.id,
    tableId: orders.tableId,
    tableLabel: tables.label,
    status: orders.status,
    guestsCount: orders.guestsCount,
    openedAt: orders.openedAt,
    openedByName: userTable.name,
    billRequestedAt: orders.billRequestedAt,
    closedAt: orders.closedAt,
  };
}

const byOpened = (a: OrderSummary, b: OrderSummary) =>
  a.openedAt - b.openedAt ||
  (a.closedAt ?? Number.MAX_SAFE_INTEGER) - (b.closedAt ?? Number.MAX_SAFE_INTEGER) ||
  a.id.localeCompare(b.id);

/** Creación de mesa: INSERT solo si el local existe y el actor sigue admin activo. */
export async function insertGuardedTable(
  c: CloudContext,
  context: VenueContext,
  body: CreateTableInput,
): Promise<string | null> {
  const db = authDatabase(c);
  const id = crypto.randomUUID();
  const [created] = await db
    .insert(tables)
    .select(
      db
        .select({
          id: sql<string>`${id}`.as("id"),
          venueId: sql<string>`${context.venue.id}`.as("venueId"),
          label: sql<string>`${body.label}`.as("label"),
          zone: sql<string>`${body.zone ?? "salón"}`.as("zone"),
          seats: sql<number>`${body.seats ?? 2}`.as("seats"),
          active: sql<boolean>`1`.as("active"),
        })
        .from(venues)
        .where(
          and(
            eq(venues.id, context.venue.id),
            actorIsTablesAdmin(context),
            // Defensa de concurrencia de la etiqueta: si otro admin la creó primero,
            // la sentencia no inserta y la respuesta explica el conflicto.
            sql`not exists (select 1 from tables as other where other.venue_id = ${context.venue.id} and other.label = ${body.label})`,
          ),
        ),
    )
    .returning({ id: tables.id });
  return created ? created.id : null;
}

/** Actualización de mesa: revisa admin, etiqueta única y bloqueo por cuenta abierta. */
export async function updateGuardedTable(
  c: CloudContext,
  context: VenueContext,
  tableId: string,
  body: UpdateTableInput,
): Promise<boolean> {
  const venueId = context.venue.id;
  const [updated] = await authDatabase(c)
    .update(tables)
    .set(body)
    .where(
      and(
        eq(tables.venueId, venueId),
        eq(tables.id, tableId),
        actorIsTablesAdmin(context),
        body.label === undefined
          ? sql`1 = 1`
          : sql`not exists (select 1 from tables as other where other.venue_id = ${venueId} and other.label = ${body.label} and other.id <> ${tableId})`,
        // Desactivar una mesa con cuenta abierta queda bloqueado en la propia sentencia.
        body.active === false
          ? sql`not exists (select 1 from orders as open_order where open_order.venue_id = ${venueId} and open_order.table_id = ${tableId} and open_order.status = 'abierta')`
          : sql`1 = 1`,
      ),
    )
    .returning({ id: tables.id });
  return !!updated;
}
