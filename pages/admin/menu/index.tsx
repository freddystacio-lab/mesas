import { useState } from "react";
import type { Props } from "./index.server";
import {
  createMenuCategory,
  createMenuProduct,
  deleteMenuCategory,
  deleteMenuProduct,
  listMenuCategories,
  listMenuProducts,
  updateMenuCategory,
  updateMenuProduct,
} from "../../../src/features/menu/api";
import { getSessionContext, selectVenue } from "../../../src/features/venues/api";
import { logout } from "../../../src/features/auth/api";
import { ApiError } from "../../../src/features/auth/api";
import { Alert } from "../../../src/features/auth/components/Alert";
import { SessionBar } from "../../../src/features/auth/components/SessionBar";
import { emptyContext } from "../../../src/features/auth/components/emptyContext";
import {
  describeError,
  isPermissionDenied,
  isSessionExpired,
  isVenueContextChanged,
} from "../../../src/features/auth/components/errors";
import { useOnlineStatus } from "../../../src/features/auth/components/useOnlineStatus";
import { useFormReady } from "../../../src/features/auth/components/FormAvailability";
import { VenueSwitcher } from "../../../src/features/venues/components/VenueSwitcher";
import { formatClp } from "../../../src/features/menu/format";
import { CategoryList } from "../../../src/features/menu/components/CategoryList";
import { ProductList } from "../../../src/features/menu/components/ProductList";
import {
  CategoryCreateForm,
  ProductCreateForm,
} from "../../../src/features/menu/components/CreateForms";
import { normalizeMenuSearch } from "../../../shared/validation/menu";
import type {
  CreateMenuCategoryInput,
  CreateMenuProductInput,
  MenuCategory,
  MenuProduct,
  UpdateMenuCategoryInput,
  UpdateMenuProductInput,
} from "../../../shared/validation/menu";
import type { SessionContext } from "../../../shared/auth/contracts";
import "../../../src/features/auth/styles/base.css";
import "../../../src/features/venues/styles/venues.css";
import "../../../src/features/menu/styles/menu.css";

export default function AdminMenuPage({ context, categories, products }: Props) {
  const [state, setState] = useState<SessionContext>(context);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>(categories);
  const [menuProducts, setMenuProducts] = useState<MenuProduct[]>(products);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [pendingCategoryId, setPendingCategoryId] = useState<string | null>(null);
  const [pendingProductId, setPendingProductId] = useState<string | null>(null);
  const [pendingCreateCategory, setPendingCreateCategory] = useState(false);
  const [pendingCreateProduct, setPendingCreateProduct] = useState(false);
  const [pendingVenue, setPendingVenue] = useState<string | null>(null);
  const [pendingLogout, setPendingLogout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [leaving, setLeaving] = useState<null | "/login" | "/venues">(null);
  const online = useOnlineStatus();
  const ready = useFormReady();

  // Una sola operación a la vez: evita mezclar contextos de locales distintos.
  const busy =
    !ready ||
    pendingVenue !== null ||
    pendingCategoryId !== null ||
    pendingProductId !== null ||
    pendingCreateCategory ||
    pendingCreateProduct ||
    pendingLogout ||
    loading ||
    leaving !== null;

  /** Carga las listas del local activo usando la API de menú. */
  async function reloadMenu(venueId: string) {
    const [nextCategories, nextProducts] = await Promise.all([
      listMenuCategories(venueId),
      listMenuProducts({ includeInactive: true }, venueId),
    ]);
    setMenuCategories(nextCategories.categories);
    setMenuProducts(nextProducts.products);
  }

  /** Limpia la pantalla de administración antes de salir o cambiar de contexto. */
  function clearMenuView() {
    setMenuCategories([]);
    setMenuProducts([]);
    setSearch("");
    setShowInactive(true);
    setNotice(null);
    setState({ ...emptyContext });
  }

  async function goToLogin() {
    clearMenuView();
    setLeaving("/login");
    window.location.assign("/login");
  }

  async function goToVenues() {
    clearMenuView();
    setLeaving("/venues");
    window.location.assign("/venues");
  }

  /** 401 vuelve al acceso; 403 revalida en /venues; 409 no reintenta ninguna escritura. */
  async function handleAccessLoss(failure: unknown): Promise<boolean> {
    if (isVenueContextChanged(failure)) {
      clearMenuView();
      setFormKey((key) => key + 1);
      setLoading(true);
      setError(describeError(failure, "El local cambió."));
      try {
        await confirmAdminMenu(await getSessionContext());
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
        await confirmAdminMenu(await getSessionContext());
      } catch {
        await goToVenues();
      }
      setPendingLogout(false);
    }
  }

  /** Contexto y listas se habilitan juntos, solo después de confirmarlos. */
  async function confirmAdminMenu(next: SessionContext) {
    if (!next.user) {
      await goToLogin();
      return;
    }
    if (!next.activeVenue || !next.permissions.includes("menu:manage")) {
      await goToVenues();
      return;
    }
    await reloadMenu(next.activeVenue.id);
    setState(next);
  }

  async function handleVenueChange(venueId: string) {
    if (busy) return;
    setError(null);
    setNotice(null);
    setPendingVenue(venueId);
    // Las listas anteriores son de otro local: se limpian de inmediato.
    clearMenuView();
    setLoading(true);
    setFormKey((key) => key + 1);
    try {
      const next = await selectVenue(venueId);
      await confirmAdminMenu(next);
      setNotice(`Administras ahora el menú de ${next.activeVenue?.name ?? "este local"}.`);
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo cambiar de local."));
      try {
        await confirmAdminMenu(await getSessionContext());
      } catch {
        await goToVenues();
      }
    } finally {
      setLoading(false);
      setPendingVenue(null);
    }
  }

  async function handleCreateCategory(input: CreateMenuCategoryInput): Promise<boolean> {
    if (busy || !state.activeVenue) return false;
    setError(null);
    setNotice(null);
    setPendingCreateCategory(true);
    try {
      const created = await createMenuCategory(input, state.activeVenue.id);
      setMenuCategories(await refreshCategories());
      setNotice(`Categoría "${created.category.name}" creada en este local.`);
      return true;
    } catch (failure) {
      if (await handleAccessLoss(failure)) return false;
      setError(describeError(failure, "No se pudo crear la categoría."));
      return false;
    } finally {
      setPendingCreateCategory(false);
    }
  }

  async function handleSaveCategory(categoryId: string, input: UpdateMenuCategoryInput) {
    if (busy || !state.activeVenue) return;
    setError(null);
    setNotice(null);
    setPendingCategoryId(categoryId);
    try {
      const updated = await updateMenuCategory(categoryId, input, state.activeVenue.id);
      setMenuCategories(await refreshCategories());
      setMenuProducts(await reloadProducts());
      setNotice(`Categoría "${updated.category.name}" actualizada.`);
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo actualizar la categoría."));
    } finally {
      setPendingCategoryId(null);
    }
  }

  /**
   * El borrado bloqueado por productos es una regla del catálogo, no un dato mal
   * ingresado: se muestra el mensaje específico del servidor (409) en vez del genérico.
   */
  function describeCategoryDeleteError(failure: unknown): string {
    if (
      failure instanceof ApiError &&
      failure.status === 409 &&
      /productos/i.test(failure.message)
    ) {
      return failure.message;
    }
    return describeError(failure, "No se pudo eliminar la categoría.");
  }

  /**
   * El borrado es destructivo y sin cascada: se pide confirmación explícita con el nombre
   * del elemento antes de enviar la petición.
   */
  async function handleDeleteCategory(categoryId: string) {
    if (busy || !state.activeVenue) return;
    const category = menuCategories.find((item) => item.id === categoryId);
    const label = category?.name ?? "esta categoría";
    if (!window.confirm(`¿Eliminar la categoría "${label}"? Esta acción no se puede deshacer.`))
      return;
    setError(null);
    setNotice(null);
    setPendingCategoryId(categoryId);
    try {
      await deleteMenuCategory(categoryId, state.activeVenue.id);
      setMenuCategories(await refreshCategories());
      setNotice("Categoría eliminada.");
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeCategoryDeleteError(failure));
    } finally {
      setPendingCategoryId(null);
    }
  }

  async function handleCreateProduct(input: CreateMenuProductInput): Promise<boolean> {
    if (busy || !state.activeVenue) return false;
    setError(null);
    setNotice(null);
    setPendingCreateProduct(true);
    try {
      const created = await createMenuProduct(input, state.activeVenue.id);
      setMenuProducts(await reloadProducts());
      setNotice(
        `Producto "${created.product.name}" creado con precio ${formatClp(created.product.priceClp)}.`,
      );
      return true;
    } catch (failure) {
      if (await handleAccessLoss(failure)) return false;
      setError(describeError(failure, "No se pudo crear el producto."));
      return false;
    } finally {
      setPendingCreateProduct(false);
    }
  }

  /** Devuelve `true` si el servidor confirmó el guardado: la fila cierra su formulario
   * de edición recién entonces. Un fallo posterior del refresco no convierte el PATCH
   * exitoso en un guardado fallido: se avisa que hay que recargar el listado. */
  async function handleSaveProduct(
    productId: string,
    input: UpdateMenuProductInput,
  ): Promise<boolean> {
    if (busy || !state.activeVenue) return false;
    setError(null);
    setNotice(null);
    setPendingProductId(productId);
    try {
      const updated = await updateMenuProduct(productId, input, state.activeVenue.id);
      // El PATCH ya confirmó el cambio; el refresco es una lectura posterior separada.
      setNotice(`Producto "${updated.product.name}" actualizado.`);
      try {
        setMenuProducts(await reloadProducts());
        setMenuCategories(await refreshCategories());
      } catch (refreshFailure) {
        if (!(await handleAccessLoss(refreshFailure))) {
          setNotice(
            `Producto "${updated.product.name}" actualizado. No se pudo refrescar el listado; recarga la página para ver el estado actual.`,
          );
        }
      }
      return true;
    } catch (failure) {
      if (await handleAccessLoss(failure)) return false;
      setError(describeError(failure, "No se pudo actualizar el producto."));
      return false;
    } finally {
      setPendingProductId(null);
    }
  }

  async function handleToggleProduct(product: MenuProduct) {
    if (busy || !state.activeVenue) return;
    setError(null);
    setNotice(null);
    setPendingProductId(product.id);
    try {
      const updated = await updateMenuProduct(
        product.id,
        { active: !product.active },
        state.activeVenue.id,
      );
      setMenuProducts(await reloadProducts());
      setNotice(
        updated.product.active
          ? `${updated.product.name} quedó activo en el menú.`
          : `${updated.product.name} quedó inactivo y ya no se muestra en /menu.`,
      );
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo cambiar el estado del producto."));
    } finally {
      setPendingProductId(null);
    }
  }

  async function handleDeleteProduct(productId: string) {
    if (busy || !state.activeVenue) return;
    const product = menuProducts.find((item) => item.id === productId);
    const label = product?.name ?? "este producto";
    if (!window.confirm(`¿Eliminar el producto "${label}"? Esta acción no se puede deshacer.`))
      return;
    setError(null);
    setNotice(null);
    setPendingProductId(productId);
    try {
      await deleteMenuProduct(productId, state.activeVenue.id);
      setMenuProducts(await reloadProducts());
      setNotice("Producto eliminado del menú.");
    } catch (failure) {
      if (await handleAccessLoss(failure)) return;
      setError(describeError(failure, "No se pudo eliminar el producto."));
    } finally {
      setPendingProductId(null);
    }
  }

  async function refreshCategories(): Promise<MenuCategory[]> {
    if (!state.activeVenue) return [];
    return (await listMenuCategories(state.activeVenue.id)).categories;
  }

  async function reloadProducts(): Promise<MenuProduct[]> {
    if (!state.activeVenue) return [];
    return (await listMenuProducts({ includeInactive: true }, state.activeVenue.id)).products;
  }

  /** La búsqueda ignora mayúsculas y acentos; filtra nombre y categoría. */
  const term = normalizeMenuSearch(search);
  const visibleProducts = term
    ? menuProducts.filter(
        (product) =>
          normalizeMenuSearch(product.name).includes(term) ||
          normalizeMenuSearch(product.categoryName).includes(term),
      )
    : menuProducts;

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
      <SessionBar user={state.user} onLogout={handleLogout} pending={pendingLogout} />
      <main className="mesas-page__content">
        <div>
          <h1>Menú del local</h1>
          <p className="mesas-page__lead">
            Organiza {state.activeVenue?.name ?? "este local"}: categorías, productos, precios en
            pesos chilenos y activación de la carta.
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
          description="Al cambiar de local se recalcula el catálogo que administras."
        />

        <section className="mesas-section">
          <h2 className="mesas-section__title">Categorías</h2>
          <p className="mesas-section__hint">
            Ordena la carta con el campo de orden. Solo puedes eliminar categorías sin productos.
          </p>
          {loading ? (
            <p className="mesas-empty" role="status">
              Cargando categorías…
            </p>
          ) : (
            <CategoryList
              categories={menuCategories}
              busy={busy}
              pendingCategoryId={pendingCategoryId}
              onSave={handleSaveCategory}
              onDelete={handleDeleteCategory}
            />
          )}
          <CategoryCreateForm
            key={`category-form-${formKey}`}
            busy={busy}
            pending={pendingCreateCategory}
            onCreate={handleCreateCategory}
          />
        </section>

        <section className="mesas-section">
          <h2 className="mesas-section__title">Productos</h2>
          <p className="mesas-section__hint">
            Busca por nombre ignorando mayúsculas y acentos, y muestra los inactivos cuando los
            necesites.
          </p>
          <div className="mesas-toolbar menu-admin-toolbar">
            <label className="mesas-field">
              <span className="mesas-field__label">Buscar en el menú</span>
              <input
                className="mesas-input"
                id="menu-admin-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="cafe encuentra Café"
                disabled={busy}
                data-testid="menu-search"
                aria-label="Buscar productos por nombre"
              />
            </label>
            <label className="mesas-field mesas-field--check">
              <input
                type="checkbox"
                id="menu-show-inactive"
                checked={showInactive}
                onChange={(event) => setShowInactive(event.target.checked)}
                disabled={busy}
                data-testid="menu-show-inactive"
              />
              <span>Ver inactivos</span>
            </label>
          </div>
          {loading ? (
            <p className="mesas-empty" role="status">
              Cargando productos…
            </p>
          ) : (
            <ProductList
              products={visibleProducts}
              categories={menuCategories}
              showInactive={showInactive}
              busy={busy}
              pendingProductId={pendingProductId}
              onSave={handleSaveProduct}
              onToggle={handleToggleProduct}
              onDelete={handleDeleteProduct}
            />
          )}
          <ProductCreateForm
            key={`product-form-${formKey}`}
            categories={menuCategories}
            busy={busy}
            pending={pendingCreateProduct}
            onCreate={handleCreateProduct}
          />
        </section>
      </main>
    </div>
  );
}
