import { useState, type FormEvent } from "react";
import type { CreateStaffInput, Role } from "../../../../shared/auth/contracts";
import { Field } from "../../auth/components/Field";
import { FormAvailability, useFormReady } from "../../auth/components/FormAvailability";

export type StaffFormProps = {
  pending: boolean;
  disabled?: boolean;
  onCreate: (input: CreateStaffInput) => Promise<boolean>;
};

type Mode = "crear" | "vincular";

/** Alta de personal: crear una cuenta nueva o vincular una cuenta existente. */
export function StaffForm({ pending, disabled = false, onCreate }: StaffFormProps) {
  const [mode, setMode] = useState<Mode>("crear");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("mesero");
  const [error, setError] = useState<string | null>(null);
  const ready = useFormReady();
  const unavailable = !ready || pending || disabled;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable) return;
    setError(null);
    if (!email.trim()) {
      setError("Escribe el correo de la persona.");
      return;
    }
    if (mode === "crear") {
      if (!name.trim()) {
        setError("Escribe el nombre de la persona.");
        return;
      }
      if (password.length < 12 || password.length > 128) {
        setError("La contraseña inicial necesita entre 12 y 128 caracteres.");
        return;
      }
    }
    const input: CreateStaffInput =
      mode === "crear"
        ? { mode: "create", name: name.trim(), email: email.trim(), password, role }
        : { mode: "link", email: email.trim(), role };

    const ok = await onCreate(input);
    if (!ok) return;
    setName("");
    setEmail("");
    setPassword("");
  }

  return (
    <form
      className="mesas-form"
      method="post"
      action="/api/staff"
      data-form-ready={ready}
      aria-busy={unavailable}
      onSubmit={handleSubmit}
      noValidate
    >
      <FormAvailability ready={ready} />
      <fieldset className="mesas-options" disabled={unavailable}>
        <legend className="mesas-field__label">Cómo agregarlo</legend>
        <div className="mesas-options__list">
          <label className="mesas-option">
            <input
              type="radio"
              name="modo-alta"
              value="crear"
              checked={mode === "crear"}
              onChange={() => setMode("crear")}
            />
            <span>
              <span className="mesas-option__title">Crear cuenta nueva</span>
              <span className="mesas-option__hint">
                La persona entra con una contraseña inicial y debe cambiarla al entrar.
              </span>
            </span>
          </label>
          <label className="mesas-option">
            <input
              type="radio"
              name="modo-alta"
              value="vincular"
              checked={mode === "vincular"}
              onChange={() => setMode("vincular")}
            />
            <span>
              <span className="mesas-option__title">Vincular cuenta existente</span>
              <span className="mesas-option__hint">
                La persona ya tiene cuenta: solo se agrega a este local, sin tocar su contraseña.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {mode === "crear" ? (
        <Field
          id="staff-name"
          label="Nombre"
          value={name}
          onChange={setName}
          disabled={unavailable}
          required
        />
      ) : null}

      <Field
        id="staff-email"
        label="Correo"
        type="email"
        inputMode="email"
        autoComplete="off"
        value={email}
        onChange={setEmail}
        disabled={unavailable}
        required
      />

      {mode === "crear" ? (
        <Field
          id="staff-password"
          label="Contraseña inicial"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          hint="Entre 12 y 128 caracteres. La persona la cambia al entrar."
          disabled={unavailable}
          required
        />
      ) : null}

      <div className="mesas-field">
        <label className="mesas-field__label" htmlFor="staff-role">
          Rol en este local
        </label>
        <select
          className="mesas-select"
          id="staff-role"
          value={role}
          disabled={unavailable}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          <option value="mesero">Mesero</option>
          <option value="caja">Caja</option>
          <option value="admin">Administrador</option>
        </select>
      </div>

      {error ? (
        <p className="mesas-field__error" role="alert">
          {error}
        </p>
      ) : null}

      <button className="mesas-button mesas-button--primary" type="submit" disabled={unavailable}>
        {pending ? "Guardando…" : mode === "crear" ? "Crear cuenta" : "Vincular cuenta"}
      </button>
    </form>
  );
}
