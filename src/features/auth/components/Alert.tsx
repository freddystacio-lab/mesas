import type { ReactNode } from "react";

export type AlertTone = "error" | "success" | "info";

export type AlertProps = {
  tone: AlertTone;
  title?: string;
  children?: ReactNode;
};

/** Aviso en línea con lectura inmediata por lector de pantalla. */
export function Alert({ tone, title, children }: AlertProps) {
  const role = tone === "error" ? "alert" : "status";
  return (
    <div className={`mesas-alert mesas-alert--${tone}`} role={role}>
      {title ? <strong className="mesas-alert__title">{title}</strong> : null}
      {children}
    </div>
  );
}
