import * as v from "valibot";
import { idSchema } from "./venues";

// Este archivo es propiedad de T04 y contiene SOLO los tipos de creación de cuenta.
// T05 los reutiliza y agrega los suyos en shared/validation/order-items.ts:
// la extensión va en archivo nuevo, sin editar este módulo.

// Número de comensales: entero seguro >= 1 (CHECK `orders_guests_check` en el esquema).
export const guestsCountSchema = v.pipe(
  v.number(),
  v.integer("Solo se admiten comensales enteros."),
  v.minValue(1, "Debe haber al menos 1 comensal."),
  v.maxValue(9007199254740991, "El valor excede el rango permitido."),
);

/**
 * Apertura de cuenta: SOLO etiqueta de mesa y comensales opcionales (default 2).
 * `venueId`, `openedBy`, `status`, `billRequestedAt` y los tiempos los fija el
 * servidor/DB; campos extra o valores no válidos responden 400.
 */
export const createOrderSchema = v.strictObject({
  tableId: idSchema,
  guestsCount: v.optional(guestsCountSchema),
});

export type CreateOrderInput = v.InferOutput<typeof createOrderSchema>;
