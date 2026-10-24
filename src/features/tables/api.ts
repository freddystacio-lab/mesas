import { ApiError, request } from "../auth/api";
import { staffVenueHeader } from "../../../shared/auth/contracts";
import { formatClp } from "../menu/format";
import type { OrderSummary, TableOverview } from "./types";

/** Ruta de la cuenta de una mesa (pantalla de T05): T04 solo construye el enlace. */
export const ACCOUNT_ROUTE_PREFIX = "/orders/account";
export function accountRoute(orderId: string): string {
  return `${ACCOUNT_ROUTE_PREFIX}/${encodeURIComponent(orderId)}`;
}

/**
 * Presentación del estado derivado, con texto E ícono propios: nunca solo color.
 */
export const statePresentation: Record<TableOverview["state"], { label: string; icon: string }> = {
  libre: { label: "Libre", icon: "○" },
  ocupada: { label: "Ocupada", icon: "●" },
  pidiendo_cuenta: { label: "Pide la cuenta", icon: "◔" },
};

const venueHeaders = (venueId: string): Record<string, string> => ({
  [staffVenueHeader]: venueId,
});

/** Listado de mesas con estado live; exige el encabezado del local activo. */
export function listTables(venueId: string) {
  return request<{ tables: TableOverview[] }>(
    "/api/tables",
    "GET",
    undefined,
    venueHeaders(venueId),
  );
}

/** Apertura de cuenta: solo { tableId, guestsCount? }; el servidor fija lo demás. */
export function createOrder(body: { tableId: string; guestsCount?: number }, venueId: string) {
  return request<{ order: OrderSummary }>("/api/orders", "POST", body, venueHeaders(venueId));
}

/** Hora legible (reloj del dispositivo) para cuando se abrió la cuenta. */
export function formatOpenedAt(openedAt: number): string {
  return new Intl.DateTimeFormat("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(openedAt));
}

/** Etiqueta accesible de una mesa ocupada, con su monto al peso. */
export function occupiedAriaLabel(table: TableOverview): string {
  const order = table.openOrder;
  if (!order) return `Cuenta de ${table.label}`;
  const guests = order.guestsCount === 1 ? "comensal" : "comensales";
  return `Cuenta de ${table.label}, ${statePresentation[table.state].label.toLowerCase()}, ${formatClp(order.amountClp)} de consumo, ${order.guestsCount} ${guests}, abierta por ${order.openedByName}`;
}

export { ApiError, formatClp };
