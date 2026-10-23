import * as v from "valibot";
import { idSchema } from "./venues";

// Tipos públicos del contrato de T03 (camelCase). Los consumen rutas, páginas y clientes.
export type MenuCategory = { id: string; name: string; sortOrder: number };
export type MenuProduct = {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  priceClp: number;
  active: boolean;
  sortOrder: number;
};

// Entero seguro no negativo: coincide con los CHECK del esquema (sin flotantes).
const SAFE_MAX = 9007199254740991;
export const menuAmountSchema = v.pipe(
  v.number(),
  v.integer("Solo se admiten enteros."),
  v.minValue(0, "El valor no puede ser negativo."),
  v.maxValue(SAFE_MAX, "El valor excede el rango permitido."),
);

export const menuNameSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1, "El nombre no puede quedar vacío."),
  v.maxLength(80, "El nombre no puede superar los 80 caracteres."),
);

// Los objetos de entrada son estrictos: no aceptan venueId, id ni campos extra.
export const createMenuCategorySchema = v.strictObject({
  name: menuNameSchema,
  sortOrder: v.optional(menuAmountSchema),
});
export const updateMenuCategorySchema = v.pipe(
  v.strictObject({
    name: v.optional(menuNameSchema),
    sortOrder: v.optional(menuAmountSchema),
  }),
  v.check(
    (body) => body.name !== undefined || body.sortOrder !== undefined,
    "Indica al menos un cambio.",
  ),
);
export const createMenuProductSchema = v.strictObject({
  name: menuNameSchema,
  priceClp: menuAmountSchema,
  categoryId: idSchema,
  active: v.optional(v.boolean()),
  sortOrder: v.optional(menuAmountSchema),
});
export const updateMenuProductSchema = v.pipe(
  v.strictObject({
    name: v.optional(menuNameSchema),
    priceClp: v.optional(menuAmountSchema),
    categoryId: v.optional(idSchema),
    active: v.optional(v.boolean()),
    sortOrder: v.optional(menuAmountSchema),
  }),
  v.check(
    (body) =>
      body.name !== undefined ||
      body.priceClp !== undefined ||
      body.categoryId !== undefined ||
      body.active !== undefined ||
      body.sortOrder !== undefined,
    "Indica al menos un cambio.",
  ),
);

export type CreateMenuCategoryInput = v.InferOutput<typeof createMenuCategorySchema>;
export type UpdateMenuCategoryInput = v.InferOutput<typeof updateMenuCategorySchema>;
export type CreateMenuProductInput = v.InferOutput<typeof createMenuProductSchema>;
export type UpdateMenuProductInput = v.InferOutput<typeof updateMenuProductSchema>;

// Consulta de productos: includeInactive solo admite ausencia o "1".
export const menuListQuerySchema = v.strictObject({
  q: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80))),
  category: v.optional(idSchema),
  includeInactive: v.optional(v.literal("1" as const)),
});

// Identificadores de parámetro: el validador existente de la tarea 02.
export const menuCategoryIdParamSchema = idSchema;
export const menuProductIdParamSchema = idSchema;

/**
 * Normalización de búsqueda: Unicode NFD, sin marcas diacríticas y en minúsculas.
 * `cafe` encuentra `Café`. Se aplica después de limitar la consulta al local.
 */
export function normalizeMenuSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
