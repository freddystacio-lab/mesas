import type { SessionContext } from "../../../../shared/auth/contracts";

/** Contexto vacío: sin identidad, sin locales y sin permisos. */
export const emptyContext: SessionContext = {
  user: null,
  venues: [],
  activeVenue: null,
  permissions: [],
  needsVenueSelection: false,
  needsPasswordChange: false,
};
