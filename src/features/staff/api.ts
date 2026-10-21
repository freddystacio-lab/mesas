import type {
  CreateStaffInput,
  PublicStaff,
  UpdateStaffInput,
} from "../../../shared/auth/contracts";
import { request } from "../auth/api";
import { staffVenueHeader } from "../../../shared/auth/contracts";
export const listStaff = (venueId: string) =>
  request<PublicStaff[]>("/api/staff", "GET", undefined, { [staffVenueHeader]: venueId });
export const createStaff = (body: CreateStaffInput, venueId: string) =>
  request<PublicStaff>("/api/staff", "POST", body, { [staffVenueHeader]: venueId });
export const updateStaff = (userId: string, body: UpdateStaffInput, venueId: string) =>
  request<PublicStaff>(`/api/staff/${encodeURIComponent(userId)}`, "PATCH", body, {
    [staffVenueHeader]: venueId,
  });
