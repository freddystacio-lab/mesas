import { describe, expect, it } from "vitest";
import * as v from "valibot";
import {
  createTableSchema,
  seatsSchema,
  tableIdParamSchema,
  tableLabelSchema,
  tablesListQuerySchema,
  tableZoneSchema,
  updateTableSchema,
} from "../shared/validation/tables";
import { createOrderSchema, guestsCountSchema } from "../shared/validation/orders";

// Validación de entrada de T04: cuerpo estricto (sin extras), recorte 1–80,
// enteros seguros; el servidor nunca acepta venueId ni columnas calculadas.
describe("schemas de mesas", () => {
  it("createTableSchema: label requerido, zone/seats opcionales", () => {
    expect(v.safeParse(createTableSchema, { label: "  Mesa 9  " }).output).toEqual({
      label: "Mesa 9",
    });
    expect(
      v.safeParse(createTableSchema, { label: "Mesa 9", zone: " Terraza ", seats: 4 }).output,
    ).toEqual({ label: "Mesa 9", zone: "Terraza", seats: 4 });
  });

  it("createTableSchema: extras → 400 (strictObject rechaza venueId u otras columnas)", () => {
    expect(v.safeParse(createTableSchema, { label: "Mesa 9", venueId: "dev-venue" }).success).toBe(
      false,
    );
    expect(v.safeParse(createTableSchema, { label: "Mesa 9", active: true }).success).toBe(false);
  });

  it("label/zone: 1–80 tras recortar; vacío o 81 caracteres fallan", () => {
    const long = "a".repeat(81);
    expect(v.safeParse(tableLabelSchema, "   ").success).toBe(false);
    expect(v.safeParse(tableLabelSchema, long).success).toBe(false);
    expect(v.safeParse(tableLabelSchema, "a".repeat(80)).success).toBe(true);
    // " a" ×40 tiene 80 caracteres y recorta a 79: sigue en el rango válido.
    expect(v.safeParse(tableLabelSchema, " a".repeat(40)).output).toHaveLength(79);
    expect(v.safeParse(tableZoneSchema, "  ").success).toBe(false);
    expect(v.safeParse(tableZoneSchema, `${"z".repeat(81)}`).success).toBe(false);
  });

  it("seats: entero >= 1; 0, float, NaN y no-numérico fallan", () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "4"]) {
      expect(v.safeParse(seatsSchema, bad).success, `seats=${String(bad)}`).toBe(false);
    }
    expect(v.safeParse(seatsSchema, 1).success).toBe(true);
    expect(v.safeParse(seatsSchema, 9007199254740991).success).toBe(true);
  });

  it("updateTableSchema exige al menos un campo y rechaza extras", () => {
    expect(v.safeParse(updateTableSchema, {}).success).toBe(false);
    expect(v.safeParse(updateTableSchema, { seats: 6 }).output).toEqual({ seats: 6 });
    expect(v.safeParse(updateTableSchema, { active: false }).output).toEqual({ active: false });
    expect(v.safeParse(updateTableSchema, { id: "x" }).success).toBe(false);
    expect(v.safeParse(updateTableSchema, { status: "ocupa" }).success).toBe(false);
  });

  it("includeInactive: solo ausencia o '1'; cualquier otro valor falla", () => {
    // La ruta siempre parsea un objeto: la ausencia llega como {} o clave undefined.
    expect(
      (v.safeParse(tablesListQuerySchema, {}).output as { includeInactive?: string })
        .includeInactive,
    ).toBeUndefined();
    expect(
      (
        v.safeParse(tablesListQuerySchema, { includeInactive: undefined }).output as {
          includeInactive?: string;
        }
      ).includeInactive,
    ).toBeUndefined();
    // `undefined` crudo no es un objeto: la ruta lo envuelve antes de validar.
    expect(v.safeParse(tablesListQuerySchema, undefined).success).toBe(false);
    expect(v.safeParse(tablesListQuerySchema, { includeInactive: "1" }).success).toBe(true);
    for (const bad of ["0", "true", "2", " 1", 1]) {
      expect(
        v.safeParse(tablesListQuerySchema, { includeInactive: bad }).success,
        `includeInactive=${String(bad)}`,
      ).toBe(false);
    }
  });

  it("tableIdParamSchema: identificador seguro 1..128 [a-zA-Z0-9_-]", () => {
    expect(v.safeParse(tableIdParamSchema, "dev-table-1").success).toBe(true);
    expect(v.safeParse(tableIdParamSchema, "").success).toBe(false);
    for (const bad of ["a/b", "a b", "é", "x".repeat(129)]) {
      expect(v.safeParse(tableIdParamSchema, bad).success).toBe(false);
    }
  });
});

describe("schema de apertura de cuenta (orders)", () => {
  it("solo { tableId, guestsCount? }; cualquier extra → 400", () => {
    expect(v.safeParse(createOrderSchema, { tableId: "t1" }).output).toEqual({ tableId: "t1" });
    expect(v.safeParse(createOrderSchema, { tableId: "t1", guestsCount: 3 }).output).toEqual({
      tableId: "t1",
      guestsCount: 3,
    });
    expect(v.safeParse(createOrderSchema, { tableId: "t1", venueId: "v1" }).success).toBe(false);
    expect(v.safeParse(createOrderSchema, { tableId: "t1", status: "abierta" }).success).toBe(
      false,
    );
    expect(v.safeParse(createOrderSchema, { tableId: "t1", billRequestedAt: 1 }).success).toBe(
      false,
    );
  });

  it("guestsCount: entero >= 1 y seguro; defecto 2 llega solo del servidor", () => {
    for (const bad of [0, -2, 2.5, Number.NaN, "3"]) {
      expect(v.safeParse(guestsCountSchema, bad).success, `guests=${String(bad)}`).toBe(false);
    }
    expect(v.safeParse(createOrderSchema, { tableId: "t1", guestsCount: 0 }).success).toBe(false);
    expect(v.safeParse(createOrderSchema, { guestsCount: 3 }).success).toBe(false); // falta tableId
  });
});
