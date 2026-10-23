import { useState } from "react";
import type { Props } from "./index.server";
import { getSessionContext, selectVenue } from "../../src/features/venues/api";
import { logout } from "../../src/features/auth/api";
import { Alert } from "../../src/features/auth/components/Alert";
import { SessionBar } from "../../src/features/auth/components/SessionBar";
import { emptyContext } from "../../src/features/auth/components/emptyContext";
import { listMenuCategories, listMenuProducts } from "../../src/features/menu/api";
import {
  describeError,
  isSessionExpired,
  isVenueContextChanged,
} from "../../src/features/auth/components/errors";
import { useOnlineStatus } from "../../src/features/auth/components/useOnlineStatus";
import { useFormReady } from "../../src/features/auth/components/FormAvailability";
import { VenueSwitcher } from "../../src/features/venues/components/VenueSwitcher";
import { formatClp } from "../../src/features/menu/format";
import type { MenuCategory, MenuProduct } from "../../shared/validation/menu";
import type { SessionContext } from "../../shared/auth/contracts";
import "../../src/features/auth/styles/base.css";
import "../../src/features/venues/styles/venues.css";
import "../../src/features/menu/styles/menu.css";

export default function MenuPage({ context, categories, products }: Props) {
  const [state, setState] = useState<SessionContext>(context);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>(categories);
  const [menuProducts, setMenuProducts] = useState<MenuProduct[]>(products);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  /** Cantidades solo en estado local: T05 las consumirá para armar la cuenta. */
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pendingVenue, setPendingVenue] = useState<string | null>(null);
  const [pendingLogout, setPendingLogout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<null | "/login" | "/venues">(null);
  const online = useOnlineStatus();
  const ready = useFormReady();

  const busy =
    !ready || pendingVenue !== null || pendingLogout || loading || searching || leaving !== null;

  /** Limpia los resultados del local anterior antes de cambiar de contexto. */
  function clearCatalog() {
    setMenuCategories([]);
    setMenuProducts([]);
    setQuantities({});
    setSearch("");
    setCategoryId(null);
    setNotice(null);
    setState({ ...emptyContext });
  }

  async function goToLogin() {
    clearCatalog();
    setLeaving("/login");
    window.location.assign("/login");
  }

  async function goToVenues() {
    clearCatalog();
    setLeaving("/venues");
    window.location.assign("/venues");
  }

  /** Ante 409 se vuelve a obtener la sesión y se pide reconfirmar el local; sin reintentos. */
  async function handleContextLoss(failure: unknown): Promise<boolean> {
    if (isVenueContextChanged(failure)) {
      clearCatalog();
      setLoading(true);
      setError(describeError(failure, "El local cambió."));
      try {
        await confirmCatalog(await getSessionContext());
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
    setError(describeError(failure, "No se pudo consultar el menú."));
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
        await confirmCatalog(await getSessionContext());
      } catch {
        await goToVenues();
      }
      setPendingLogout(false);
    }
  }

  async function confirmCatalog(next: SessionContext) {
    if (!next.user) {
      await goToLogin();
      return;
    }
    if (!next.activeVenue) {
      await goToVenues();
      return;
    }
    const venueId = next.activeVenue.id;
    const [nextCategories, nextProducts] = await Promise.all([
      listMenuCategories(venueId),
      listMenuProducts({}, venueId),
    ]);
    setState(next);
    setMenuCategories(nextCategories.categories);
    setMenuProducts(nextProducts.products);
  }

  async function handleVenueChange(venueId: string) {
    if (busy) return;
    setError(null);
    setPendingVenue(venueId);
    clearCatalog();
    setLoading(true);
    try {
      const next = await selectVenue(venueId);
      await confirmCatalog(next);
      setNotice(`Consultando el menú de ${next.activeVenue?.name ?? "este local"}.`);
    } catch (failure) {
      if (await handleContextLoss(failure)) return;
      setError(describeError(failure, "No se pudo cambiar de local."));
      try {
        await confirmCatalog(await getSessionContext());
      } catch {
        await goToVenues();
      }
    } finally {
      setLoading(false);
      setPendingVenue(null);
    }
  }

  /** La búsqueda consulta la API del local activo, con el término normalizado en el servidor. */
  async function handleSearch(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (busy || !state.activeVenue) return;
    setError(null);
    setSearching(true);
    try {
      const result = await listMenuProducts(
        { q: search.trim() || undefined, category: categoryId ?? undefined },
        state.activeVenue.id,
      );
      setMenuProducts(result.products);
    } catch (failure) {
      if (isVenueContextChanged(failure)) {
        await handleContextLoss(failure);
        return;
      }
      setError(describeError(failure, "No se pudo consultar el menú."));
    } finally {
      setSearching(false);
    }
  }

  /**
   * La lista filtrada decide el mensaje vacío: si el filtro de categoría no deja nada,
   * se informa en vez de dejar la cuadrícula en blanco. La selección del filtro permanece
   * visible en el formulario para que se vea qué la causó.
   */
  const visibleProducts =
    categoryId === null ? menuProducts : menuProducts.filter((p) => p.categoryId === categoryId);

  function adjustQuantity(productId: string, delta: number) {
    setQuantities((current) => {
      const next = Math.max(0, (current[productId] ?? 0) + delta);
      const update = { ...current };
      if (next === 0) delete update[productId];
      else update[productId] = next;
      return update;
    });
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

  return (
    <div className="mesas-page">
      <SessionBar user={state.user} onLogout={handleLogout} pending={pendingLogout} />
      <main className="mesas-page__content">
        <div>
          <h1>Carta del local</h1>
          <p className="mesas-page__lead">
            Consulta {state.activeVenue?.name ?? "este local"}: elige cantidades para preparar la
            cuenta de una mesa.
          </p>
        </div>

        {online ? null : (
          <Alert tone="info" title="Sin conexión">
            La búsqueda y los totales se retomarán cuando vuelva la conexión.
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
          description="Al cambiar de local se recarga la carta activa."
        />

        <form
          className="mesas-form"
          onSubmit={handleSearch}
          noValidate
          data-testid="menu-consult-search"
        >
          <div className="mesas-toolbar">
            <label className="mesas-field">
              <span className="mesas-field__label">Buscar producto</span>
              <input
                className="mesas-input"
                id="menu-consult-query"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="cafe encuentra Café"
                disabled={busy}
                data-testid="menu-consult-query"
                aria-label="Buscar productos por nombre"
              />
            </label>
            <label className="mesas-field">
              <span className="mesas-field__label">Categoría</span>
              <select
                className="mesas-select"
                id="menu-consult-category"
                value={categoryId ?? ""}
                onChange={(event) => setCategoryId(event.target.value || null)}
                disabled={busy}
                data-testid="menu-consult-category"
                aria-label="Filtrar por categoría"
              >
                <option value="">Todas</option>
                {menuCategories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="mesas-button mesas-button--primary" type="submit" disabled={busy}>
              {searching ? "Buscando…" : "Buscar"}
            </button>
          </div>
        </form>

        {loading ? (
          <p className="mesas-empty" role="status">
            Cargando el menú…
          </p>
        ) : visibleProducts.length === 0 ? (
          <p className="mesas-empty" role="status" data-testid="menu-empty">
            {categoryId === null
              ? "No hay productos activos que coincidan."
              : `No hay productos activos en “${
                  menuCategories.find((item) => item.id === categoryId)?.name ??
                  "la categoría elegida"
                }” que coincidan. Cambia el filtro o elige “Todas”.`}
          </p>
        ) : (
          <div className="mesas-menu-grid" data-testid="menu-catalog">
            {visibleProducts.map((product) => (
              <article className="mesas-menu-item" key={product.id} data-testid="menu-item">
                <span className="mesas-menu-item__name">{product.name}</span>
                <span className="mesas-menu-item__category">{product.categoryName}</span>
                <div className="mesas-menu-item__footer">
                  <span className="mesas-product__price mesas-bold">
                    {formatClp(product.priceClp)}
                  </span>
                  <span className="mesas-qty">
                    <button
                      className="mesas-button mesas-button--secondary"
                      type="button"
                      disabled={busy}
                      aria-label={`Quitar una unidad de ${product.name}`}
                      data-testid="menu-qty-minus"
                      onClick={() => adjustQuantity(product.id, -1)}
                    >
                      −
                    </button>
                    <span
                      className="mesas-qty__value"
                      aria-label={`Cantidad de ${product.name}`}
                      data-testid="menu-qty-value"
                    >
                      {quantities[product.id] ?? 0}
                    </span>
                    <button
                      className="mesas-button mesas-button--primary"
                      type="button"
                      disabled={busy}
                      aria-label={`Agregar una unidad de ${product.name}`}
                      data-testid="menu-qty-plus"
                      onClick={() => adjustQuantity(product.id, 1)}
                    >
                      +
                    </button>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
