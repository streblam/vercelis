import { airportTz } from "./airports";

/** Laiks lidostas vietējā laika joslā, piem. "07:10". */
export function formatTime(date: Date, airport: string): string {
  return new Intl.DateTimeFormat("lv-LV", {
    timeZone: airportTz(airport),
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Datums lidostas vietējā laika joslā, piem. "svētd., 13. dec.". */
export function formatDay(date: Date, airport: string): string {
  return new Intl.DateTimeFormat("lv-LV", {
    timeZone: airportTz(airport),
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/** Garais datums, piem. "svētdiena, 2026. gada 13. decembris". */
export function formatLongDay(date: Date, airport: string): string {
  return new Intl.DateTimeFormat("lv-LV", {
    timeZone: airportTz(airport),
    dateStyle: "full",
  }).format(date);
}

/** Lidojuma ilgums, piem. "2 h 55 min". */
export function formatDuration(departs: Date, arrives: Date): string {
  const minutes = Math.round((arrives.getTime() - departs.getTime()) / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Cik dienas vēlāk (vietējā laikā) lidmašīna ielido, piem. 1, ja ielido pēc pusnakts. */
export function arrivalDayOffset(
  departs: Date,
  origin: string,
  arrives: Date,
  destination: string,
): number {
  const localDate = (d: Date, airport: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: airportTz(airport) }).format(d);
  const a = Date.parse(localDate(departs, origin));
  const b = Date.parse(localDate(arrives, destination));
  return Math.round((b - a) / 86_400_000);
}

export function formatPrice(eur: string | number): string {
  return new Intl.NumberFormat("lv-LV", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Number(eur));
}

/** Šodienas datums Rīgā formātā YYYY-MM-DD (date ievades laukam). */
export function todayInRiga(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga" }).format(new Date());
}
