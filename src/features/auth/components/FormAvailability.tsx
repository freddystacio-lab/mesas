import { useEffect, useState } from "react";

/** SSR y primera hidratación bloqueados: los clientes JSON requieren sus handlers. */
export function useFormReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready;
}

export function FormAvailability({ ready }: { ready: boolean }) {
  return ready ? null : (
    <p className="mesas-field__hint" role="status">
      Preparando formulario. Si no se habilita, activa JavaScript y recarga la página.
    </p>
  );
}
