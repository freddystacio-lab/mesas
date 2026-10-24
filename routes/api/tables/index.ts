import { and, eq } from "void/db";
import { defineHandler } from "void";
import { tables } from "../../../db/schema";
import { authDatabase } from "../../../shared/auth/database";
import { can } from "../../../shared/rbac";
import { staffVenueHeader } from "../../../shared/auth/contracts";
import { apiBoundary, fail, readBody } from "../../../shared/auth/http";
import { createTableSchema } from "../../../shared/validation/tables";
import {
  tablesVenueContext,
  requireTablesManage,
  loadTableOverview,
  listTablesOverview,
  parseTablesListQuery,
  insertGuardedTable,
} from "./_service";

/**
 * GET /api/tables requiere `tables:read`, contexto verificado y encabezado
 * `X-Venue-Id` coincidente con el local activo. Devuelve solo las mesas activas
 * por defecto; `includeInactive=1` es exclusivo de administración y cualquier
 * otro valor responde 400 (lo valida el esquema).
 */
export const GET = defineHandler(
  apiBoundary(async (c) => {
    const context = await tablesVenueContext(c, c.req.header(staffVenueHeader));
    const url = new URL(c.req.url);
    const includeInactive = parseTablesListQuery({
      includeInactive: url.searchParams.get("includeInactive"),
    });
    if (includeInactive && !can(context, "tables:manage"))
      fail(403, "FORBIDDEN", "Solo el administrador puede ver mesas inactivas.");
    const overview = await listTablesOverview(c, context.venue.id, { includeInactive });
    return c.json({ tables: overview });
  }),
);

/**
 * POST /api/tables (solo `tables:manage`): crea { label, zone?, seats? }.
 * Etiqueta duplicada en el local → 409. No existe DELETE: se desactiva con PATCH.
 */
export const POST = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireTablesManage(c, expectedVenueId);
    const body = await readBody(c, createTableSchema);
    const db = authDatabase(c);
    const [existing] = await db
      .select({ id: tables.id })
      .from(tables)
      .where(and(eq(tables.venueId, context.venue.id), eq(tables.label, body.label)))
      .limit(1);
    if (existing) fail(409, "INVALID_INPUT", "Ya existe una mesa con esa etiqueta en este local.");
    const createdId = await insertGuardedTable(c, context, body);
    if (!createdId) {
      // Revalida contexto/permiso para distinguir revocación de un choque concurrente.
      await requireTablesManage(c, expectedVenueId);
      const [clash] = await db
        .select({ id: tables.id })
        .from(tables)
        .where(and(eq(tables.venueId, context.venue.id), eq(tables.label, body.label)))
        .limit(1);
      if (clash) fail(409, "INVALID_INPUT", "Ya existe una mesa con esa etiqueta en este local.");
      fail(409, "INVALID_INPUT", "No se pudo crear la mesa; actualiza el listado y reintenta.");
    }
    const table = await loadTableOverview(c, context.venue.id, createdId);
    return c.json({ table }, 201);
  }),
);
