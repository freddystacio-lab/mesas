import type { ChangeEvent } from "react";

export type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  inputMode?: "email" | "text";
};

/** Campo de formulario con etiqueta visible, ayuda y error asociado. */
export function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  hint,
  error,
  required = false,
  disabled = false,
  placeholder,
  inputMode,
}: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value);
  };

  return (
    <div className="mesas-field">
      <label className="mesas-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        className="mesas-input"
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={handleChange}
        autoComplete={autoComplete}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        inputMode={inputMode}
      />
      {hint ? (
        <span className="mesas-field__hint" id={hintId}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="mesas-field__error" id={errorId}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
