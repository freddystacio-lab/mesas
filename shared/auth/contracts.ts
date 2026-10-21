// Contrato público de T02. Este módulo no importa código de servidor.
export const roles = ["mesero", "caja", "admin"] as const;
export type Role = (typeof roles)[number];
export const permissions = [
  "tables:read",
  "orders:write",
  "orders:request-bill",
  "splits:write",
  "payments:write",
  "orders:close",
  "reports:read",
  "menu:manage",
  "staff:manage",
  "tables:manage",
] as const;
export type Permission = (typeof permissions)[number];
export type PublicUser = { id: string; name: string; email: string };
export type VenueMembership = { id: string; name: string; role: Role };
export type SessionContext = {
  user: PublicUser | null;
  venues: VenueMembership[];
  activeVenue: VenueMembership | null;
  permissions: Permission[];
  needsVenueSelection: boolean;
  needsPasswordChange: boolean;
};
export type VenueContext = { user: PublicUser; venue: { id: string; name: string }; role: Role };
export type PublicStaff = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
};
export type CreateStaffInput =
  | { mode: "create"; name: string; email: string; password: string; role: Role }
  | { mode: "link"; email: string; role: Role };
export type UpdateStaffInput = { role?: Role; active?: boolean };
// Precondición de la vista, nunca una fuente de autorización.
export const staffVenueHeader = "X-Venue-Id";
export type LoginInput = { email: string; password: string };
export type ChangePasswordInput = { currentPassword: string; newPassword: string };
export type AuthResult = { user: PublicUser };
export type ErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "CSRF_REJECTED"
  | "PASSWORD_CHANGE_REQUIRED"
  | "VENUE_REQUIRED"
  | "INVALID_VENUE"
  | "VENUE_CONTEXT_CHANGED"
  | "INVALID_CREDENTIALS"
  | "NOT_FOUND"
  | "STAFF_CONFLICT"
  | "LAST_ADMIN"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";
export type ApiErrorBody = { error: { code: ErrorCode; message: string } };
