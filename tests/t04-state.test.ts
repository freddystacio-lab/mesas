import { describe, expect, it } from "vitest";
import { deriveTableState } from "../src/features/tables/state";
import { POLLING_MS, usePolling } from "../src/features/tables/polling";
import { accountRoute, statePresentation } from "../src/features/tables/api";

// Estado derivado del contrato de T04: ni mesas ni cuentas guardan estado;
// se calcula desde la fila viva de la cuenta abierta (billRequestedAt) en cada lectura.
describe("estado derivado de mesa", () => {
  it("sin cuenta abierta → libre", () => {
    expect(deriveTableState(null)).toBe("libre");
    expect(deriveTableState(undefined)).toBe("libre");
  });

  it("cuenta abierta sin marca → ocupada", () => {
    expect(deriveTableState({ billRequestedAt: null })).toBe("ocupada");
  });

  it("cuenta abierta con marca de pidiendo la cuenta → pidiendo_cuenta", () => {
    expect(deriveTableState({ billRequestedAt: 1_700_000_000_000 })).toBe("pidiendo_cuenta");
  });
});

// Constante única de sondeo del sistema: 3000 ms.
describe("polling del mapa", () => {
  it("POLLING_MS es exactamente 3000 y el hook está exportado", () => {
    expect(POLLING_MS).toBe(3000);
    expect(typeof usePolling).toBe("function");
  });
});

// Presentación y navegación del mapa.
describe("presentación del estado y ruta de cuenta", () => {
  it("cada estado tiene texto E ícono propio (no solo color)", () => {
    expect(statePresentation.libre).toMatchObject({ label: "Libre", icon: "○" });
    expect(statePresentation.ocupada).toMatchObject({ label: "Ocupada", icon: "●" });
    expect(statePresentation.pidiendo_cuenta).toMatchObject({
      label: "Pide la cuenta",
      icon: "◔",
    });
    const labels = new Set(Object.values(statePresentation).map((value) => value.label));
    expect(labels.size).toBe(3);
  });

  it("el enlace de mesa ocupada apunta a /orders/account/:orderId, codificado", () => {
    expect(accountRoute("abc-123")).toBe("/orders/account/abc-123");
    expect(accountRoute("a/b c")).toBe("/orders/account/a%2Fb%20c");
  });
});
