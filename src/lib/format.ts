// Formatēšanas palīgi. Laiki vienmēr tiek rādīti konkrētās lidostas laika joslā (tz),
// kas nāk no datubāzes tabulas airports.

/** Laiks, piem. "07:10". */
export function formatTime(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("lv-LV", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(date);
}

/** Īsais datums, piem. "svētd., 13. dec.". */
export function formatDay(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("lv-LV", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/** Garais datums, piem. "svētdiena, 2026. gada 13. decembris". */
export function formatLongDay(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("lv-LV", { timeZone: tz, dateStyle: "full" }).format(date);
}

/** Lidojuma ilgums, piem. "2 h 55 min". */
export function formatDuration(departs: Date, arrives: Date): string {
  const minutes = Math.round((arrives.getTime() - departs.getTime()) / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Cik dienas vēlāk (vietējā laikā) lidmašīna ielido; 1, ja pēc pusnakts. */
export function arrivalDayOffset(departs: Date, originTz: string, arrives: Date, destinationTz: string): number {
  const localDate = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
  return Math.round((Date.parse(localDate(arrives, destinationTz)) - Date.parse(localDate(departs, originTz))) / 86_400_000);
}

export function formatPrice(eur: string | number): string {
  const n = Number(eur);
  return new Intl.NumberFormat("lv-LV", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

/** Šodienas datums Rīgā formātā YYYY-MM-DD (date ievades laukam). */
export function todayInRiga(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga" }).format(new Date());
}

/** Paslēpj e-pasta daļu, piem. "j****@piemers.lv", jo rezervāciju var atvērt ikviens, kas zina kodu. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  return `${local[0]}${"*".repeat(Math.max(local.length - 1, 3))}@${domain}`;
}

export const CLASS_LABEL = { economy: "Ekonomiskā", business: "Biznesa" } as const;

export const FLIGHT_STATUS_LABEL = {
  scheduled: "Pēc grafika",
  delayed: "Kavējas",
  cancelled: "Atcelts",
} as const;

export const WEEKDAYS = ["P", "O", "T", "C", "Pk", "S", "Sv"] as const;
export const WEEKDAY_NAMES = ["pirmdiena", "otrdiena", "trešdiena", "ceturtdiena", "piektdiena", "sestdiena", "svētdiena"] as const;

/** Datums YYYY-MM-DD + n dienas (bez laika joslām). */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Dienu skaits starp diviem YYYY-MM-DD datumiem. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** YYYY-MM-DD daļas kalendāram: { weekday: "pirmd.", day: "14", month: "dec." }. */
export function dateParts(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("lv-LV", { timeZone: "UTC", ...o }).format(d);
  return { weekday: fmt({ weekday: "short" }), day: fmt({ day: "numeric" }).replace(".", ""), month: fmt({ month: "short" }) };
}

/** YYYY-MM-DD → "pirmdiena, 14. decembris". */
export function formatDateHeading(date: string): string {
  return new Intl.DateTimeFormat("lv-LV", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

/** Minūtes → "2 h 50 min". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "1 vieta", "2 vietas", "21 vieta" (latviešu valodas skaitļa forma). */
export function plural(n: number, one: string, many: string): string {
  return n % 10 === 1 && n % 100 !== 11 ? one : many;
}

export const SEARCH_DAYS = 60;
