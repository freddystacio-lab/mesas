import { useState, type FormEvent } from "react";
import type { MenuCategory } from "../../../../shared/validation/menu";

export type CategoryListProps = {
  categories: MenuCategory[];
  busy: boolean;
  pendingCategoryId: string | null;
  onSave: (categoryId: string, input: { name?: string; sortOrder?: number }) => void;
  onDelete: (categoryId: string) => void;
};

/** Listado de categorías con renombrado, reordenamiento y eliminación en línea. */
export function CategoryList({
  categories,
  busy,
  pendingCategoryId,
  onSave,
  onDelete,
}: CategoryListProps) {
  if (categories.length === 0) {
    return <p className="mesas-empty">Aún no hay categorías en este local.</p>;
  }
  return (
    <ul className="mesas-categories">
      {categories.map((category) => (
        <CategoryRow
          key={category.id}
          category={category}
          busy={busy}
          pending={pendingCategoryId === category.id}
          onSave={onSave}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}

function CategoryRow({
  category,
  busy,
  pending,
  onSave,
  onDelete,
}: {
  category: MenuCategory;
  busy: boolean;
  pending: boolean;
  onSave: (categoryId: string, input: { name?: string; sortOrder?: number }) => void;
  onDelete: (categoryId: string) => void;
}) {
  const [name, setName] = useState(category.name);
  const [orderText, setOrderText] = useState(String(category.sortOrder));
  const [error, setError] = useState<string | null>(null);
  const unavailable = busy || pending;
  // La fila vuelve a sincronizarse cuando el servidor confirma el cambio.
  const serverName = category.name;
  const serverOrder = String(category.sortOrder);
  const dirty = (name.trim() !== serverName && name.trim() !== "") || orderText !== serverOrder;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable || !dirty) return;
    const input: { name?: string; sortOrder?: number } = {};
    const nextName = name.trim();
    // Un orden vacío o no numérico no se guarda en silencio: se informa y no se envía nada.
    const orderTextTrimmed = orderText.trim();
    const order = Number(orderTextTrimmed);
    if (orderTextTrimmed === "" || !Number.isInteger(order) || order < 0) {
      setError("El orden debe ser un entero sin decimales. No se guardó el cambio.");
      return;
    }
    if (nextName !== serverName && nextName !== "") input.name = nextName;
    if (orderText !== serverOrder) input.sortOrder = order;
    if (!Object.keys(input).length) {
      setError(null);
      return;
    }
    setError(null);
    onSave(category.id, input);
  }

  return (
    <li className="mesas-category" data-testid="menu-category-row">
      <form
        className="mesas-category__form"
        aria-label={`Editar categoría ${category.name}`}
        onSubmit={handleSubmit}
      >
        <input
          className="mesas-input mesas-category__name"
          id={`category-name-${category.id}`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={unavailable}
          aria-label="Nombre de la categoría"
          data-testid="menu-category-name"
        />
        <input
          className="mesas-input mesas-category__order"
          id={`category-order-${category.id}`}
          inputMode="numeric"
          value={orderText}
          onChange={(event) => setOrderText(event.target.value)}
          disabled={unavailable}
          aria-label="Orden de la categoría"
          data-testid="menu-category-order"
        />
        <button
          className="mesas-button mesas-button--secondary"
          type="submit"
          disabled={unavailable || !dirty}
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </form>
      {error ? (
        <p className="mesas-field__error" role="alert" data-testid="menu-category-error">
          {error}
        </p>
      ) : null}
      <button
        className="mesas-button mesas-button--danger"
        type="button"
        disabled={unavailable}
        onClick={() => onDelete(category.id)}
        aria-label={`Eliminar categoría ${category.name}`}
      >
        Eliminar
      </button>
    </li>
  );
}
