import { getSession, type AuthState } from "void/auth";
import type { CloudContext } from "void";
import { and, eq } from "void/db";
import { authDatabase } from "./database";
import { staff, venues, verificationTable } from "../../db/schema";
import type { PublicUser, SessionContext, VenueContext, VenueMembership } from "./contracts";
import { rolePermissions, passwordChangeIdentifier } from "./policy";
import { clearVenueCookie, readVenueCookie, writeVenueCookie } from "./venue-cookie";
import { fail, guardRequest } from "./http";

export const publicUser = (user: PublicUser): PublicUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
});
export function authenticated(c: CloudContext): AuthState {
  guardRequest(c);
  const state = getSession();
  if (!state) fail(401, "UNAUTHENTICATED", "Inicia sesión para continuar.");
  return state;
}
export async function needsPasswordChange(c: CloudContext, userId: string): Promise<boolean> {
  const [marker] = await authDatabase(c)
    .select({ id: verificationTable.id })
    .from(verificationTable)
    .where(eq(verificationTable.identifier, passwordChangeIdentifier(userId)))
    .limit(1);
  return !!marker;
}
export async function memberships(c: CloudContext, userId: string): Promise<VenueMembership[]> {
  return authDatabase(c)
    .select({ id: venues.id, name: venues.name, role: staff.role })
    .from(staff)
    .innerJoin(venues, eq(staff.venueId, venues.id))
    .where(and(eq(staff.userId, userId), eq(staff.active, true)))
    .orderBy(venues.name, venues.id);
}
export async function sessionContext(c: CloudContext): Promise<SessionContext> {
  guardRequest(c);
  const state = getSession();
  if (!state) {
    clearVenueCookie(c);
    return {
      user: null,
      venues: [],
      activeVenue: null,
      permissions: [],
      needsVenueSelection: false,
      needsPasswordChange: false,
    };
  }
  const currentVenues = await memberships(c, state.user.id);
  const passwordChange = await needsPasswordChange(c, state.user.id);
  const selected = await readVenueCookie(c, state);
  let activeVenue = currentVenues.find((venue) => venue.id === selected) ?? null;
  // Solo la ausencia de cookie permite selección automática. Una cookie inválida exige selección explícita.
  if (selected === undefined && currentVenues.length === 1) {
    activeVenue = currentVenues[0];
    await writeVenueCookie(c, state, activeVenue.id);
  }
  return {
    user: publicUser(state.user),
    venues: currentVenues,
    activeVenue,
    permissions: activeVenue && !passwordChange ? [...rolePermissions[activeVenue.role]] : [],
    needsVenueSelection: currentVenues.length > 0 && !activeVenue,
    needsPasswordChange: passwordChange,
  };
}
export async function requireVenue(c: CloudContext): Promise<VenueContext> {
  authenticated(c);
  const context = await sessionContext(c);
  if (context.needsPasswordChange)
    fail(403, "PASSWORD_CHANGE_REQUIRED", "Cambia tu contraseña inicial para continuar.");
  if (!context.activeVenue)
    fail(403, "VENUE_REQUIRED", "Selecciona un local autorizado para continuar.");
  return {
    user: context.user!,
    venue: { id: context.activeVenue.id, name: context.activeVenue.name },
    role: context.activeVenue.role,
  };
}
