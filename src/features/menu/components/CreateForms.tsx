import { useState, type FormEvent } from "react";
import type {
  CreateMenuCategoryInput,
  CreateMenuProductInput,
  MenuCategory,
} from "../../../../shared/validation/menu";
import { FormAvailability, useFormReady } from "../../auth/components/FormAvailability";

export type CategoryCreateProps = {
  busy: boolean;
  pending: boolean;
  /** Devuelve true solo si el alta fue confirmada por el servidor. */
  onCreate: (input: CreateMenuCategoryInput) => Promise<boolean>;
};

/** Alta de categoría: nombre entre 1 y 80 caracteres y orden entero opcional. */
export function CategoryCreateForm({ busy, pending, onCreate }: CategoryCreateProps) {
  const [name, setName] = useState("");
  const [orderText, setOrderText] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const ready = useFormReady();
  const unavailable = !ready || busy || pending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable) return;
    const nextName = name.trim();
    // La orden vacía no se convierte en 0 en silencio: se exige un entero visible.
    const orderTextTrimmed = orderText.trim();
    const order = Number(orderTextTrimmed);
    if (!nextName) {
      setError("Escribe el nombre de la categoría.");
      return;
    }
    if (nextName.length > 80) {
      setError("El nombre no puede superar los 80 caracteres.");
      return;
    }
    if (orderTextTrimmed === "" || !Number.isInteger(order) || order < 0) {
      setError("El orden debe ser un entero sin decimales. No se guardó la categoría.");
      return;
    }
    setError(null);
    const input: CreateMenuCategoryInput = { name: nextName };
    if (order !== 0) input.sortOrder = order;
    // Los campos se conservan si el alta falla; se limpian solo cuando el servidor confirma.
    const created = await onCreate(input);
    if (created) {
      setName("");
      setOrderText("0");
    }
  }

  return (
    <form
      className="mesas-form"
      onSubmit={handleSubmit}
      noValidate
      data-testid="menu-category-create"
      aria-busy={unavailable}
    >
      <FormAvailability ready={ready} />
      <div className="mesas-toolbar">
        <label className="mesas-field">
          <span className="mesas-field__label">Nombre de la categoría</span>
          <input
            className="mesas-input"
            id="menu-new-category"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={unavailable}
            required
          />
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Orden de la categoría</span>
          <input
            className="mesas-input"
            id="menu-new-category-order"
            inputMode="numeric"
            value={orderText}
            onChange={(event) => setOrderText(event.target.value)}
            disabled={unavailable}
            required
          />
          <span className="mesas-field__hint">
            Entero sin decimales, por ejemplo 0. Los valores menores aparecen antes.
          </span>
        </label>
        <button className="mesas-button mesas-button--primary" type="submit" disabled={unavailable}>
          {pending ? "Guardando…" : "Agregar categoría"}
        </button>
      </div>
      {error ? (
        <p className="mesas-field__error" role="alert" data-testid="menu-category-create-error">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export type ProductCreateProps = {
  categories: MenuCategory[];
  busy: boolean;
  pending: boolean;
  /** Devuelve true solo si el alta fue confirmada por el servidor. */
  onCreate: (input: CreateMenuProductInput) => Promise<boolean>;
};

/** Alta de producto: precio entero en CLP, categoría del local y orden opcional. */
export function ProductCreateForm({ categories, busy, pending, onCreate }: ProductCreateProps) {
  const [name, setName] = useState("");
  const [priceText, setPriceText] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [orderText, setOrderText] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const ready = useFormReady();
  const unavailable = !ready || busy || pending || categories.length === 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable || !categoryId) return;
    // `Number("")` y `Number("   ")` valen 0: el precio vacío se rechaza antes de convertir.
    const priceTextTrimmed = priceText.trim();
    const price = Number(priceTextTrimmed);
    const order = Number(orderText || "0");
    if (!name.trim()) {
      setError("Escribe el nombre del producto.");
      return;
    }
    if (priceTextTrimmed === "") {
      setError("Escribe el precio en CLP. Usa 0 solo si el producto es gratuito.");
      return;
    }
    if (!Number.isInteger(price) || price < 0) {
      setError("El precio debe ser un entero en CLP sin decimales.");
      return;
    }
    if (!Number.isInteger(order) || order < 0) {
      setError("El orden debe ser un entero sin decimales.");
      return;
    }
    setError(null);
    const input: CreateMenuProductInput = {
      name: name.trim(),
      priceClp: price,
      categoryId,
    };
    if (order !== 0) input.sortOrder = order;
    // Los campos se conservan si el alta falla; se limpian solo cuando el servidor confirma.
    const created = await onCreate(input);
    if (created) {
      setName("");
      setPriceText("");
      setOrderText("0");
    }
  }

  return (
    <form
      className="mesas-form"
      onSubmit={handleSubmit}
      noValidate
      data-testid="menu-product-create"
      aria-busy={unavailable}
    >
      <FormAvailability ready={ready} />
      {categories.length === 0 ? (
        <p className="mesas-empty">Primero crea una categoría para este local.</p>
      ) : null}
      <div className="mesas-toolbar">
        <label className="mesas-field">
          <span className="mesas-field__label">Nombre del producto</span>
          <input
            className="mesas-input"
            id="menu-new-product"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={unavailable}
            required
          />
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Precio en CLP (entero)</span>
          <input
            className="mesas-input"
            id="menu-new-product-price"
            inputMode="numeric"
            value={priceText}
            onChange={(event) => setPriceText(event.target.value)}
            disabled={unavailable}
            placeholder="Ejemplo: 6900"
            required
          />
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Categoría</span>
          <select
            className="mesas-select"
            id="menu-new-product-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            disabled={unavailable}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Orden (opcional)</span>
          <input
            className="mesas-input"
            id="menu-new-product-order"
            inputMode="numeric"
            value={orderText}
            onChange={(event) => setOrderText(event.target.value)}
            disabled={unavailable}
          />
        </label>
      </div>
      {error ? (
        <p className="mesas-field__error" role="alert" data-testid="menu-product-error">
          {error}
        </p>
      ) : null}
      <button className="mesas-button mesas-button--primary" type="submit" disabled={unavailable}>
        {pending ? "Guardando…" : "Agregar producto"}
      </button>
    </form>
  );
}
