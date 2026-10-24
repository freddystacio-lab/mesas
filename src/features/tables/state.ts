import type { TableState } from "./types";

/**
 * Estado derivado de la mesa, desde la cuenta abierta (sin columnas redundantes):
 *   libre            → sin cuenta abierta;
 *   ocupada          → cuenta abierta sin marca de "pidiendo la cuenta";
 *   pidiendo_cuenta  → cuenta abierta con `billRequestedAt`.
 */
export function deriveTableState(
  openOrder: { billRequestedAt: number | null } | null | undefined,
): TableState {
  if (!openOrder) return "libre";
  return openOrder.billRequestedAt === null ? "ocupada" : "pidiendo_cuenta";
}
