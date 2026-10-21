import type { Role } from "../../../../shared/auth/contracts";

/** Etiquetas legibles de los roles del contrato. */
export const roleLabels: Record<Role, string> = {
  mesero: "Mesero",
  caja: "Caja",
  admin: "Administrador",
};

/** Alcance real de cada rol según la matriz de permisos del contrato. */
export const roleDescriptions: Record<Role, string> = {
  mesero: "Consulta las mesas, registra pedidos y solicita la cuenta.",
  caja: "Además divide cuentas, registra pagos, cierra el pedido y revisa reportes.",
  admin: "Además administra la carta, el personal y la configuración de mesas.",
};

export function roleLabel(role: Role): string {
  return roleLabels[role];
}

export function roleDescription(role: Role): string {
  return roleDescriptions[role];
}
