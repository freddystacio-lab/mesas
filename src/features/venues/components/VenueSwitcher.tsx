import type { VenueMembership } from "../../../../shared/auth/contracts";
import { roleLabel } from "../../auth/components/roles";

export type VenueSwitcherProps = {
  venues: VenueMembership[];
  activeVenueId?: string | null;
  onSelect: (venueId: string) => void;
  pendingVenueId?: string | null;
  disabled?: boolean;
  heading?: string;
  description?: string;
  emptyMessage?: string;
};

/**
 * Selector de local reutilizable. No conoce la sesión ni el servidor: recibe los locales
 * ya verificados y devuelve el local elegido.
 */
export function VenueSwitcher({
  venues,
  activeVenueId,
  onSelect,
  pendingVenueId,
  disabled = false,
  heading,
  description,
  emptyMessage = "No tienes locales asignados por ahora.",
}: VenueSwitcherProps) {
  if (venues.length === 0) {
    return <p className="mesas-empty">{emptyMessage}</p>;
  }

  return (
    <section className="mesas-section">
      {heading ? <h2 className="mesas-section__title">{heading}</h2> : null}
      {description ? <p className="mesas-section__hint">{description}</p> : null}
      <ul className="mesas-venues">
        {venues.map((venue) => {
          const active = venue.id === activeVenueId;
          const pending = pendingVenueId === venue.id;
          return (
            <li
              key={venue.id}
              className={active ? "mesas-venue mesas-venue--active" : "mesas-venue"}
            >
              <div className="mesas-venue__info">
                <span className="mesas-venue__name">{venue.name}</span>
                <span className="mesas-venue__role">{roleLabel(venue.role)}</span>
                {active ? <span className="mesas-tag">Local actual</span> : null}
              </div>
              <button
                className="mesas-button mesas-button--secondary"
                type="button"
                onClick={() => onSelect(venue.id)}
                disabled={disabled || pending || active}
              >
                {pending ? "Cambiando…" : active ? "Seleccionado" : "Cambiar a este local"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
