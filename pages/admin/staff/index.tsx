import { useState } from "react";
import type { Props } from "./index.server";
import { listStaff, createStaff, updateStaff } from "../../../src/features/staff/api";
import { getSessionContext, selectVenue } from "../../../src/features/venues/api";
import { logout } from "../../../src/features/auth/api";
import { Alert } from "../../../src/features/auth/components/Alert";
import { SessionBar } from "../../../src/features/auth/components/SessionBar";
import { emptyContext } from "../../../src/features/auth/components/emptyContext";
import {
  describeError,
  isPermissionDenied,
  isSessionExpired,
  isVenueContextChanged,
} from "../../../src/features/auth/components/errors";
import { roleLabel } from "../../../src/features/auth/components/roles";
import { useOnlineStatus } from "../../../src/features/auth/components/useOnlineStatus";
import { StaffForm } from "../../../src/features/staff/components/StaffForm";
import { StaffList } from "../../../src/features/staff/components/StaffList";
import { VenueSwitcher } from "../../../src/features/venues/components/VenueSwitcher";
import type {
  CreateStaffInput,
  PublicStaff,
  Role,
  SessionContext,
} from "../../../shared/auth/contracts";
import "../../../src/features/auth/styles/base.css";
import "../../../src/features/venues/styles/venues.css";
import "../../../src/features/staff/styles/staff.css";

export default function StaffPage({ context, staff }: Props) {
  const [state, setState] = useState<SessionContext>(context);
  const [people, setPeople] = useState<PublicStaff[]>(staff);
  const [loading, setLoading] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [pendingCreate, setPendingCreate] = useState(false);
  const [pendingVenue, setPendingVenue] = useState<string | null>(null);
  const [pendingLogout, setPendingLogout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [leaving, setLeaving] = useState<null | "/login" | "/venues">(null);
  const online = useOnlineStatus();

  // Una sola operación a la vez: evita mezclar contextos de locales distintos.
  const busy =
    pendingVenue !== null ||
    pendingUserId !== null ||
    pendingCreate ||
    pendingLogout ||
    loading ||
    leaving !== null;

  function replacePerson(updated: PublicStaff) {
    setPeople((current) =>
      current.map((person) => (person.userId === updated.userId ? updated : person)),
    );
  }

  /** Limpia la pantalla de administración antes de salir. */
  function clearAdminView() {
    setPeople([]);
    setState({ ...emptyContext });
  }

  async function goToLogin() {
    clearAdminView();
    setLeaving("/login");
    window.location.assign("/login");
  }

  async function goToVenues() {
    clearAdminView();
    setLeaving("/venues");
    window.location.assign("/venues");
  }

  /** 401 vuelve al acceso; 403 revalida en /venues sin dejar datos viejos en pantalla. */
  async function handleAccessLoss(failure: unknown): Promise<boolean> {
    if (isVenueContextChanged(failure)) {
      // No reintenta ninguna escritura. Descarta datos y borradores del local anterior.
      setPeople([]);
      setNotice(null);
      setFormKey((key) => key + 1);
      setLoading(true);
      setError(describeError(failure, "El local cambió."));
      try {
        await confirmAdminView(await getSessionContext());
      } catch (recoveryFailure) {
        if (isSessionExpired(recoveryFailure)) await goToLogin();
        else await goToVenues();
      } finally {
        setLoading(false);
      }
      return true;
    }
    if (isSessionExpired(failure)) {
      await goToLogin();
      return true;
    }
    if (isPermissionDenied(failure)) {
      await goToVenues();
      return true;
    }
    return false;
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
      try {
        await confirmAdminView(await getSessionContext());
      } catch {
        await goToVenues();
      }
      setPendingLogout(false);
    }
  }

  /** Contexto y lista se habilitan juntos, solo después de confirmarlos. */
  async function confirmAdminView(next: SessionContext) {
    if (!next.user) {
      await goToLogin();
      return;
    }
    if (!next.activeVenue || !next.permissions.includes("staff:manage")) {
      await goToVenues();
      return;
    }
    const nextPeople = await listStaff(next.activeVenue.id);
    setState(next);
    setPeople(nextPeople);
  }

  async function handleVenueChange(venueId: string) {
    if (busy) return;
    setError(null);
    setNotice(null);
    setPendingVenue(venueId);
    // La lista y el formulario anteriores son de otro local: se limpian de inmediato.
    setPeople([]);
    setLoading(true);
    setFormKey((key) => key + 1);
    try {
      const next = await selectVenue(venueId);
      await confirmAdminView(next);
      setNotice(`Administras ahora el personal de ${next.activeVenue?.name ?? "este local"}.`);
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo cambiar de local."));
      try {
        await confirmAdminView(await getSessionContext());
      } catch {
        await goToVenues();
      }
    } finally {
      setLoading(false);
      setPendingVenue(null);
    }
  }

  /** Tras tocar mi propia pertenencia, revalida el contexto y sale si perdí permisos. */
  async function revalidateSelf(updated: PublicStaff) {
    if (!state.user || updated.userId !== state.user.id) return;
    try {
      const next = await getSessionContext();
      await confirmAdminView(next);
    } catch {
      await goToVenues();
    }
  }

  async function handleRoleChange(userId: string, role: Role) {
    if (busy || !state.activeVenue) return;
    setError(null);
    setNotice(null);
    setPendingUserId(userId);
    try {
      const updated = await updateStaff(userId, { role }, state.activeVenue.id);
      replacePerson(updated);
      setNotice(`El rol de ${updated.name} ahora es ${roleLabel(updated.role)}.`);
      await revalidateSelf(updated);
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo cambiar el rol."));
    } finally {
      setPendingUserId(null);
    }
  }

  async function handleToggleActive(person: PublicStaff) {
    if (busy || !state.activeVenue) return;
    setError(null);
    setNotice(null);
    setPendingUserId(person.userId);
    try {
      const updated = await updateStaff(
        person.userId,
        { active: !person.active },
        state.activeVenue.id,
      );
      replacePerson(updated);
      setNotice(
        updated.active
          ? `${updated.name} quedó activo en este local.`
          : `${updated.name} quedó desactivado en este local.`,
      );
      await revalidateSelf(updated);
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo cambiar el estado del personal."));
    } finally {
      setPendingUserId(null);
    }
  }

  async function handleCreate(input: CreateStaffInput): Promise<boolean> {
    if (busy || !state.activeVenue) return false;
    setError(null);
    setNotice(null);
    setPendingCreate(true);
    try {
      const created = await createStaff(input, state.activeVenue.id);
      setPeople(await listStaff(state.activeVenue.id));
      setNotice(`${created.name} quedó con el rol ${roleLabel(created.role)} en este local.`);
      return true;
    } catch (failure) {
      if (await handleAccessLoss(failure)) return false;
      setError(describeError(failure, "No se pudo agregar el personal."));
      return false;
    } finally {
      setPendingCreate(false);
    }
  }

  if (leaving) {
    return (
      <main className="mesas-page__content">
        <p className="mesas-empty" role="status">
          {leaving === "/login"
            ? "Tu sesión ya no es válida. Volviendo al acceso…"
            : "Ya no administras este local. Volviendo a tus locales…"}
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

  return (
    <div className="mesas-page">
      <SessionBar user={state.user} onLogout={handleLogout} pending={busy} />
      <main className="mesas-page__content">
        <div>
          <h1>Personal del local</h1>
          <p className="mesas-page__lead">
            Administra quién entra a {state.activeVenue?.name ?? "este local"} y con qué rol. Cada
            persona conserva su cuenta y sus locales.
          </p>
        </div>

        {online ? null : (
          <Alert tone="info" title="Sin conexión">
            Los cambios no se guardarán hasta recuperar la conexión.
          </Alert>
        )}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <VenueSwitcher
          venues={state.venues}
          activeVenueId={state.activeVenue?.id ?? null}
          onSelect={handleVenueChange}
          pendingVenueId={pendingVenue}
          disabled={busy}
          heading="Local"
          description="Al cambiar de local se recalculan tu rol y tus permisos, y se recarga el personal."
        />

        <section className="mesas-section">
          <h2 className="mesas-section__title">Personal registrado</h2>
          <p className="mesas-section__hint">
            Desactivar deja de permitir el acceso al local sin borrar el historial.
          </p>
          {loading ? (
            <p className="mesas-empty" role="status">
              Cargando personal…
            </p>
          ) : (
            <StaffList
              people={people}
              currentUserId={state.user.id}
              pendingUserId={pendingUserId}
              busy={busy}
              onRoleChange={handleRoleChange}
              onToggleActive={handleToggleActive}
            />
          )}
        </section>

        <section className="mesas-section">
          <h2 className="mesas-section__title">Agregar personal</h2>
          <p className="mesas-section__hint">
            Elige entre crear una cuenta nueva o vincular una cuenta que ya existe.
          </p>
          <StaffForm
            key={formKey}
            pending={pendingCreate}
            disabled={busy}
            onCreate={handleCreate}
          />
        </section>
      </main>
    </div>
  );
}
