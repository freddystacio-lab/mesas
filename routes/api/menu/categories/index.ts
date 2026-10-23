import { and, eq, sql } from "void/db";
import { defineHandler } from "void";
import { apiBoundary } from "../../../../shared/auth/http";
import { authDatabase } from "../../../../shared/auth/database";
import { categories, staff } from "../../../../db/schema";
import { listMenuCategories, menuContext, requireMenuManager } from "../_service";
import { staffVenueHeader } from "../../../../shared/auth/contracts";
import { fail, readBody } from "../../../../shared/auth/http";
import { createMenuCategorySchema } from "../../../../shared/validation/menu";

export const GET = defineHandler(
  apiBoundary(async (c) => {
    const context = await menuContext(c, c.req.header(staffVenueHeader));
    return c.json({ categories: await listMenuCategories(c, context.venue.id) });
  }),
);

export const POST = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireMenuManager(c, expectedVenueId);
    const body = await readBody(c, createMenuCategorySchema);
    const db = authDatabase(c);
    const id = crypto.randomUUID();
    // La fila se inserta solo si el actor sigue siendo administrador activo en esta sentencia.
    const [created] = await db
      .insert(categories)
      .select(
        db
          .select({
            id: sql<string>`${id}`.as("id"),
            venueId: sql<string>`${context.venue.id}`.as("venueId"),
            name: sql<string>`${body.name}`.as("name"),
            sortOrder: sql<number>`${body.sortOrder ?? 0}`.as("sortOrder"),
          })
          .from(staff)
          .where(
            and(
              eq(staff.userId, context.user.id),
              eq(staff.venueId, context.venue.id),
              eq(staff.role, "admin"),
              eq(staff.active, true),
            ),
          ),
      )
      .returning({
        id: categories.id,
        name: categories.name,
        sortOrder: categories.sortOrder,
      });
    if (!created) {
      // Revalida el contexto para responder el código real si hubo revocación concurrente.
      await requireMenuManager(c, expectedVenueId);
      fail(
        409,
        "INVALID_INPUT",
        "No se pudo crear la categoría; actualiza el listado y reintenta.",
      );
    }
    return c.json({ category: created }, 201);
  }),
);
