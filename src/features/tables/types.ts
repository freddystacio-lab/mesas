// Tipos públicos del contrato de T04. Módulo puro: lo consumen rutas del servidor,
// la página del mapa y los clientes, sin importar código de servidor.

export const tableStates = ["libre", "ocupada", "pidiendo_cuenta"] as const;
export type TableState = (typeof tableStates)[number];

/** Resumen de la cuenta abierta de una mesa. `openedByName` es solo el nombre. */
export type TableOpenOrder = {
  id: string;
  guestsCount: number;
  amountClp: number;
  openedAt: number;
  openedByName: string;
};

/** Fila del mapa de mesas. `state` y `openOrder` se derivan en el servidor. */
export type TableOverview = {
  id: string;
  label: string;
  zone: string;
  seats: number;
  active: boolean;
  state: TableState;
  openOrder: TableOpenOrder | null;
};

/** Resumen de una cuenta para GET /api/orders y la respuesta de POST /api/orders. */
export type OrderSummary = {
  id: string;
  tableId: string;
  tableLabel: string;
  status: "abierta" | "cerrada";
  guestsCount: number;
  amountClp: number;
  billRequestedAt: number | null;
  openedAt: number;
  openedByName: string;
  closedAt: number | null;
};
