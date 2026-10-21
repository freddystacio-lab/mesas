import type { betterAuth } from "better-auth";
import type { CloudContext } from "void";
import { fail } from "./http";

// Puente acotado al runtime instalado de Void 1.1.12:
// better-auth-shared-D-6z0q0f.mjs: runVoidAuthMiddleware registra esta instancia.
// No crea otro autenticador ni lee/copía secretos desde archivos o variables públicas.
export function nativeAuth(c: CloudContext): ReturnType<typeof betterAuth> {
  const auth = c.get("__voidAuth") as ReturnType<typeof betterAuth> | undefined;
  if (!auth) fail(500, "INTERNAL_ERROR", "No se pudo validar la sesión.");
  return auth;
}
