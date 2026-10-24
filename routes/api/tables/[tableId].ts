import { and, eq } from "void/db";
import { defineHandler } from "void";
import { orders } from "../../../db/schema";
import { authDatabase } from "../../../shared/auth/database";
import { staffVenueHeader } from "../../../shared/auth/contracts";
import { apiBoundary, fail, readBody } from "../../../shared/auth/http";
import { updateTableSchema } from "../../../shared/validation/tables";
import { findTable, loadTableOverview, requireTablesManage, updateGuardedTable } from "./_service";

/**
 * PATCH /api/tables/:tableId (solo `tables:manage`): actualiza label/zone/seats/active.
 * No existe DELETE: desactivar con `active: false`; la propia sentencia bloquea el caso
 * de la mesa con una cuenta abierta (409). Etiqueta duplicada en el local → 409.
 */
export const PATCH = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireTablesManage(c, expectedVenueId);
    const tableId = c.req.param("tableId") ?? "";
    const body = await readBody(c, updateTableSchema);
    const db = authDatabase(c);
    const updated = await updateGuardedTable(c, context, tableId, body);
    if (!updated) {
      // Revalida contexto/permiso: una revocación concurrente no se disfraza de 404.
      await requireTablesManage(c, expectedVenueId);
      const target = await findTable(c, context.venue.id, tableId);
      if (!target) fail(404, "NOT_FOUND", "No existe esa mesa en este local.");
      if (body.active === false) {
        const [openOrder] = await db
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.venueId, context.venue.id),
              eq(orders.tableId, tableId),
              eq(orders.status, "abierta"),
            ),
          )
          .limit(1);
        if (openOrder)
          fail(
            409,
            "INVALID_INPUT",
            "La mesa tiene una cuenta abierta; ciérrala antes de desactivarla.",
          );
      }
      // Los choques restantes son la etiqueta duplicada (u otro guard del UPDATE).
      fail(
        409,
        "INVALID_INPUT",
        body.label !== undefined
          ? "Ya existe una mesa con esa etiqueta en este local."
          : "No se pudo actualizar la mesa; actualiza el listado y reintenta.",
      );
    }
    const table = await loadTableOverview(c, context.venue.id, tableId);
    return c.json({ table });
  }),
);
