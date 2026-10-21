import type { SessionContext, VenueMembership } from "../../../shared/auth/contracts";
import { request } from "../auth/api";
export { getSessionContext } from "../auth/api";
export const listVenues = () => request<VenueMembership[]>("/api/venues");
export const selectVenue = (venueId: string) =>
  request<SessionContext>("/api/venues/active", "POST", { venueId });
