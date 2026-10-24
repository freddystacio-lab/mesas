import { describe, expect, it } from "vitest";
import {
  CLP_SAFE_MAX,
  ClpOverflowError,
  lineTotalClp,
  sumLineTotalsClp,
} from "../src/features/tables/clp";

// Contrato de dinero de T04 (vale también para T05):
//   total de línea = floor((unitPriceClp × qtyMilli + 500) / 1000)  (mitad hacia arriba)
//   amountClp = Σ totales de línea, en enteros, con resultado seguro comprobado.
describe("regla de montos CLP (linea y suma)", () => {
  it("líneas exactas al peso", () => {
    expect(lineTotalClp(4200, 1500)).toBe(6300); // 1,5 unidades × $4.200
    expect(lineTotalClp(3450, 500)).toBe(1725); // 0,5 × $3.450 (caso del ejemplo de T05)
    expect(lineTotalClp(2900, 1000)).toBe(2900);
    expect(lineTotalClp(0, 500)).toBe(0);
  });

  it("mitad hacia arriba: .5 pesos siempre sube", () => {
    // $4.375 × 0,5 = $2.187,5 → $2.188
    expect(lineTotalClp(4375, 500)).toBe(2188);
    // $4.365 × 0,5 = $2.182,5 → $2.183
    expect(lineTotalClp(4365, 500)).toBe(2183);
    // $1.500 × 0,001 (qtyMilli 1) = $1,5 → $2
    expect(lineTotalClp(1500, 1)).toBe(2);
    // $1.250 × 0,001 (qtyMilli 1) = $1,25 → $1 (más cerca de 1)
    expect(lineTotalClp(1250, 1)).toBe(1);
  });

  it("coincide con la fórmula equivalente en un lote determinista", () => {
    const pairs = [
      [0, 1],
      [1, 999],
      [1234, 1],
      [1999, 999],
      [3450, 500],
      [4375, 500],
      [5500, 1500],
      [9900, 300],
      [9900, 1000],
    ];
    for (const [price, qty] of pairs) {
      const expected = Math.floor((price * qty + 500) / 1000);
      expect(lineTotalClp(price, qty), `precio ${price} qty ${qty}`).toBe(expected);
    }
  });

  it("cantidad 0 redondea a 0 y no rompe la suma", () => {
    expect(lineTotalClp(9900, 0)).toBe(0);
    expect(sumLineTotalsClp([{ unitPriceClp: 9900, qtyMilli: 0 }])).toBe(0);
  });

  it("amountClp: suma los totales de línea redondeados, NO redondea la suma", () => {
    // Dos líneas de $1,25 al peso: cada línea → $1; la suma de líneas → $2.
    // Redondear después de sumar daría $3: el contrato exige $2.
    expect(
      sumLineTotalsClp([
        { unitPriceClp: 1250, qtyMilli: 1 },
        { unitPriceClp: 1250, qtyMilli: 1 },
      ]),
    ).toBe(2);
    // Mixto: 2188 (mitad hacia arriba) + 3300 (exacta) = 5488.
    expect(
      sumLineTotalsClp([
        { unitPriceClp: 4375, qtyMilli: 500 },
        { unitPriceClp: 3300, qtyMilli: 1000 },
      ]),
    ).toBe(5488);
  });

  it("cuenta nueva sin líneas: amountClp = 0", () => {
    expect(sumLineTotalsClp([])).toBe(0);
  });

  it("resultado no seguro: lanza error en vez de devolver un valor aproximado", () => {
    // Un producto por sobre el entero seguro dentro de la línea misma.
    expect(() => lineTotalClp(CLP_SAFE_MAX, CLP_SAFE_MAX)).toThrow(ClpOverflowError);
    // Un total de línea grande pero todavía seguro no es overflow (18,014,398,509,482).
    expect(lineTotalClp(CLP_SAFE_MAX, 2)).toBe(18014398509482);
    // Dos líneas al límite exacto (qty 1000 mili = 1 unidad entera): cada línea
    // queda exactamente en CLP_SAFE_MAX y la suma del total de la cuenta rebasa el entero seguro.
    expect(() =>
      sumLineTotalsClp([
        { unitPriceClp: CLP_SAFE_MAX, qtyMilli: 1000 },
        { unitPriceClp: CLP_SAFE_MAX, qtyMilli: 1000 },
      ]),
    ).toThrow(ClpOverflowError);
  });

  it("entradas inválidas (float, negativo, NaN): nunca pasan por la regla", () => {
    for (const bad of [1.5, -1, Number.NaN, Number.POSITIVE_INFINITY, CLP_SAFE_MAX / 1000]) {
      expect(() => lineTotalClp(bad, 1)).toThrow(ClpOverflowError);
      expect(() => sumLineTotalsClp([{ unitPriceClp: 1000, qtyMilli: bad as number }])).toThrow(
        ClpOverflowError,
      );
    }
  });
});
