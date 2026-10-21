import type { ReactNode } from "react";

export type AuthCardProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
};

/** Marco centrado para las pantallas de acceso. */
export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <main className="mesas-auth">
      <div className="mesas-auth__card">
        <p className="mesas-auth__brand">Mesas</p>
        <h1 className="mesas-auth__title">{title}</h1>
        {subtitle ? <p className="mesas-auth__subtitle">{subtitle}</p> : null}
        {children}
        {footer ? <div className="mesas-auth__footer">{footer}</div> : null}
      </div>
    </main>
  );
}
