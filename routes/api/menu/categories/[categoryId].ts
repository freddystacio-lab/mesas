import { and, eq, sql } from "void/db";
import { apiBoundary } from "../../../../shared/auth/http";
import { defineHandler } from "void";
import { authDatabase } from "../../../../shared/auth/database";
import { categories } from "../../../../db/schema";
import { actorIsMenuAdmin, menuCategoryParam, requireMenuManager } from "../_service";
import { staffVenueHeader } from "../../../../shared/auth/contracts";
import { fail, readBody } from "../../../../shared/auth/http";
import { updateMenuCategorySchema } from "../../../../shared/validation/menu";

const categoryColumns = {
  id: categories.id,
  name: categories.name,
  sortOrder: categories.sortOrder,
};

export const PATCH = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireMenuManager(c, expectedVenueId);
    const categoryId = menuCategoryParam(c.req.param("categoryId") ?? "");
    const body = await readBody(c, updateMenuCategorySchema);
    const db = authDatabase(c);
    // Un único UPDATE con el guard de administración: la revocación concurrente no aplica.
    const [updated] = await db
      .update(categories)
      .set(body)
      .where(
        and(
          eq(categories.venueId, context.venue.id),
          eq(categories.id, categoryId),
          actorIsMenuAdmin(context),
        ),
      )
      .returning({ id: categories.id });
    if (!updated) {
      await requireMenuManager(c, expectedVenueId);
      fail(404, "NOT_FOUND", "No existe esa categoría en este local.");
    }
    const [category] = await db
      .select(categoryColumns)
      .from(categories)
      .where(and(eq(categories.venueId, context.venue.id), eq(categories.id, updated.id)));
    return c.json({ category });
  }),
);

export const DELETE = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireMenuManager(c, expectedVenueId);
    const categoryId = menuCategoryParam(c.req.param("categoryId") ?? "");
    const db = authDatabase(c);
    // Sin borrado en cascada: solo se elimina si ya no tiene productos en este local.
    const [deleted] = await db
      .delete(categories)
      .where(
        and(
          eq(categories.venueId, context.venue.id),
          eq(categories.id, categoryId),
          actorIsMenuAdmin(context),
          sql`not exists (
            select 1 from products as dependent
            where dependent.venue_id = ${context.venue.id} and dependent.category_id = ${categoryId}
          )`,
        ),
      )
      .returning({ id: categories.id });
    if (!deleted) {
      await requireMenuManager(c, expectedVenueId);
      const [existing] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.venueId, context.venue.id), eq(categories.id, categoryId)));
      if (!existing) fail(404, "NOT_FOUND", "No existe esa categoría en este local.");
      fail(
        409,
        "INVALID_INPUT",
        "La categoría aún tiene productos. Vacíala o mueve esos productos antes de eliminarla.",
      );
    }
    return c.json({ success: true });
  }),
);
