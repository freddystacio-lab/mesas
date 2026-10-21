import type { PublicStaff, Role } from "../../../../shared/auth/contracts";

export type StaffListProps = {
  people: PublicStaff[];
  currentUserId?: string;
  pendingUserId: string | null;
  busy?: boolean;
  onRoleChange: (userId: string, role: Role) => void;
  onToggleActive: (person: PublicStaff) => void;
};

/** Listado del personal del local activo con cambio de rol y activación. */
export function StaffList({
  people,
  currentUserId,
  pendingUserId,
  busy = false,
  onRoleChange,
  onToggleActive,
}: StaffListProps) {
  if (people.length === 0) {
    return <p className="mesas-empty">Este local todavía no tiene personal registrado.</p>;
  }

  return (
    <ul className="mesas-people">
      {people.map((person) => {
        const pending = pendingUserId === person.userId;
        return (
          <li
            key={person.userId}
            className={person.active ? "mesas-person" : "mesas-person mesas-person--inactive"}
          >
            <div className="mesas-person__info">
              <span className="mesas-person__name">
                {person.name}
                {person.userId === currentUserId ? (
                  <span className="mesas-tag mesas-person__self">Tú</span>
                ) : null}
              </span>
              <span className="mesas-person__email">{person.email}</span>
              <span
                className={
                  person.active
                    ? "mesas-person__state"
                    : "mesas-person__state mesas-person__state--off"
                }
              >
                {person.active ? "Activo" : "Inactivo"}
              </span>
            </div>
            <div className="mesas-person__actions">
              <div className="mesas-field">
                <label className="mesas-visually-hidden" htmlFor={`role-${person.userId}`}>
                  Rol de {person.name}
                </label>
                <select
                  className="mesas-select"
                  id={`role-${person.userId}`}
                  value={person.role}
                  disabled={busy || pending || !person.active}
                  onChange={(event) => onRoleChange(person.userId, event.target.value as Role)}
                >
                  <option value="mesero">Mesero</option>
                  <option value="caja">Caja</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <button
                className={
                  person.active
                    ? "mesas-button mesas-button--danger"
                    : "mesas-button mesas-button--secondary"
                }
                type="button"
                disabled={busy || pending}
                onClick={() => onToggleActive(person)}
              >
                {pending ? "Guardando…" : person.active ? "Desactivar" : "Reactivar"}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
