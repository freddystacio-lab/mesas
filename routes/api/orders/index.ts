import { and, eq, sql } from "void/db";
import { defineHandler } from "void";
import { orders, tables, venues } from "../../../db/schema";
import { authDatabase } from "../../../shared/auth/database";
import { can } from "../../../shared/rbac";
import { staffVenueHeader } from "../../../shared/auth/contracts";
import { apiBoundary, fail, readBody } from "../../../shared/auth/http";
import { createOrderSchema } from "../../../shared/validation/orders";
import { businessDayInterval, businessDayKey } from "../../../src/features/tables/day";
import {
  actorStaffActive,
  findOpenOrder,
  findOrderSummary,
  findTable,
  listOrderSummaries,
  tablesVenueContext,
} from "../tables/_service";

/**
 * GET /api/orders: cuentas del local verificado (contexto de servidor + encabezado
 * `X-Venue-Id` coincidente con el local activo). Devuelve las abiertas y las cerradas
 * del día de negocio vigente; el intervalo se calcula con `venues.timezone` y
 * `venues.dayCutoffMinutes`. Visible a todo el personal activo del local.
 */
export const GET = defineHandler(
  apiBoundary(async (c) => {
    const context = await tablesVenueContext(c, c.req.header(staffVenueHeader));
    const db = authDatabase(c);
    const [venueRow] = await db
      .select({ timezone: venues.timezone, dayCutoffMinutes: venues.dayCutoffMinutes })
      .from(venues)
      .where(eq(venues.id, context.venue.id))
      .limit(1);
    if (!venueRow)
      fail(500, "INTERNAL_ERROR", "El local activo no está registrado; inicia sesión de nuevo.");
    const cutoff = venueRow.dayCutoffMinutes;
    const businessDay = businessDayKey(Date.now(), venueRow.timezone, cutoff);
    const interval = businessDayInterval(businessDay, venueRow.timezone, cutoff);
    const orders = await listOrderSummaries(c, context.venue.id, {
      businessDayStartMs: interval.startMs,
      businessDayEndMs: interval.endMs,
    });
    return c.json({ businessDay, orders });
  }),
);

/**
 * POST /api/orders: abrir cuenta en una mesa (requiere `orders:write`).
 * Solo acepta { tableId, guestsCount? } con default 2; `tableId` inexistente, ajeno
 * o inactivo → 404. Todo lo demás (venueId, openedBy, status, billRequestedAt y los
 * tiempos) lo fija el servidor/DB. La defensa final de concurrencia es la restricción
 * parcial `orders_one_open_table_unique`: un duplicado (incluso concurrente) responde
 * 409 INVALID_INPUT con mensaje claro, nunca 500. Si la apertura pierde una carrera
 * contra un cierre (había conflicto al insertar y al re-chequear ya no hay cuenta
 * abierta), también responde 409 pidiendo reintento: no es un 404 de mesa inexistente.
 */
export const POST = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await tablesVenueContext(c, expectedVenueId);
    if (!can(context, "orders:write"))
      fail(403, "FORBIDDEN", "No tienes permiso para abrir cuentas.");
    const body = await readBody(c, createOrderSchema);
    const db = authDatabase(c);
    const id = crypto.randomUUID();
    const now = Date.now();
    // INSERT ... SELECT: la fila nace solo si la mesa pertenece al local, está activa
    // y el actor sigue siendo personal activo del local. Sin pre-chequeo de duplicados:
    // la restricción parcial única de T01 es la defensa final; el conflicto se traduce
    // a 409 aquí abajo (nunca 500). Drizzle exige que la SELECT produzca TODAS las
    // columnas y en el orden exacto de la definición de `orders`, por eso se listan
    // id…updatedAt completos y se conserva la atomicidad del INSERT-SELECT.
    const [created] = await db
      .insert(orders)
      .select(
        db
          .select({
            id: sql<string>`${id}`.as("id"),
            venueId: sql<string>`${context.venue.id}`.as("venueId"),
            tableId: tables.id,
            status: sql<string>`'abierta'`.as("status"),
            guestsCount: sql<number>`${body.guestsCount ?? 2}`.as("guestsCount"),
            notes: sql<string>`''`.as("notes"),
            billRequestedAt: sql<Date | null>`null`.as("billRequestedAt"),
            openedBy: sql<string>`${context.user.id}`.as("openedBy"),
            openedAt: sql<Date>`${now}`.as("openedAt"),
            closedAt: sql<Date | null>`null`.as("closedAt"),
            closedBy: sql<string | null>`null`.as("closedBy"),
            updatedAt: sql<Date>`${now}`.as("updatedAt"),
          })
          .from(tables)
          .where(
            and(
              eq(tables.venueId, context.venue.id),
              eq(tables.id, body.tableId),
              eq(tables.active, true),
              actorStaffActive(context),
            ),
          ),
      )
      .onConflictDoNothing()
      .returning({ id: orders.id });
    if (!created) {
      // Distinguir mesa inexistente/inactiva/ajena (404) de cuenta ya abierta (409).
      await tablesVenueContext(c, expectedVenueId);
      const table = await findTable(c, context.venue.id, body.tableId);
      if (!table || !table.active)
        fail(404, "NOT_FOUND", "No existe una mesa activa con ese identificador en este local.");
      const open = await findOpenOrder(c, context.venue.id, body.tableId);
      if (open)
        fail(
          409,
          "INVALID_INPUT",
          "Esta mesa ya tiene una cuenta abierta; revisa el mapa antes de volver a intentar.",
        );
      // Carrera con cierre: al insertar hubo conflicto real (otra cuenta abierta), pero
      // un cierre la retiró antes de este post-chequeo; aquí la mesa existe, está activa
      // y ya no tiene cuenta abierta. No es un 404 de mesa inexistente: se informa
      // conflicto de estado y se pide reintento.
      fail(
        409,
        "INVALID_INPUT",
        "No se pudo abrir la cuenta en este intento; el estado de la mesa cambió; revisa el mapa y reintenta.",
      );
    }
    const summary = await findOrderSummary(c, context.venue.id, created.id);
    if (!summary) fail(500, "INTERNAL_ERROR", "No se pudo leer la cuenta recién creada.");
    return c.json({ order: summary }, 201);
  }),
);
