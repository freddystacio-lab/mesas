import type { Permission, Role, SessionContext, VenueContext } from "./contracts";

const common = ["tables:read", "orders:write", "orders:request-bill"] as const;
const cashier = ["splits:write", "payments:write", "orders:close", "reports:read"] as const;
export const rolePermissions: Record<Role, readonly Permission[]> = {
  mesero: common,
  caja: [...common, ...cashier],
  admin: [...common, ...cashier, "menu:manage", "staff:manage", "tables:manage"],
};
export function can(context: SessionContext | VenueContext, permission: Permission): boolean {
  if ("needsPasswordChange" in context) {
    return (
      !context.needsPasswordChange &&
      !!context.activeVenue &&
      context.permissions.includes(permission)
    );
  }
  return rolePermissions[context.role].includes(permission);
}
export function meetsRole(role: Role, minimum: Role): boolean {
  const rank: Record<Role, number> = { mesero: 0, caja: 1, admin: 2 };
  return rank[role] >= rank[minimum];
}
// La tabla verification ya pertenece a Better Auth. Marcador sin credenciales ni datos personales.
export const passwordChangeIdentifier = (userId: string) => `mesas:initial-password:${userId}`;
export const passwordChangeExpiry = new Date("9999-01-01T00:00:00.000Z");
export function internalDestination(value: unknown, fallback = "/venues"): string {
  // Solo landings existentes de T02; nunca destinos arbitrarios, externos o /tables.
  return value === "/venues" || value === "/admin/staff" ? value : fallback;
}
