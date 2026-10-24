import { useCallback, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Props } from "./index.server";
import { getSessionContext, selectVenue } from "../../src/features/venues/api";
import { logout } from "../../src/features/auth/api";
import { Alert } from "../../src/features/auth/components/Alert";
import { SessionBar } from "../../src/features/auth/components/SessionBar";
import { emptyContext } from "../../src/features/auth/components/emptyContext";
import {
  describeError,
  isSessionExpired,
  isVenueContextChanged,
} from "../../src/features/auth/components/errors";
import { useOnlineStatus } from "../../src/features/auth/components/useOnlineStatus";
import { useFormReady } from "../../src/features/auth/components/FormAvailability";
import { VenueSwitcher } from "../../src/features/venues/components/VenueSwitcher";
import type { SessionContext } from "../../shared/auth/contracts";
import type { TableOverview } from "../../src/features/tables/types";
import { createOrder, formatOpenedAt, listTables } from "../../src/features/tables/api";
import { usePolling } from "../../src/features/tables/polling";
import { TableCard } from "../../src/features/tables/components/TableCard";
import "../../src/features/auth/styles/base.css";
import "../../src/features/venues/styles/venues.css";
import "../../src/features/tables/styles/tables.css";

const MAX_GUESTS = 40;
const DEFAULT_GUESTS = 2;

export default function TablesMapPage({ context, tables }: Props) {
  const [state, setState] = useState<SessionContext>(context);
  const [tableList, setTableList] = useState<TableOverview[]>(tables);
  const [loading, setLoading] = useState(false);
  const [pendingVenue, setPendingVenue] = useState<string | null>(null);
  const [pendingLogout, setPendingLogout] = useState(false);
  // Panel de apertura: la mesa cuyo formulario está expandido, y sus comensales (default 2).
  const [panelTableId, setPanelTableId] = useState<string | null>(null);
  const [guests, setGuests] = useState(DEFAULT_GUESTS);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<null | "/login" | "/venues">(null);
  const inFlight = useRef(false);
  const online = useOnlineStatus();
  const ready = useFormReady();

  const venueId = state.activeVenue?.id ?? null;
  /** Ocupado global: bloquea escrituras y cambios de contexto, no el panel propio. */
  const busy =
    !ready || pendingVenue !== null || pendingLogout || loading || leaving !== null || opening;

  /** Refresco único del map a: lo usa el sondeo, el reintento manual y el POST exitoso. */
  const refresh = useCallback(async () => {
    if (inFlight.current || leaving !== null || venueId === null) return;
    inFlight.current = true;
    try {
      const result = await listTables(venueId);
      setTableList(result.tables);
      setRefreshedAt(Date.now());
      setError(null);
    } catch (failure) {
      if (isVenueContextChanged(failure) || isSessionExpired(failure)) {
        await goToVenues();
        return;
      }
      setError(describeError(failure, "No se pudo actualizar el estado de las mesas."));
    } finally {
      inFlight.current = false;
    }
  }, [venueId, leaving]);

  /** Sondeo de 3 s: único intervalo, pausado con la pestaña oculta (ver polling.ts). */
  usePolling(refresh, ready && !leaving && venueId !== null);

  /** Ante pérdida de contexto se sale al selector de locales (regla de T02/T03). */
  async function goToVenues() {
    setPanelTableId(null);
    setTableList([]);
    setLeaving("/venues");
    window.location.assign("/venues");
  }
  async function goToLogin() {
    setPanelTableId(null);
    setTableList([]);
    setLeaving("/login");
    window.location.assign("/login");
  }

  async function handleLogout() {
    if (busy) return;
    setError(null);
    setPendingLogout(true);
    try {
      await logout();
      await goToLogin();
    } catch (failure) {
      setError(describeError(failure, "No se pudo cerrar la sesión. Inténtalo de nuevo."));
      setPendingLogout(false);
    }
  }

  /** Carga el mapa con el local elegido; limpia primero el listado anterior. */
  async function confirmTables(next: SessionContext) {
    if (!next.user) {
      await goToLogin();
      return;
    }
    if (!next.activeVenue) {
      await goToVenues();
      return;
    }
    setState(next);
    const result = await listTables(next.activeVenue.id);
    setTableList(result.tables);
    setRefreshedAt(Date.now());
    setError(null);
  }

  async function handleVenueChange(nextVenueId: string) {
    if (busy) return;
    setError(null);
    setPendingVenue(nextVenueId);
    setPanelTableId(null);
    setTableList([]);
    setState({ ...emptyContext });
    setLoading(true);
    try {
      const next = await selectVenue(nextVenueId);
      await confirmTables(next);
      setNotice(`Consultando las mesas de ${next.activeVenue?.name ?? "este local"}.`);
    } catch (failure) {
      if (isVenueContextChanged(failure) || isSessionExpired(failure)) {
        await goToVenues();
        return;
      }
      setError(describeError(failure, "No se pudo cambiar de local."));
      try {
        await confirmTables(await getSessionContext());
      } catch {
        await goToVenues();
      }
    } finally {
      setLoading(false);
      setPendingVenue(null);
    }
  }

  /** Apertura de cuenta: solo mesa y comensales viajan al servidor (default 2). */
  async function submitOpen(event: FormEvent<HTMLFormElement>, tableId: string) {
    event.preventDefault();
    if (busy || venueId === null) return;
    setError(null);
    setNotice(null);
    setOpening(true);
    try {
      await createOrder(
        { tableId, guestsCount: Number.isInteger(guests) ? guests : DEFAULT_GUESTS },
        venueId,
      );
      setPanelTableId(null);
      setGuests(DEFAULT_GUESTS);
      // Refresco inmediato tras abrir, sin esperar el próximo ciclo de 3 s.
      await refresh();
      setNotice("Cuenta abierta. La mesa ya aparece ocupada en el mapa.");
    } catch (failure) {
      if (isVenueContextChanged(failure) || isSessionExpired(failure)) {
        await goToVenues();
        return;
      }
      setError(describeError(failure, "No se pudo abrir la cuenta. Inténtalo de nuevo."));
    } finally {
      setOpening(false);
    }
  }

  if (leaving) {
    return (
      <main className="mesas-page__content">
        <p className="mesas-empty" role="status">
          {leaving === "/login"
            ? "Tu sesión ya no es válida. Volviendo al acceso…"
            : "Ya no consultas este local. Volviendo a tus locales…"}
        </p>
      </main>
    );
  }
  if (!state.user) {
    return (
      <main className="mesas-page__content">
        <Alert tone="error" title="Sesión expirada">
          Tu sesión ya no es válida. Vuelve a iniciar sesión para continuar.
        </Alert>
      </main>
    );
  }

  // Agrupación por zona, en el orden del servidor (zona, etiqueta, identificador).
  const zones: Array<{ zone: string; tables: TableOverview[] }> = [];
  for (const table of tableList) {
    const last = zones[zones.length - 1];
    if (last && last.zone === table.zone) last.tables.push(table);
    else zones.push({ zone: table.zone, tables: [table] });
  }
  const counts: Record<TableOverview["state"], number> = {
    libre: 0,
    ocupada: 0,
    pidiendo_cuenta: 0,
  };
  for (const table of tableList) counts[table.state] += 1;

  return (
    <div className="mesas-page">
      <SessionBar user={state.user} onLogout={handleLogout} pending={pendingLogout} />
      <main className="mesas-page__content">
        <div>
          <h1>Mapa de mesas</h1>
          <p className="mesas-page__lead">
            Estado en vivo de {state.activeVenue?.name ?? "este local"}: abre cuenta en una mesa
            libre o entra a la cuenta de una mesa ocupada.
          </p>
        </div>

        {online ? null : (
          <Alert tone="info" title="Sin conexión">
            El mapa reintentará cuando vuelva la conexión y se sincronizará después.
          </Alert>
        )}
        {error ? (
          <div className="mesas-map__error">
            <Alert tone="error">{error}</Alert>
            <button
              className="mesas-button mesas-button--secondary"
              type="button"
              onClick={() => void refresh()}
              disabled={busy}
              data-testid="tables-retry"
            >
              Reintentar ahora
            </button>
          </div>
        ) : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <VenueSwitcher
          venues={state.venues}
          activeVenueId={state.activeVenue?.id ?? null}
          onSelect={handleVenueChange}
          pendingVenueId={pendingVenue}
          disabled={busy}
          heading="Local"
          description="Al cambiar de local se recarga el mapa completo."
        />

        <div className="mesas-map__summary" data-testid="tables-summary">
          <span>{counts.libre} libres</span>
          <span>{counts.ocupada} ocupadas</span>
          <span>{counts.pidiendo_cuenta} pidiendo la cuenta</span>
          <span className="mesas-map__refresh" data-testid="tables-refreshed-at">
            {refreshedAt === null
              ? "Esperando el primer refresco…"
              : `Actualizado a las ${formatOpenedAt(refreshedAt)}`}
          </span>
        </div>

        {loading ? (
          <p className="mesas-empty" role="status" data-testid="tables-loading">
            Cargando el mapa…
          </p>
        ) : tableList.length === 0 ? (
          <p className="mesas-empty" role="status" data-testid="tables-empty">
            No hay mesas configuradas en este local todavía.
          </p>
        ) : (
          <div className="mesas-zones" data-testid="tables-map">
            {zones.map((zone) => (
              <section className="mesas-zone" key={zone.zone}>
                <h2 className="mesas-zone__title">{zone.zone}</h2>
                <ul className="mesas-zone__grid">
                  {zone.tables.map((table) => (
                    <li key={table.id}>
                      <TableCard
                        table={table}
                        busy={busy || (panelTableId !== null && panelTableId !== table.id)}
                        panelOpen={panelTableId === table.id}
                        guests={guests}
                        onOpenPanel={() => {
                          setGuests(DEFAULT_GUESTS);
                          setPanelTableId(table.id);
                        }}
                        onGuestsChange={(value) =>
                          setGuests(Math.min(MAX_GUESTS, Math.max(1, value)))
                        }
                        onSubmitOpen={(event) => void submitOpen(event, table.id)}
                        onCancelOpen={() => setPanelTableId(null)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
