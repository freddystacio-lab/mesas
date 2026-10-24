import { describe, expect, it } from "vitest";
import { businessDayInterval, businessDayKey, dayAfter } from "../src/features/tables/day";

// Contrato de corte de día de negocio de T04 (T05/T06/T07 reutilizan):
// key(instant) = fecha local del instante desplazado -cutoff minutos;
// intervalo(D) = [inicio de pared de D + cutoff, inicio de pared de D+1 + cutoff).
// Fixed 2026-07-15: invierno chileno con desfase UTC-04:00 constante.
// Transiciones de DST a medianoche (regla "sábado 24:00" de Chile, según el tzdata
// del runtime): 2026-09-06 primavera (23 h, medianoche omitida) y 2026-04-04 otoño
// (25 h, la hora 23:00–24:00 del sábado se repite).
const TZ = "America/Santiago";
const CUT = 240; // corte de día 04:00

describe("corte de día de negocio (timezone + cutoff)", () => {
  it("con corte 04:00, una cuenta cerrada a las 02:30 local pertenece al día ANTERIOR", () => {
    // 02:30 local (-04:00) = 06:30Z; desplazado -4h = 02:30Z → 22:30 del día 14 local.
    const closedAt = Date.parse("2026-07-15T06:30:00Z");
    expect(businessDayKey(closedAt, TZ, CUT)).toBe("2026-07-14");
  });

  it("con corte 04:00, cerrar a las 05:00 local ya es del día vigente", () => {
    const closedAt = Date.parse("2026-07-15T09:00:00Z"); // 05:00 local
    expect(businessDayKey(closedAt, TZ, CUT)).toBe("2026-07-15");
  });

  it("el borde 04:00 pertenece al día nuevo; 03:59 al día anterior", () => {
    expect(businessDayKey(Date.parse("2026-07-15T08:00:00Z"), TZ, CUT)).toBe("2026-07-15");
    expect(businessDayKey(Date.parse("2026-07-15T07:59:00Z"), TZ, CUT)).toBe("2026-07-14");
  });

  it("con corte 00:00 cruza a las medianoche local", () => {
    expect(businessDayKey(Date.parse("2026-07-16T03:59:00Z"), TZ, 0)).toBe("2026-07-15");
    expect(businessDayKey(Date.parse("2026-07-16T04:00:00Z"), TZ, 0)).toBe("2026-07-16");
  });

  it("la misma hora de pared cae en otro día en otra zona horaria", () => {
    // 02:00Z es 23:00 del día anterior en Santiago y ya 02:00 del día en UTC.
    const instant = Date.parse("2026-07-15T02:00:00Z");
    expect(businessDayKey(instant, TZ, 0)).toBe("2026-07-14");
    expect(businessDayKey(instant, "UTC", 0)).toBe("2026-07-15");
  });

  it("verano chileno (UTC-03): key e intervalo siguen el desfase cambiado", () => {
    // 2026-01-15T16:00Z = 13:00 local. Con corte 4h: desplazado 12:00Z → 06:00 local. Igual día.
    expect(businessDayKey(Date.parse("2026-01-15T16:00:00Z"), TZ, CUT)).toBe("2026-01-15");
    // Borde en verano: 04:00 local (07:00Z) inicia el día.
    expect(businessDayKey(Date.parse("2026-01-15T06:59:59Z"), TZ, CUT)).toBe("2026-01-14");
    expect(businessDayKey(Date.parse("2026-01-15T07:00:00Z"), TZ, CUT)).toBe("2026-01-15");
  });

  it("2026-09-05 termina justo antes del salto de primavera (día normal de 24 h)", () => {
    // La transición de primavera cae en el amanecer del DOMINGO 06-sep (sábado 24:00):
    // el sábado 05-sep es un día normal que termina exactamente en el instante del
    // salto, y el domingo 06-sep es el día de 23 h (su medianoche se omite).
    const sat = businessDayInterval("2026-09-05", TZ, 0);
    expect(sat.startMs).toBe(Date.UTC(2026, 8, 5, 4, 0, 0));
    expect(sat.endMs, "termina en el salto 00:00→01:00 del domingo").toBe(
      Date.UTC(2026, 8, 6, 4, 0, 0),
    );
    expect(businessDayKey(sat.endMs - 1, TZ, 0)).toBe("2026-09-05");
    expect(businessDayKey(sat.endMs, TZ, 0)).toBe("2026-09-06");
  });

  it("transición de primavera a medianoche (2026-09-06): día de 23 h sin medianoche", () => {
    // El domingo 06-sep el reloj salta de 00:00 (UTC-4) a 01:00 (UTC-3): la medianoche
    // NO existe. El día de negocio empieza al instante del salto (04:00Z) y termina
    // en la medianoche normal del día siguiente (03:00Z, UTC-3).
    const { startMs, endMs } = businessDayInterval("2026-09-06", TZ, 0);
    expect(startMs, "inicio en el instante del salto, no una medianoche inventada").toBe(
      Date.UTC(2026, 8, 6, 4, 0, 0),
    );
    expect(endMs, "fin en la medianoche real del 07-sep").toBe(Date.UTC(2026, 8, 7, 3, 0, 0));
    expect(endMs - startMs, "23 h exactas").toBe(23 * 60 * 60 * 1000);
    expect(businessDayKey(startMs - 1, TZ, 0)).toBe("2026-09-05");
    expect(businessDayKey(startMs, TZ, 0)).toBe("2026-09-06");
    expect(businessDayKey(endMs - 1, TZ, 0)).toBe("2026-09-06");
    expect(businessDayKey(endMs, TZ, 0)).toBe("2026-09-07");
  });

  it("transición de otoño a medianoche (2026-04-04): día de 25 h con hora repetida", () => {
    // Al terminar el DST el reloj retrocede una hora (sábado 24:00 → sábado 23:00
    // estándar, amanecer del domingo 05-abr): la hora 23:00–24:00 del SATURDAY 04-abr
    // ocurre dos veces. El día de negocio va desde su medianoche de verano (03:00Z)
    // hasta la medianoche estándar del domingo (04:00Z), exactamente 25 h.
    const { startMs, endMs } = businessDayInterval("2026-04-04", TZ, 0);
    expect(startMs, "inicio en la medianoche de verano").toBe(Date.UTC(2026, 3, 4, 3, 0, 0));
    expect(endMs, "fin en la medianoche estándar del domingo 05-abr").toBe(
      Date.UTC(2026, 3, 5, 4, 0, 0),
    );
    expect(endMs - startMs, "25 h exactas").toBe(25 * 60 * 60 * 1000);
    // Bordes: 02:59Z aún es 03-abr; el día arranca en 03:00Z.
    expect(businessDayKey(startMs - 1, TZ, 0)).toBe("2026-04-03");
    expect(businessDayKey(startMs, TZ, 0)).toBe("2026-04-04");
    // La hora repetida del sábado (23:00–24:00 en ambos desfases) queda dentro del
    // mismo día de negocio.
    expect(businessDayKey(Date.UTC(2026, 3, 4, 3, 30), TZ, 0)).toBe("2026-04-04");
    expect(businessDayKey(Date.UTC(2026, 3, 4, 4, 30), TZ, 0)).toBe("2026-04-04");
    expect(businessDayKey(Date.UTC(2026, 3, 5, 3, 30), TZ, 0)).toBe("2026-04-04");
    expect(businessDayKey(endMs - 1, TZ, 0)).toBe("2026-04-04");
    expect(businessDayKey(endMs, TZ, 0)).toBe("2026-04-05");
  });

  it("intervalo y key son consistentes en todo el rango (propiedad)", () => {
    // Para un lote de instantes alrededor del intervalo, key(t) === day ⇔ start ≤ t < end.
    const cases: Array<{ day: string; cutoff: number; at: string; zone: string }> = [
      { day: "2026-07-14", cutoff: CUT, at: "2026-07-14T08:00:00Z", zone: TZ },
      { day: "2026-07-15", cutoff: CUT, at: "2026-07-15T08:00:00Z", zone: TZ },
      { day: "2026-07-15", cutoff: 0, at: "2026-07-15T04:00:00Z", zone: TZ },
      { day: "2026-01-15", cutoff: CUT, at: "2026-01-15T07:00:00Z", zone: TZ },
      { day: "2026-05-20", cutoff: 540, at: "2026-05-20T13:00:00Z", zone: TZ },
      { day: "2026-10-15", cutoff: 0, at: "2026-10-15T03:00:00Z", zone: TZ },
      // Transiciones de DST a medianoche: inicio exacto en el salto (primavera, 23 h)
      // y el día de otoño que incluye la hora del sábado repetida (25 h).
      { day: "2026-09-06", cutoff: 0, at: "2026-09-06T04:00:00Z", zone: TZ },
      { day: "2026-04-04", cutoff: 0, at: "2026-04-04T03:00:00Z", zone: TZ },
    ];
    for (const { day, cutoff, at, zone } of cases) {
      const { startMs, endMs } = businessDayInterval(day, zone, cutoff);
      expect(startMs, `start del día ${day}`).toEqual(Date.parse(at));
      const DAY = 24 * 60 * 60 * 1000;
      for (let t = startMs - 2 * 60 * 60 * 1000; t <= endMs + DAY; t += 15 * 60 * 1000) {
        const inside = t >= startMs && t < endMs;
        const key = businessDayKey(t, zone, cutoff);
        expect(key === day, `t=${t} key=${key} expected=${inside}`).toBe(inside);
      }
    }
  });

  it("dayAfter cruza de mes y año de forma correcta", () => {
    expect(dayAfter("2026-07-15")).toBe("2026-07-16");
    expect(dayAfter("2026-07-31")).toBe("2026-08-01");
    expect(dayAfter("2026-12-31")).toBe("2027-01-01");
  });

  it("entradas inválidas fallan de forma explícita", () => {
    expect(() => businessDayKey(Date.now(), "Marte/Station-1", 0)).toThrow();
    expect(() => businessDayKey(Date.now(), TZ, -1)).toThrow();
    expect(() => businessDayKey(Date.now(), TZ, 1440)).toThrow();
    expect(() => businessDayKey(Date.now(), TZ, 1.5)).toThrow();
    expect(() => businessDayKey(Number.NaN, TZ, 0)).toThrow();
    expect(() => businessDayInterval("2026-7-3", TZ, 0)).toThrow();
    expect(() => businessDayInterval("20260703", TZ, 0)).toThrow();
  });
});
