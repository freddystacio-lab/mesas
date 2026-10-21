import type {
  ApiErrorBody,
  AuthResult,
  ChangePasswordInput,
  LoginInput,
  SessionContext,
} from "../../../shared/auth/contracts";
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorBody["error"]["code"],
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
// Solo rutas internas fijas desde los clientes públicos. Nunca se registran bodies ni cookies.
export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await globalThis.fetch(path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json()) as T | ApiErrorBody;
  if (!response.ok) {
    const error = (data as ApiErrorBody).error;
    throw new ApiError(
      response.status,
      error?.code ?? "INTERNAL_ERROR",
      error?.message ?? "No se pudo completar la solicitud.",
    );
  }
  return data as T;
}
export const getSessionContext = () => request<SessionContext>("/api/venues/session");
export async function login(body: LoginInput): Promise<SessionContext> {
  await request<AuthResult>("/api/auth/sign-in/email", "POST", body);
  return getSessionContext();
}
export const logout = () => request<{ success: true }>("/api/auth/sign-out", "POST", {});
export async function changePassword(body: ChangePasswordInput): Promise<SessionContext> {
  await request<AuthResult>("/api/auth/change-password", "POST", body);
  return getSessionContext();
}
