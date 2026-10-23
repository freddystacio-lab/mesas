import { useState, type FormEvent } from "react";
import type {
  MenuCategory,
  MenuProduct,
  UpdateMenuProductInput,
} from "../../../../shared/validation/menu";
import { formatClp } from "../format";

export type ProductListProps = {
  products: MenuProduct[];
  categories: MenuCategory[];
  showInactive: boolean;
  busy: boolean;
  pendingProductId: string | null;
  /** Igual que el alta: `true` solo si el servidor confirmó el guardado. */
  onSave: (productId: string, input: UpdateMenuProductInput) => Promise<boolean>;
  onToggle: (product: MenuProduct) => void;
  onDelete: (productId: string) => void;
};

/** Productos agrupados por categoría, con edición en línea, activación y eliminación. */
export function ProductList({
  products,
  categories,
  showInactive,
  busy,
  pendingProductId,
  onSave,
  onToggle,
  onDelete,
}: ProductListProps) {
  const visible = showInactive ? products : products.filter((product) => product.active);
  const grouped = new Map<string, MenuProduct[]>();
  for (const product of visible) {
    const list = grouped.get(product.categoryId) ?? [];
    list.push(product);
    grouped.set(product.categoryId, list);
  }
  // Los grupos siguen el orden de las categorías, no el orden de llegada de los productos.
  const groupOrder = [...grouped.keys()].sort((left, right) => {
    const leftCategory = categories.find((category) => category.id === left);
    const rightCategory = categories.find((category) => category.id === right);
    return (
      (leftCategory?.sortOrder ?? Number.MAX_SAFE_INTEGER) -
        (rightCategory?.sortOrder ?? Number.MAX_SAFE_INTEGER) ||
      (leftCategory?.name ?? "").localeCompare(rightCategory?.name ?? "", "es") ||
      left.localeCompare(right)
    );
  });
  if (visible.length === 0) {
    return <p className="mesas-empty">No hay productos que coincidan con la búsqueda.</p>;
  }
  return (
    <div className="mesas-product-groups">
      {groupOrder.map((categoryId) => {
        const items = grouped.get(categoryId) ?? [];
        return (
          <section key={categoryId} className="mesas-product-group">
            <h3 className="mesas-product-group__title">
              {items[0]?.categoryName ??
                categories.find((category) => category.id === categoryId)?.name ??
                "Sin categoría"}
            </h3>
            <ul className="mesas-products">
              {items.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  categories={categories}
                  busy={busy}
                  pending={pendingProductId === product.id}
                  onSave={onSave}
                  onToggle={onToggle}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function ProductRow({
  product,
  categories,
  busy,
  pending,
  onSave,
  onToggle,
  onDelete,
}: {
  product: MenuProduct;
  categories: MenuCategory[];
  busy: boolean;
  pending: boolean;
  onSave: (productId: string, input: UpdateMenuProductInput) => Promise<boolean>;
  onToggle: (product: MenuProduct) => void;
  onDelete: (productId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const unavailable = busy || pending;

  return (
    <li
      className={product.active ? "mesas-product" : "mesas-product mesas-product--off"}
      data-testid="menu-product-row"
    >
      <div className="mesas-product__info">
        <span className="mesas-product__name">{product.name}</span>
        <span className="mesas-product__category">{product.categoryName}</span>
        {!product.active ? <span className="mesas-tag">Inactivo</span> : null}
      </div>
      <div className="mesas-product__actions">
        <span className="mesas-product__price">{formatClp(product.priceClp)}</span>
        <button
          className="mesas-button mesas-button--secondary"
          type="button"
          disabled={unavailable}
          aria-pressed={product.active}
          onClick={() => onToggle(product)}
        >
          {product.active ? "Desactivar" : "Activar"}
        </button>
        <button
          className="mesas-button mesas-button--secondary"
          type="button"
          disabled={unavailable}
          onClick={() => setEditing((value) => !value)}
          aria-expanded={editing}
        >
          {editing ? "Cerrar edición" : "Editar"}
        </button>
        <button
          className="mesas-button mesas-button--danger"
          type="button"
          disabled={unavailable}
          onClick={() => onDelete(product.id)}
          aria-label={`Eliminar ${product.name}`}
        >
          Eliminar
        </button>
      </div>
      {editing ? (
        <ProductEditForm
          key={`${product.id}-${product.categoryId}-${product.sortOrder}`}
          product={product}
          categories={categories}
          disabled={unavailable}
          onSave={async (input) => {
            // El formulario solo se cierra si el servidor confirma el guardado: al fallar
            // el PATCH (red, sesión, error del servidor) los valores escritos se conservan.
            const saved = await onSave(product.id, input);
            if (saved) setEditing(false);
          }}
        />
      ) : null}
    </li>
  );
}

function ProductEditForm({
  product,
  categories,
  disabled,
  onSave,
}: {
  product: MenuProduct;
  categories: MenuCategory[];
  disabled: boolean;
  onSave: (input: UpdateMenuProductInput) => Promise<void>;
}) {
  const [name, setName] = useState(product.name);
  const [priceText, setPriceText] = useState(String(product.priceClp));
  const [categoryId, setCategoryId] = useState(product.categoryId);
  const [orderText, setOrderText] = useState(String(product.sortOrder));
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    // `Number("")` y `Number("   ")` valen 0: borrar el campo no debe guardar un precio 0.
    const priceTextTrimmed = priceText.trim();
    const price = Number(priceTextTrimmed);
    const order = orderText === "" ? undefined : Number(orderText);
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
    if (order !== undefined && (!Number.isInteger(order) || order < 0)) {
      setError("El orden debe ser un entero sin decimales.");
      return;
    }
    const input: UpdateMenuProductInput = {};
    if (name.trim() !== product.name) input.name = name.trim();
    if (price !== product.priceClp) input.priceClp = price;
    if (categoryId !== product.categoryId) input.categoryId = categoryId;
    if (order !== undefined && order !== product.sortOrder) input.sortOrder = order;
    if (!Object.keys(input).length) return;
    setError(null);
    await onSave(input);
  }

  return (
    <form className="mesas-product__form" onSubmit={handleSubmit} noValidate>
      <div className="mesas-toolbar">
        <label className="mesas-field">
          <span className="mesas-field__label">Nombre</span>
          <input
            className="mesas-input"
            id={`product-edit-name-${product.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={disabled}
          />
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Precio (CLP, entero)</span>
          <input
            className="mesas-input"
            id={`product-edit-price-${product.id}`}
            inputMode="numeric"
            value={priceText}
            onChange={(event) => setPriceText(event.target.value)}
            disabled={disabled}
          />
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Categoría</span>
          <select
            className="mesas-select"
            id={`product-edit-category-${product.id}`}
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            disabled={disabled}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="mesas-field">
          <span className="mesas-field__label">Orden</span>
          <input
            className="mesas-input"
            id={`product-edit-order-${product.id}`}
            inputMode="numeric"
            value={orderText}
            onChange={(event) => setOrderText(event.target.value)}
            disabled={disabled}
          />
        </label>
      </div>
      {error ? (
        <p className="mesas-field__error" role="alert" data-testid="menu-edit-error">
          {error}
        </p>
      ) : null}
      <button className="mesas-button mesas-button--primary" type="submit" disabled={disabled}>
        Guardar cambios
      </button>
    </form>
  );
}
