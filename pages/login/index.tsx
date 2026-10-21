import { useState, type FormEvent } from "react";
import type { Props } from "./index.server";
import { changePassword, login } from "../../src/features/auth/api";
import { Alert } from "../../src/features/auth/components/Alert";
import { AuthCard } from "../../src/features/auth/components/AuthCard";
import { Field } from "../../src/features/auth/components/Field";
import {
  FormAvailability,
  useFormReady,
} from "../../src/features/auth/components/FormAvailability";
import { describeError, isSessionExpired } from "../../src/features/auth/components/errors";
import { useOnlineStatus } from "../../src/features/auth/components/useOnlineStatus";
import "../../src/features/auth/styles/base.css";
import "../../src/features/auth/styles/login.css";

type Mode = "acceso" | "cambio";

type FieldErrors = Partial<
  Record<"email" | "password" | "currentPassword" | "newPassword" | "confirmPassword", string>
>;

export default function LoginPage({ context, destination }: Props) {
  const [mode, setMode] = useState<Mode>(context.needsPasswordChange ? "cambio" : "acceso");
  const [email, setEmail] = useState(context.user?.email ?? "");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const online = useOnlineStatus();
  const ready = useFormReady();
  const unavailable = !ready || pending;

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable) return;
    setError(null);
    setNotice(null);
    const errors: FieldErrors = {};
    if (!email.trim()) errors.email = "Escribe el correo con el que inicias sesión.";
    if (!password) errors.password = "Escribe tu contraseña.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setPending(true);
    try {
      const next = await login({ email: email.trim(), password });
      if (next.needsPasswordChange) {
        setCurrentPassword(password);
        setMode("cambio");
        setNotice("Tu cuenta todavía usa la contraseña inicial. Define una nueva para continuar.");
        return;
      }
      window.location.assign(destination);
    } catch (failure) {
      setError(describeError(failure, "No se pudo iniciar sesión. Inténtalo de nuevo."));
    } finally {
      setPending(false);
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable) return;
    setError(null);
    setNotice(null);
    const errors: FieldErrors = {};
    if (!currentPassword) errors.currentPassword = "Escribe tu contraseña actual.";
    if (newPassword.length < 12) {
      errors.newPassword = "La nueva contraseña necesita al menos 12 caracteres.";
    } else if (newPassword.length > 128) {
      errors.newPassword = "La nueva contraseña no puede superar los 128 caracteres.";
    } else if (newPassword === currentPassword) {
      errors.newPassword = "La nueva contraseña debe ser distinta de la actual.";
    }
    if (confirmPassword !== newPassword) errors.confirmPassword = "Las contraseñas no coinciden.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setPending(true);
    try {
      const next = await changePassword({ currentPassword, newPassword });
      if (next.needsPasswordChange) {
        setError("El cambio no se aplicó. Inténtalo de nuevo.");
        return;
      }
      window.location.assign(destination);
    } catch (failure) {
      if (isSessionExpired(failure)) {
        // La sesión ya no vale: se vuelve al acceso para que la persona pueda entrar de nuevo.
        setMode("acceso");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setFieldErrors({});
        setError("Tu sesión expiró. Vuelve a iniciar sesión para definir tu contraseña.");
        return;
      }
      setError(describeError(failure, "No se pudo cambiar la contraseña. Inténtalo de nuevo."));
    } finally {
      setPending(false);
    }
  }

  function backToAccess() {
    setMode("acceso");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setFieldErrors({});
    setError(null);
    setNotice(null);
  }

  return (
    <AuthCard
      title={mode === "acceso" ? "Iniciar sesión" : "Define tu contraseña"}
      subtitle={
        mode === "acceso"
          ? "Accede con el correo y la contraseña de tu cuenta."
          : "Tu cuenta usa una contraseña inicial. Cámbiala para poder trabajar."
      }
      footer="Las cuentas las crea un administrador del local. No hay registro público."
    >
      {online ? null : (
        <Alert tone="info" title="Sin conexión">
          No hay conexión con el servidor. Podrás escribir, pero no guardar cambios hasta volver a
          estar en línea.
        </Alert>
      )}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {mode === "acceso" ? (
        <form
          className="mesas-form"
          method="post"
          action="/api/auth/sign-in/email"
          data-form-ready={ready}
          aria-busy={unavailable}
          onSubmit={handleLogin}
          noValidate
        >
          <FormAvailability ready={ready} />
          <Field
            id="email"
            label="Correo"
            type="email"
            inputMode="email"
            autoComplete="username"
            value={email}
            onChange={setEmail}
            error={fieldErrors.email}
            disabled={unavailable}
            required
          />
          <Field
            id="password"
            label="Contraseña"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            error={fieldErrors.password}
            disabled={unavailable}
            required
          />
          <button
            className="mesas-button mesas-button--primary mesas-button--block"
            type="submit"
            disabled={unavailable}
          >
            {pending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      ) : (
        <form
          className="mesas-form"
          method="post"
          action="/api/auth/change-password"
          data-form-ready={ready}
          aria-busy={unavailable}
          onSubmit={handlePasswordChange}
          noValidate
        >
          <FormAvailability ready={ready} />
          <Field
            id="currentPassword"
            label="Contraseña actual"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            error={fieldErrors.currentPassword}
            disabled={unavailable}
            required
          />
          <Field
            id="newPassword"
            label="Nueva contraseña"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
            hint="Entre 12 y 128 caracteres."
            error={fieldErrors.newPassword}
            disabled={unavailable}
            required
          />
          <Field
            id="confirmPassword"
            label="Repite la nueva contraseña"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            error={fieldErrors.confirmPassword}
            disabled={unavailable}
            required
          />
          <button
            className="mesas-button mesas-button--primary mesas-button--block"
            type="submit"
            disabled={unavailable}
          >
            {pending ? "Guardando…" : "Guardar contraseña"}
          </button>
          <button
            className="mesas-button mesas-button--secondary mesas-button--block"
            type="button"
            onClick={backToAccess}
            disabled={unavailable}
          >
            Volver al inicio de sesión
          </button>
        </form>
      )}
    </AuthCard>
  );
}
