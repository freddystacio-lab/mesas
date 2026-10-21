import type { ReactNode } from "react";
import type { PublicUser } from "../../../../shared/auth/contracts";

export type SessionBarProps = {
  user: PublicUser;
  onLogout: () => void;
  pending?: boolean;
  actions?: ReactNode;
};

/** Cabecera con la identidad de la sesión y la acción de salir. */
export function SessionBar({ user, onLogout, pending = false, actions }: SessionBarProps) {
  return (
    <header className="mesas-session">
      <div className="mesas-session__inner">
        <p className="mesas-session__brand">Mesas</p>
        <div className="mesas-session__user">
          <span className="mesas-session__name">{user.name}</span>
          <span className="mesas-session__email">{user.email}</span>
        </div>
        {actions}
        <button
          className="mesas-button mesas-button--secondary"
          type="button"
          onClick={onLogout}
          disabled={pending}
        >
          {pending ? "Saliendo…" : "Salir"}
        </button>
      </div>
    </header>
  );
}
