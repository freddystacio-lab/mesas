import type { FormEvent } from "react";
import type { TableOverview } from "../types";
import {
  accountRoute,
  formatClp,
  formatOpenedAt,
  occupiedAriaLabel,
  statePresentation,
} from "../api";

const MAX_GUESTS = 40;

export type TableCardProps = {
  table: TableOverview;
  busy: boolean;
  panelOpen: boolean;
  guests: number;
  onOpenPanel: () => void;
  onGuestsChange: (value: number) => void;
  onSubmitOpen: (event: FormEvent<HTMLFormElement>) => void;
  onCancelOpen: () => void;
};

/** Tarjeta de una mesa: estado con texto/ícono/color y su cuenta abierta o el acceso a ella. */
export function TableCard({
  table,
  busy,
  panelOpen,
  guests,
  onOpenPanel,
  onGuestsChange,
  onSubmitOpen,
  onCancelOpen,
}: TableCardProps) {
  const state = statePresentation[table.state];
  const order = table.openOrder;
  const occupied = order !== null;
  const className = `mesas-table-card${occupied ? " mesas-table-card--occupied" : ""}`.concat(
    table.active ? "" : " mesas-table-card--inactive",
  );
  const head = (
    <div className="mesas-table-card__head">
      <h3 className="mesas-table-card__label">{table.label}</h3>
      <span className={`mesas-state mesas-state--${table.state}`} data-testid="table-state">
        <span className="mesas-state__icon" aria-hidden="true">
          {state.icon}
        </span>
        <span className="mesas-state__text">{state.label}</span>
      </span>
    </div>
  );
  const seats = <p className="mesas-table-card__seats">{table.seats} puestos</p>;

  if (occupied && order) {
    const guestsText = order.guestsCount === 1 ? "1 comensal" : `${order.guestsCount} comensales`;
    return (
      <article className={className} data-testid="table-card" data-state={table.state}>
        {head}
        {seats}
        <dl className="mesas-table-card__order">
          <div className="mesas-table-card__fact">
            <dt>Monto en curso</dt>
            <dd className="mesas-bold" data-testid="table-amount">
              {formatClp(order.amountClp)}
            </dd>
          </div>
          <div className="mesas-table-card__fact">
            <dt>Comensales</dt>
            <dd data-testid="table-guests">{guestsText}</dd>
          </div>
          <div className="mesas-table-card__fact">
            <dt>Abrió</dt>
            <dd data-testid="table-opener">
              {order.openedByName} a las {formatOpenedAt(order.openedAt)}
            </dd>
          </div>
        </dl>
        <a
          className="mesas-button mesas-button--primary mesas-table-card__link"
          href={accountRoute(order.id)}
          data-testid="table-link"
          aria-label={occupiedAriaLabel(table)}
        >
          Ver la cuenta
        </a>
      </article>
    );
  }

  return (
    <article className={className} data-testid="table-card" data-state="libre">
      {head}
      {seats}
      {panelOpen ? (
        <form className="mesas-table-card__form" onSubmit={onSubmitOpen}>
          <p className="mesas-table-card__form-title">Abrir cuenta en {table.label}</p>
          <div className="mesas-table-card__form-field">
            <span className="mesas-field__label" id={`table-guests-label-${table.id}`}>
              Comensales
            </span>
            <span
              className="mesas-qty"
              role="group"
              aria-labelledby={`table-guests-label-${table.id}`}
            >
              <button
                className="mesas-button mesas-button--secondary mesas-qty__button"
                type="button"
                onClick={() => onGuestsChange(guests - 1)}
                disabled={busy || guests <= 1}
                aria-label={`Quitar un comensal en ${table.label}`}
                data-testid="table-open-guests-remove"
              >
                −
              </button>
              <span
                className="mesas-qty__value"
                aria-live="polite"
                data-testid="table-open-guests-value"
              >
                {guests}
              </span>
              <button
                className="mesas-button mesas-button--secondary mesas-qty__button"
                type="button"
                onClick={() => onGuestsChange(guests + 1)}
                disabled={busy || guests >= MAX_GUESTS}
                aria-label={`Agregar un comensal en ${table.label}`}
                data-testid="table-open-guests-add"
              >
                +
              </button>
            </span>
          </div>
          <div className="mesas-table-card__form-actions">
            <button
              className="mesas-button mesas-button--primary"
              type="submit"
              disabled={busy}
              data-testid="table-open-confirm"
            >
              {busy ? "Abriendo…" : "Abrir cuenta"}
            </button>
            <button
              className="mesas-button mesas-button--secondary"
              type="button"
              onClick={onCancelOpen}
              disabled={busy}
              data-testid="table-open-cancel"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button
          className="mesas-button mesas-button--secondary mesas-table-card__open"
          type="button"
          onClick={onOpenPanel}
          disabled={busy}
          data-testid="table-open-button"
          aria-label={`Abrir cuenta en ${table.label}`}
        >
          Abrir cuenta
        </button>
      )}
    </article>
  );
}
