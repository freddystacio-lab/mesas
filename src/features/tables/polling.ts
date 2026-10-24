import { useEffect, useRef } from "react";

/**
 * Única constante de sondeo del sistema (T04 la define y las demás tareas la reutilizan
 * en vez de dispersar valores): refresco del mapa de mesas cada 3000 ms.
 */
export const POLLING_MS = 3000;

/**
 * Sondeo con un único intervalo controlado por la constante:
 *   - cada tick revisa `document.hidden` y se salta el refresco cuando está oculta;
 *   - al volver a primer plano o al recuperar conexión dispara un refresco inmediato;
 *   - si el refresco anterior sigue en vuelo, el nuevo queda aplazado (flag `due`) y
 *     se re-lanza en el `finally`: nada se pierde por colisión, no hay doble refresco
 *     simultáneo ni ciclos saltados de forma permanente;
 *   - las escrituras propias (abrir cuenta) llaman al mismo `refresh`.
 * `enabled=false` apaga el sondeo mientras se revalida el contexto o se navega fuera.
 */
export function usePolling(refresh: () => Promise<void>, enabled = true): void {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const runningRef = useRef(false);
  const dueRef = useRef(false);

  /** Único disparador: aplaza el refetch si hay vuelo y lo re-lanza al terminar. */
  const triggerRef = useRef<() => void>(() => {});
  triggerRef.current = () => {
    if (runningRef.current) {
      dueRef.current = true;
      return;
    }
    runningRef.current = true;
    void refreshRef
      .current()
      .catch(() => undefined)
      .finally(() => {
        runningRef.current = false;
        if (!dueRef.current) return;
        dueRef.current = false;
        triggerRef.current();
      });
  };

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      triggerRef.current();
    }, POLLING_MS);
    const onResume = (event: Event) => {
      if (document.hidden) return;
      if (event.type !== "visibilitychange" && event.type !== "online") return;
      triggerRef.current();
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("online", onResume);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("online", onResume);
    };
  }, [enabled]);
}
