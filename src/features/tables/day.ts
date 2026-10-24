/**
 * Corte de día de negocio (contrato cerrado de T04; T05/T06/T07 reutilizan la regla).
 *
 * El día de negocio de un instante se define con la zona horaria del local
 * (`venues.timezone`) y los minutos de corte (`venues.dayCutoffMinutes`):
 *   businessDayKey(instant) = fecha local del instante desplazado `-cutoff` minutos.
 * Así, con cutoff 240 (04:00), una cuenta cerrada a las 02:30 local pertenece al
 * día de negocio ANTERIOR; a las 05:00 local pertenece al día vigente.
 *
 * El intervalo del día `D` va desde el INICIO de pared de `D` (el primer instante cuya
 * fecha local es `D`: en primavera la medianoche puede omitirse y el inicio cae en la
 * 01:00) más el corte, hasta el inicio de pared de `D+1`. `cutoffStartMs` resuelve ese
 * instante con recurrencia de desfase validando la fecha de pared del candidato,
 * así que las transiciones de DST de America/Santiago a medianoche (salto 00:00→01:00
 * al amanecer del domingo de primavera: día de 23 h con medianoche omitida; retroceso
 * a las 23:00 del sábado con su última hora repetida al de otoño: día de 25 h) quedan
 * exactas y una zona irresoluble falla de forma explícita.
 */

// "YYYY-MM-DD" a partir de un instante y una zona horaria (formato ISO en inglés).
const dateFmt = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

const dateTimeFmt = (timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** Fecha local (YYYY-MM-DD) del instante dado en la zona horaria y corte indicados. */
export function businessDayKey(instantMs: number, timeZone: string, cutoffMinutes = 0): string {
  assertInstant(instantMs);
  if (!Number.isInteger(cutoffMinutes) || cutoffMinutes < 0 || cutoffMinutes > 1439) {
    throw new RangeError("El corte de día debe ser un entero entre 0 y 1439.");
  }
  // TimeZone equivocada o no soportada falla aquí de forma explícita.
  return dateFmt(timeZone).format(new Date(instantMs - cutoffMinutes * 60_000));
}

/** Desfase UTC (ms) que convierte el instante en la hora de pared de la zona horaria. */
function utcOffsetMs(instantMs: number, timeZone: string): number {
  const parts = dateTimeFmt(timeZone).formatToParts(new Date(instantMs));
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = Number(values.get("year"));
  const month = Number(values.get("month"));
  const day = Number(values.get("day"));
  const hour = Number(values.get("hour")) % 24; // Intl puede devolver "24:xx" con hour12:false.
  const minute = Number(values.get("minute"));
  const second = Number(values.get("second"));
  if ([year, month, day, hour, minute, second].some((value) => Number.isNaN(value))) {
    throw new RangeError(`Zona horaria inválida: ${timeZone}.`);
  }
  return Date.UTC(year, month - 1, day, hour, minute, second) - instantMs;
}

/**
 * Instante del primer instante cuya fecha local es la fecha dada (inicio de pared)
 * en la zona dada, más los minutos de corte.
 *
 * Recurrencia de desfase: instant_{k+1} = wallAsUtc - offset(instant_k), con un tope
 * de 3 pasadas. En una transición de DST a medianoche la recurrencia OSCILA entre los
 * dos lados del salto (el desfase cambia entre el candidato y su sucesor); las pasadas
 * extra recogen ambos lados y la validación de FECHA de pared elige el correcto, por
 * eso el resultado es exacto también cuando la medianoche se omite o la última hora
 * del día se repite. El resultado es el MÍNIMO de los candidatos válidos: el primer
 * instante del día, aunque su hora de pared no sea la medianoche. Si ningún candidato
 * la resuelve (saltos de calendario extremos), falla de forma explícita en vez de
 * adivinar.
 */
function cutoffStartMs(day: string, timeZone: string, cutoffMinutes: number): number {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d || day.length !== 10) {
    throw new RangeError(`Fecha inválida: ${day}.`);
  }
  // La medianoche del día interpretada COMO SI FUERA UTC: los desfases reales
  // mueven el instante de inicio antes (zonas al este) o después (al oeste).
  const wallAsUtc = Date.UTC(y, m - 1, d, 0, 0, 0);
  const fmt = dateFmt(timeZone);
  let start: number | undefined;
  let instant = wallAsUtc;
  for (let pass = 0; pass < 3; pass += 1) {
    // Validación de pared: el candidato sirve solo si su fecha local es el día,
    // y entre válidos gana el más temprano (inicio real del día en la zona).
    if (fmt.format(new Date(instant)) === day && (start === undefined || instant < start)) {
      start = instant;
    }
    const nextInstant = wallAsUtc - utcOffsetMs(instant, timeZone);
    if (nextInstant === instant) break;
    instant = nextInstant;
  }
  if (start === undefined) {
    throw new RangeError(`No se pudo resolver el inicio del día ${day} en ${timeZone}.`);
  }
  return start + cutoffMinutes * 60_000;
}

function nextDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d || day.length !== 10) {
    throw new RangeError(`Fecha inválida: ${day}.`);
  }
  // Sumar un día en UTC y reformatear: la fecha de pared d no cambia de mes por los saltos.
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${String(next.getUTCFullYear()).padStart(4, "0")}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

function assertInstant(instantMs: number): void {
  if (typeof instantMs !== "number" || !Number.isFinite(instantMs)) {
    throw new RangeError("El instante debe ser un número finito en ms.");
  }
}

/**
 * Intervalo [startMs, endMs) del día de negocio `day` (YYYY-MM-DD) para la zona y corte.
 * Los tiempos (`closed_at`) dentro del intervalo pertenecen a ese día de negocio.
 */
export function businessDayInterval(
  day: string,
  timeZone: string,
  cutoffMinutes = 0,
): { startMs: number; endMs: number } {
  return {
    startMs: cutoffStartMs(day, timeZone, cutoffMinutes),
    endMs: cutoffStartMs(nextDay(day), timeZone, cutoffMinutes),
  };
}

/** Fecha "YYYY-MM-DD" del día siguiente (para el borde del intervalo). */
export const dayAfter = nextDay;
