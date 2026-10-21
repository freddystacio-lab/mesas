import { apiBoundary } from "../../../shared/auth/http";
import { defineHandler } from "void";
import { authenticated, memberships, sessionContext } from "../../../shared/auth/session";
import { writeVenueCookie } from "../../../shared/auth/venue-cookie";
import { fail, readBody } from "../../../shared/auth/http";
import { activeVenueSchema } from "../../../shared/validation/venues";
export const POST = defineHandler(
  apiBoundary(async (c) => {
    const state = authenticated(c);
    const { venueId } = await readBody(c, activeVenueSchema);
    const currentVenues = await memberships(c, state.user.id);
    if (!currentVenues.some((venue) => venue.id === venueId))
      fail(403, "INVALID_VENUE", "No tienes acceso a ese local.");
    await writeVenueCookie(c, state, venueId);
    // c.req sigue teniendo la cookie anterior: responder desde el estado revalidado del nuevo local.
    const context = await sessionContext(c);
    const activeVenue = currentVenues.find((venue) => venue.id === venueId)!;
    const { rolePermissions } = await import("../../../shared/auth/policy");
    return c.json({
      ...context,
      activeVenue,
      needsVenueSelection: false,
      permissions: context.needsPasswordChange ? [] : [...rolePermissions[activeVenue.role]],
    });
  }),
);
