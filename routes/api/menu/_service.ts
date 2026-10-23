import * as v from "valibot";
import type { CloudContext } from "void";
import { and, eq, sql } from "void/db";
import { authDatabase } from "../../../shared/auth/database";
import { categories, products } from "../../../db/schema";
import { can, requireVenue } from "../../../shared/rbac";
import {
  menuCategoryIdParamSchema,
  menuProductIdParamSchema,
  type MenuCategory,
  type MenuProduct,
} from "../../../shared/validation/menu";
import { idSchema } from "../../../shared/validation/venues";
import { fail } from "../../../shared/auth/http";
import type { VenueContext } from "../../../shared/auth/contracts";

export type { MenuCategory, MenuProduct };

export const categoryPublicColumns = {
  id: categories.id,
  name: categories.name,
  sortOrder: categories.sortOrder,
};

// Columnas propias del producto. El nombre de categoría solo existe en consultas con join.
const productColumns = {
  id: products.id,
  categoryId: products.categoryId,
  name: products.name,
  priceClp: products.priceClp,
  active: products.active,
  sortOrder: products.sortOrder,
};

export const productPublicColumns = {
  ...productColumns,
  categoryName: categories.name,
};

/**
 * Precondición única de las rutas de menú: usuario, pertenencia y local activo verificados
 * en el servidor, más el encabezado `X-Venue-Id` presente y coincidente. El ID del cliente
 * nunca autoriza ni selecciona el local de las consultas.
 */
export async function menuContext(
  c: CloudContext,
  expectedVenueId: unknown,
): Promise<VenueContext> {
  const context = await requireVenue(c);
  const expected = v.safeParse(idSchema, expectedVenueId);
  if (!expected.success) fail(400, "INVALID_INPUT", "Falta un local esperado válido.");
  if (expected.output !== context.venue.id)
    fail(409, "VENUE_CONTEXT_CHANGED", "El local cambió. Confirma el contexto antes de continuar.");
  return context;
}

/** Escritura del menú: cualquier lectura ya exige contexto; además exige `menu:manage`. */
export async function requireMenuManager(
  c: CloudContext,
  expectedVenueId: unknown,
): Promise<VenueContext> {
  const context = await menuContext(c, expectedVenueId);
  if (!can(context, "menu:manage"))
    fail(403, "FORBIDDEN", "No tienes permiso para realizar esta acción.");
  return context;
}

// Los predicados de escritura comprueban dentro de la propia sentencia que el actor sigue
// siendo administrador activo: una revocación concurrente no permite cambios.
export const actorIsMenuAdmin = (context: VenueContext) =>
  sql`exists (select 1 from staff as actor where actor.user_id = ${context.user.id} and actor.venue_id = ${context.venue.id} and actor.active = 1 and actor.role = 'admin')`;

const compareByOrder = <T extends { sortOrder: number; name: string; id: string }>(a: T, b: T) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id);

// Listas deterministas: orden, nombre e identificador.
export function sortMenuCategories(rows: MenuCategory[]): MenuCategory[] {
  return [...rows].sort(compareByOrder);
}
export function sortMenuProducts(rows: MenuProduct[]): MenuProduct[] {
  return [...rows].sort(compareByOrder);
}

/** Categorías del local verificado. */
export async function listMenuCategories(
  c: CloudContext,
  venueId: string,
): Promise<MenuCategory[]> {
  const rows = await authDatabase(c)
    .select(categoryPublicColumns)
    .from(categories)
    .where(eq(categories.venueId, venueId));
  return sortMenuCategories(rows);
}

/**
 * Productos del local verificado con el nombre de su categoría.
 * El filtro por local va primero en la sentencia; activos y categoría se resuelven en SQL.
 */
export async function listMenuProducts(
  c: CloudContext,
  venueId: string,
  options: { includeInactive?: boolean; categoryId?: string },
): Promise<MenuProduct[]> {
  const conditions = [eq(products.venueId, venueId)];
  if (!options.includeInactive) conditions.push(eq(products.active, true));
  if (options.categoryId) conditions.push(eq(products.categoryId, options.categoryId));
  const rows = await authDatabase(c)
    .select(productPublicColumns)
    .from(products)
    .innerJoin(
      categories,
      and(eq(categories.venueId, products.venueId), eq(categories.id, products.categoryId)),
    )
    .where(and(...conditions));
  return sortMenuProducts(rows);
}

/** Producto público del local verificado, o `null` si no pertenece a ese local. */
export async function findMenuProduct(
  c: CloudContext,
  venueId: string,
  productId: string,
): Promise<MenuProduct | null> {
  const [row] = await authDatabase(c)
    .select(productPublicColumns)
    .from(products)
    .innerJoin(
      categories,
      and(eq(categories.venueId, products.venueId), eq(categories.id, products.categoryId)),
    )
    .where(and(eq(products.venueId, venueId), eq(products.id, productId)));
  return row ?? null;
}

/** El parámetro del identificador se valida; el local es siempre el contexto verificado. */
export function menuCategoryParam(raw: string): string {
  const parsed = v.safeParse(menuCategoryIdParamSchema, raw);
  if (!parsed.success) fail(400, "INVALID_INPUT", "Identificador de categoría inválido.");
  return parsed.output;
}
export function menuProductParam(raw: string): string {
  const parsed = v.safeParse(menuProductIdParamSchema, raw);
  if (!parsed.success) fail(400, "INVALID_INPUT", "Identificador de producto inválido.");
  return parsed.output;
}
