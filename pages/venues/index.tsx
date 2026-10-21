import { useEffect, useState } from "react";
import { Link } from "@void/react";
import type { Props } from "./index.server";
import { getSessionContext, selectVenue } from "../../src/features/venues/api";
import { logout } from "../../src/features/auth/api";
import { Alert } from "../../src/features/auth/components/Alert";
import { SessionBar } from "../../src/features/auth/components/SessionBar";
import { emptyContext } from "../../src/features/auth/components/emptyContext";
import { describeError, isSessionExpired } from "../../src/features/auth/components/errors";
import { roleDescription, roleLabel } from "../../src/features/auth/components/roles";
import { useOnlineStatus } from "../../src/features/auth/components/useOnlineStatus";
import { VenueSwitcher } from "../../src/features/venues/components/VenueSwitcher";
import type { SessionContext } from "../../shared/auth/contracts";
import "../../src/features/auth/styles/base.css";
import "../../src/features/venues/styles/venues.css";

export default function VenuesPage({ context }: Props) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [state, setState] = useState<SessionContext>(context);
  const [pendingVenue, setPendingVenue] = useState<string | null>(null);
  const [pendingLogout, setPendingLogout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const online = useOnlineStatus();
  const busy = !ready || pendingVenue !== null || pendingLogout;

  async function refresh() {
    try {
      const next = await getSessionContext();
      if (!next.user) {
        setState({ ...emptyContext });
        window.location.assign("/login");
        return;
      }
      setState(next);
    } catch {
      setState({ ...emptyContext });
    }
  }

  async function handleSelect(venueId: string) {
    if (busy) return;
    setError(null);
    setNotice(null);
    setPendingVenue(venueId);
    try {
      const next = await selectVenue(venueId);
      setState(next);
      setNotice(`Ahora trabajas en ${next.activeVenue?.name ?? "el local elegido"}.`);
    } catch (failure) {
      if (isSessionExpired(failure)) {
        setState({ ...emptyContext });
        window.location.assign("/login");
        return;
      }
      setError(describeError(failure, "No se pudo cambiar de local."));
      await refresh();
    } finally {
      setPendingVenue(null);
    }
  }

  async function handleLogout() {
    if (busy) return;
    setError(null);
    setPendingLogout(true);
    try {
      await logout();
      window.location.assign("/login");
    } catch (failure) {
      setError(describeError(failure, "No se pudo cerrar la sesión. Inténtalo de nuevo."));
      await refresh();
      setPendingLogout(false);
    }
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

  const canManageStaff = state.permissions.includes("staff:manage");

  return (
    <div className="mesas-page" data-venue-ready={ready}>
      <SessionBar user={state.user} onLogout={handleLogout} pending={busy} />
      <main className="mesas-page__content">
        <div>
          <h1>{state.activeVenue ? "Tu local de trabajo" : "Elige tu local de trabajo"}</h1>
          <p className="mesas-page__lead">
            {state.activeVenue
              ? "Puedes cambiar de local en cualquier momento. Al cambiar, tu rol y tus permisos se recalculan."
              : "Selecciona el local donde vas a trabajar hoy."}
          </p>
        </div>

        {online ? null : (
          <Alert tone="info" title="Sin conexión">
            No se puede guardar el cambio de local hasta recuperar la conexión.
          </Alert>
        )}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        {state.activeVenue ? (
          <section className="mesas-section">
            <h2 className="mesas-section__title">Local activo</h2>
            <dl className="mesas-summary">
              <div className="mesas-summary__block">
                <dt>Local</dt>
                <dd>{state.activeVenue.name}</dd>
              </div>
              <div className="mesas-summary__block">
                <dt>Tu rol</dt>
                <dd>{roleLabel(state.activeVenue.role)}</dd>
              </div>
            </dl>
            <p className="mesas-section__hint">{roleDescription(state.activeVenue.role)}</p>
          </section>
        ) : null}

        <VenueSwitcher
          venues={state.venues}
          activeVenueId={state.activeVenue?.id ?? null}
          onSelect={handleSelect}
          pendingVenueId={pendingVenue}
          disabled={busy}
          heading={state.activeVenue ? "Cambiar de local" : "Tus locales"}
          description="Cada local tiene su propio rol y sus propios permisos."
        />

        {canManageStaff ? (
          <div>
            {busy ? (
              <button className="mesas-button mesas-button--primary" type="button" disabled>
                Administrar personal
              </button>
            ) : (
              <Link className="mesas-button mesas-button--primary" href="/admin/staff">
                Administrar personal
              </Link>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
}
