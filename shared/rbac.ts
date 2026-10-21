import type { CloudContext } from "void";
import type { Permission, Role, VenueContext } from "./auth/contracts";
import { can, meetsRole } from "./auth/policy";
import { requireVenue } from "./auth/session";
import { fail } from "./auth/http";
export type { Role, Permission, VenueContext } from "./auth/contracts";
export { can, requireVenue };
export async function requirePermission(
  c: CloudContext,
  permission: Permission,
): Promise<VenueContext> {
  const context = await requireVenue(c);
  if (!can(context, permission))
    fail(403, "FORBIDDEN", "No tienes permiso para realizar esta acción.");
  return context;
}
export async function requireRole(c: CloudContext, minimumRole: Role): Promise<VenueContext> {
  const context = await requireVenue(c);
  if (!meetsRole(context.role, minimumRole))
    fail(403, "FORBIDDEN", "No tienes permiso para realizar esta acción.");
  return context;
}
