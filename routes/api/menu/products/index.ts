import { and, eq, sql } from "void/db";
import { defineHandler } from "void";
import * as v from "valibot";
import { apiBoundary } from "../../../../shared/auth/http";
import { authDatabase } from "../../../../shared/auth/database";
import { categories, products } from "../../../../db/schema";
import {
  actorIsMenuAdmin,
  findMenuProduct,
  listMenuProducts,
  menuContext,
  requireMenuManager,
  sortMenuProducts,
} from "../_service";
import { staffVenueHeader } from "../../../../shared/auth/contracts";
import { fail, readBody } from "../../../../shared/auth/http";
import {
  createMenuProductSchema,
  menuListQuerySchema,
  normalizeMenuSearch,
} from "../../../../shared/validation/menu";
import { can } from "../../../../shared/rbac";

export const GET = defineHandler(
  apiBoundary(async (c) => {
    const context = await menuContext(c, c.req.header(staffVenueHeader));
    const url = new URL(c.req.url);
    const query = v.safeParse(menuListQuerySchema, {
      q: url.searchParams.get("q") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
      includeInactive: url.searchParams.get("includeInactive") ?? undefined,
    });
    if (!query.success) fail(400, "INVALID_INPUT", "Parámetros de búsqueda inválidos.");
    const includeInactive = query.output.includeInactive === "1";
    // Ver inactivos es parte de administrar el menú, no una opción pública.
    if (includeInactive && !can(context, "menu:manage"))
      fail(403, "FORBIDDEN", "No tienes permiso para realizar esta acción.");
    // Una categoría de otro local o inexistente no se convierte en una lista vacía.
    const categoryId = query.output.category;
    if (categoryId) {
      const [category] = await authDatabase(c)
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.venueId, context.venue.id), eq(categories.id, categoryId)));
      if (!category) fail(404, "NOT_FOUND", "No existe esa categoría en este local.");
    }
    // La consulta ya está limitada al local verificado; `q` solo coteja textos normalizados.
    const products = await listMenuProducts(c, context.venue.id, {
      includeInactive,
      categoryId,
    });
    let selected = products;
    const term = query.output.q;
    if (term) {
      const normalized = normalizeMenuSearch(term);
      selected = selected.filter((product) =>
        normalizeMenuSearch(product.name).includes(normalized),
      );
    }
    return c.json({ products: sortMenuProducts(selected) });
  }),
);

export const POST = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    const context = await requireMenuManager(c, expectedVenueId);
    const body = await readBody(c, createMenuProductSchema);
    const db = authDatabase(c);
    const id = crypto.randomUUID();
    // La fila se inserta solo si la categoría pertenece al local y el actor sigue admin activo.
    const [created] = await db
      .insert(products)
      .select(
        db
          .select({
            id: sql<string>`${id}`.as("id"),
            venueId: sql<string>`${context.venue.id}`.as("venueId"),
            categoryId: sql<string>`${body.categoryId}`.as("categoryId"),
            name: sql<string>`${body.name}`.as("name"),
            priceClp: sql<number>`${body.priceClp}`.as("priceClp"),
            active: sql<boolean>`${body.active === false ? 0 : 1}`.as("active"),
            sortOrder: sql<number>`${body.sortOrder ?? 0}`.as("sortOrder"),
          })
          .from(categories)
          .where(
            and(
              eq(categories.venueId, context.venue.id),
              eq(categories.id, body.categoryId),
              actorIsMenuAdmin(context),
            ),
          ),
      )
      .returning({ id: products.id });
    if (!created) {
      // Revalida contexto y permiso para distinguir revocación de una categoría inexistente.
      await requireMenuManager(c, expectedVenueId);
      const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.venueId, context.venue.id), eq(categories.id, body.categoryId)));
      if (!category) fail(404, "NOT_FOUND", "No existe esa categoría en este local.");
      fail(409, "INVALID_INPUT", "No se pudo crear el producto; actualiza el listado y reintenta.");
    }
    const product = await findMenuProduct(c, context.venue.id, created.id);
    if (!product) fail(500, "INTERNAL_ERROR", "No se pudo leer el producto creado.");
    return c.json({ product }, 201);
  }),
);
