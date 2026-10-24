import * as v from "valibot";
import { idSchema } from "./venues";
import type { TableOpenOrder, TableOverview } from "../../src/features/tables/types";

// Contratos de entrada y salida de mesas (T04). Ojo: los identificadores de mesa y
// local provienen del contexto verificado en servidor; el cliente nunca los fija.

// Etiqueta y zona: 1–80 caracteres una vez recortados (como nombre de menú).
export const tableLabelSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1, "La etiqueta no puede quedar vacía."),
  v.maxLength(80, "La etiqueta no puede superar los 80 caracteres."),
);
export const tableZoneSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1, "La zona no puede quedar vacía."),
  v.maxLength(80, "La zona no puede superar los 80 caracteres."),
);

// Entero seguro >= 1: coincide con el CHECK `tables_seats_check` del esquema.
export const seatsSchema = v.pipe(
  v.number(),
  v.integer("Solo se admiten asientos enteros."),
  v.minValue(1, "La mesa debe tener al menos 1 asiento."),
  v.maxValue(9007199254740991, "El valor excede el rango permitido."),
);

export const createTableSchema = v.strictObject({
  label: tableLabelSchema,
  zone: v.optional(tableZoneSchema),
  seats: v.optional(seatsSchema),
});

export const updateTableSchema = v.pipe(
  v.strictObject({
    label: v.optional(tableLabelSchema),
    zone: v.optional(tableZoneSchema),
    seats: v.optional(seatsSchema),
    active: v.optional(v.boolean()),
  }),
  v.check(
    (body) =>
      body.label !== undefined ||
      body.zone !== undefined ||
      body.seats !== undefined ||
      body.active !== undefined,
    "Indica al menos un cambio.",
  ),
);

// includeInactive solo admite ausencia o "1"; cualquier otro valor es 400.
export const tablesListQuerySchema = v.strictObject({
  includeInactive: v.optional(v.literal("1" as const)),
});

// Parámetro de ruta para PATCH de una mesa.
export const tableIdParamSchema = idSchema;

// Tipos públicos del listado (forma exacta de la respuesta; ver T04 en el informe).
export type { TableOpenOrder, TableOverview };

export type CreateTableInput = v.InferOutput<typeof createTableSchema>;
export type UpdateTableInput = v.InferOutput<typeof updateTableSchema>;
