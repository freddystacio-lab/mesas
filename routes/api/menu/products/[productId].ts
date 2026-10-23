import { and, eq, sql } from "void/db";
import { defineHandler } from "void";
import { apiBoundary } from "../../../../shared/auth/http";
import { authDatabase } from "../../../../shared/auth/database";
import { categories, products } from "../../../../db/schema";
import {
  actorIsMenuAdmin,
  findMenuProduct,
  menuProductParam,
  requireMenuManager,
} from "../_service";
import { staffVenueHeader } from "../../../../shared/auth/contracts";
import { fail, readBody } from "../../../../shared/auth/http";
import { updateMenuProductSchema } from "../../../../shared/validation/menu";

export const PATCH = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireMenuManager(c, expectedVenueId);
    const productId = menuProductParam(c.req.param("productId") ?? "");
    const body = await readBody(c, updateMenuProductSchema);
    const db = authDatabase(c);
    // El guard de categoría viaja DENTRO del propio UPDATE: si otra operación borra la
    // categoría de forma concurrente, SQLite serializa la sentencia y no hay ventana de
    // carrera que dispare una violación de clave foránea (que sería un 500).
    const [updated] = await db
      .update(products)
      .set(body)
      .where(
        and(
          eq(products.venueId, context.venue.id),
          eq(products.id, productId),
          actorIsMenuAdmin(context),
          body.categoryId === undefined
            ? sql`1 = 1`
            : sql`exists (select 1 from categories as target where target.id = ${body.categoryId} and target.venue_id = ${context.venue.id})`,
        ),
      )
      .returning({ id: products.id });
    if (!updated) {
      // Distinguir categoría inexistente/ajena de producto inexistente para responder 404 claro.
      if (body.categoryId !== undefined) {
        const [targetCategory] = await db
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.venueId, context.venue.id), eq(categories.id, body.categoryId)));
        if (!targetCategory) fail(404, "NOT_FOUND", "No existe esa categoría en este local.");
      }
      await requireMenuManager(c, expectedVenueId);
      fail(404, "NOT_FOUND", "No existe ese producto en este local.");
    }
    const product = await findMenuProduct(c, context.venue.id, updated.id);
    if (!product) fail(500, "INTERNAL_ERROR", "No se pudo leer el producto actualizado.");
    return c.json({ product });
  }),
);

export const DELETE = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireMenuManager(c, expectedVenueId);
    const productId = menuProductParam(c.req.param("productId") ?? "");
    const db = authDatabase(c);
    const [deleted] = await db
      .delete(products)
      .where(
        and(
          eq(products.venueId, context.venue.id),
          eq(products.id, productId),
          actorIsMenuAdmin(context),
        ),
      )
      .returning({ id: products.id });
    if (!deleted) {
      await requireMenuManager(c, expectedVenueId);
      fail(404, "NOT_FOUND", "No existe ese producto en este local.");
    }
    return c.json({ success: true });
  }),
);
