/**
 * Regla única de montos en CLP (contrato cerrado de T04; T05 debe usar la misma).
 *
 * 1) El total de cada línea se redondea AL PESO MÁS CERCANO, MITAD HACIA ARRIBA:
 *      lineTotal = floor((unitPriceClp × qtyMilli + 500) / 1000)
 *    Equivalente exacto para valores no negativos, en aritmética entera.
 * 2) El monto de la cuenta (amountClp) es la suma de los totales de línea ya
 *    redondeados: nunca se suma primero y redondea después.
 * 3) amountClp de una cuenta nueva sin líneas es 0.
 *
 * Prohibido float: unitPriceClp y qtyMilli llegan como enteros seguros del esquema
 * (con CHECK de D1). El producto puede superar Number.MAX_SAFE_INTEGER, así que la
 * multiplicación y la suma usan BigInt y el resultado se comprueba antes de volver
 * a Number. Si el monto no cabe en un entero seguro, se lanza un error explícito
 * en lugar de devolver un valor aproximado.
 */
export const CLP_SAFE_MAX = 9007199254740991; // Number.MAX_SAFE_INTEGER, igual al CHECK del esquema.

const HALF = 500n;
const THOUSAND = 1000n;

/** Enter ≥ 0 y seguro: misma acotación que los CHECK del esquema (`safeInteger`). */
function assertSafeClpInput(value: number, field: string): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > CLP_SAFE_MAX) {
    throw new ClpOverflowError(
      `${field} debe ser un entero seguro no negativo (recibido ${value}).`,
    );
  }
}

/** Verifica que el monto exacto en BigInt quepa como entero seguro y lo devuelve como Number. */
function toSafeClp(total: bigint, field: string): number {
  if (total < 0n || total > BigInt(CLP_SAFE_MAX)) {
    throw new ClpOverflowError(`El ${field} excede el rango entero seguro admitido.`);
  }
  return Number(total);
}

export class ClpOverflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClpOverflowError";
  }
}

function lineTotalBig(unitPriceClp: number, qtyMilli: number): bigint {
  assertSafeClpInput(unitPriceClp, "El precio unitario");
  assertSafeClpInput(qtyMilli, "La cantidad");
  return (BigInt(unitPriceClp) * BigInt(qtyMilli) + HALF) / THOUSAND;
}

/** Total en CLP de una línea ya redondeado al peso, mitad hacia arriba. */
export function lineTotalClp(unitPriceClp: number, qtyMilli: number): number {
  return toSafeClp(lineTotalBig(unitPriceClp, qtyMilli), "total de línea");
}

/** La cantidad puede ser 0: una línea con qtyMilli 0 redondea a 0 y la suma no cambia. */

export type MoneyLine = { unitPriceClp: number; qtyMilli: number };

/**
 * amountClp de una cuenta: suma de los totales de línea redondeados.
 * Sin líneas devuelve 0 (cuenta nueva).
 */
export function sumLineTotalsClp(lines: ReadonlyArray<MoneyLine>): number {
  let total = 0n;
  for (const line of lines) {
    total += lineTotalBig(line.unitPriceClp, line.qtyMilli);
  }
  return toSafeClp(total, "monto de la cuenta");
}
