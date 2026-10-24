import { ApiError } from "../api";

/** Traduce un fallo de la API a un mensaje comprensible, sin datos internos. */
export function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "INVALID_CREDENTIALS":
        return "El correo o la contraseña no son correctos.";
      case "UNAUTHENTICATED":
        return "Tu sesión expiró. Vuelve a iniciar sesión.";
      case "FORBIDDEN":
        return "No tienes permiso para realizar esta acción.";
      case "PASSWORD_CHANGE_REQUIRED":
        return "Primero debes cambiar tu contraseña inicial.";
      case "VENUE_REQUIRED":
        return "Selecciona un local para continuar.";
      case "INVALID_VENUE":
        return "No tienes acceso a ese local.";
      case "VENUE_CONTEXT_CHANGED":
        return "El local cambió en otra pestaña. Revisa el local y el personal antes de volver a intentar el cambio.";
      case "CSRF_REJECTED":
        return "La solicitud debe venir de esta aplicación. Recarga la página e inténtalo de nuevo.";
      case "RATE_LIMITED":
        return "Demasiados intentos. Espera un momento antes de volver a intentarlo.";
      case "INVALID_INPUT":
        // 400 de validación → mensaje genérico. Un 409 es un conflicto de estado
        // (p. ej. cuenta ya abierta, carrera de apertura): el texto del servidor es
        // accionable y se muestra tal cual en vez de ocultarlo.
        return error.status === 409
          ? error.message
          : "Revisa los datos ingresados e inténtalo de nuevo.";
      case "STAFF_CONFLICT":
      case "LAST_ADMIN":
      case "NOT_FOUND":
        return error.message;
      default:
        return error.message || fallback;
    }
  }
  if (error instanceof TypeError) {
    return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
  }
  return fallback;
}

/** La sesión ya no es válida: hay que volver al acceso y limpiar la pantalla. */
export function isSessionExpired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

/** El permiso fue revocado: hay que revalidar el contexto, no solo avisar. */
export function isPermissionDenied(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

export function isVenueContextChanged(error: unknown): boolean {
  return error instanceof ApiError && error.code === "VENUE_CONTEXT_CHANGED";
}
