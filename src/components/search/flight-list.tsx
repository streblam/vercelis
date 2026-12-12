import Link from "next/link";
import type { Connection, FlightSummary } from "@/lib/flights";
import { arrivalDayOffset, formatDuration, formatMinutes, formatPrice, formatTime, plural } from "@/lib/format";
import { LONG_LAYOVER_MINUTES } from "@/lib/booking-rules";
import { FlightRoute, PlaneIcon } from "../flight-route";
import { LayoverWarningIcon } from "../layover";
import { StatusBadge } from "../status-badge";

const LOW_SEATS = 9;

function seatsNote(f: FlightSummary) {
  if (f.status === "cancelled") return { text: "Reiss atcelts", tone: "text-danger" };
  if (f.free_seats === 0) return { text: "Izpārdots", tone: "text-ink-3" };
  if (f.free_seats <= LOW_SEATS)
    return { text: `Palikušas ${f.free_seats} ${plural(f.free_seats, "vieta", "vietas")}`, tone: "text-amber-ink font-medium" };
  return { text: `${f.free_seats} brīvas vietas`, tone: "text-ink-3" };
}

/** Konkrēta maršruta lidojumi: lielas kartītes ar laikiem, cenu un brīvajām vietām. */
export function FlightCards({ flights }: { flights: FlightSummary[] }) {
  const prices = flights.filter((f) => f.status !== "cancelled" && f.price_from).map((f) => Number(f.price_from));
  const cheapest = prices.length > 1 ? Math.min(...prices) : null;
  return (
    <ul className="space-y-3">
      {flights.map((f) => {
        const cancelled = f.status === "cancelled";
        const seats = seatsNote(f);
        const isCheapest = cheapest !== null && !cancelled && Number(f.price_from) === cheapest;
        return (
          <li key={f.id}>
            <Link
              href={`/flights/${f.id}`}
              className={`group grid gap-4 rounded-xl bg-card p-4 shadow-card transition-shadow duration-200 ease-out hover:shadow-raised sm:grid-cols-[1fr_auto] sm:gap-6 sm:p-5 ${cancelled ? "opacity-60" : ""}`}
            >
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span className="font-mono font-semibold text-ink-2">{f.flight_no}</span>
                  <span aria-hidden>·</span>
                  <span>{f.aircraft_model}</span>
                  {f.status !== "scheduled" && <StatusBadge status={f.status} />}
                  {isCheapest && (
                    <span className="inline-flex h-6 items-center rounded-full bg-amber-soft px-2.5 font-medium text-amber-ink">Lētākais šajā dienā</span>
                  )}
                </div>
                <FlightRoute {...f} />
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-line pt-3 sm:min-w-36 sm:flex-col sm:items-end sm:justify-center sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                {!cancelled && f.price_from ? (
                  <div className="sm:text-right">
                    <div className="text-xs text-ink-3">no</div>
                    <div className="text-2xl font-semibold tracking-tight tabular-nums">{formatPrice(f.price_from)}</div>
                  </div>
                ) : (
                  <div />
                )}
                <div className="flex flex-col items-end gap-1.5">
                  <span className={`text-xs ${seats.tone}`}>{seats.text}</span>
                  {!cancelled && f.free_seats > 0 && (
                    <span className="inline-flex h-9 items-center gap-1 rounded-lg bg-ink px-3.5 text-sm font-medium text-white transition-colors group-hover:bg-ink-2">
                      Izvēlēties
                      <span aria-hidden className="transition-transform duration-200 ease-out group-hover:translate-x-0.5">→</span>
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Visi dienas izlidojumi kā lidostas tablo: kompakta rinda katram lidojumam. */
export function DepartureBoard({ flights, showOrigin = false }: { flights: FlightSummary[]; showOrigin?: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl bg-card shadow-card">
      <div
        aria-hidden
        className="hidden grid-cols-[4.5rem_1fr_5.5rem_6.5rem_7rem_6rem] gap-4 border-b border-line px-5 py-2.5 text-xs font-medium tracking-wide text-ink-3 uppercase md:grid"
      >
        <span>Laiks</span>
        <span>{showOrigin ? "Maršruts" : "Galamērķis"}</span>
        <span>Reiss</span>
        <span>Ilgums</span>
        <span>Vietas</span>
        <span className="text-right">Cena no</span>
      </div>
      <ul className="divide-y divide-line">
        {flights.map((f) => {
          const cancelled = f.status === "cancelled";
          const seats = seatsNote(f);
          const offset = arrivalDayOffset(f.departs_at, f.origin_tz, f.arrives_at, f.destination_tz);
          return (
            <li key={f.id}>
              <Link
                href={`/flights/${f.id}`}
                className={`grid grid-cols-[4rem_1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 transition-colors hover:bg-well md:grid-cols-[4.5rem_1fr_5.5rem_6.5rem_7rem_6rem] md:px-5 ${cancelled ? "text-ink-3" : ""}`}
              >
                <span className={`row-span-2 font-mono text-lg font-semibold tabular-nums md:row-span-1 ${cancelled ? "line-through" : ""}`}>
                  {formatTime(f.departs_at, f.origin_tz)}
                </span>
                <span className="min-w-0 truncate font-medium">
                  {showOrigin && <span className="text-ink-3">{f.origin_city} → </span>}
                  {f.destination_city} <span className="font-mono text-sm font-normal text-ink-3">{f.destination}</span>
                </span>
                <span className="text-right text-base font-semibold tabular-nums md:order-last">
                  {cancelled ? <StatusBadge status="cancelled" /> : f.price_from ? formatPrice(f.price_from) : "—"}
                </span>
                <span className="text-xs text-ink-3 md:hidden">
                  {f.flight_no} · {formatDuration(f.departs_at, f.arrives_at)}
                  {offset > 0 && ` · ielido +${offset}`}
                </span>
                <span className={`text-right text-xs md:hidden ${seats.tone}`}>{cancelled ? "" : seats.text}</span>
                <span className="hidden font-mono text-sm text-ink-2 md:block">{f.flight_no}</span>
                <span className="hidden text-sm text-ink-2 tabular-nums md:block">{formatDuration(f.departs_at, f.arrives_at)}</span>
                <span className={`hidden text-sm md:block ${seats.tone}`}>{cancelled ? "—" : seats.text.replace(" brīvas vietas", " brīvas")}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Savienojumi ar pārsēšanos: kopējais laiks, pārsēšanās pilsēta un ilgums, kopējā cena. */
export function ConnectionCards({ connections }: { connections: Connection[] }) {
  return (
    <ul className="space-y-3">
      {connections.map((c) => {
        const [a, b] = c.legs;
        const offset = arrivalDayOffset(a.departs_at, a.origin_tz, b.arrives_at, b.destination_tz);
        const seats = c.free_seats <= LOW_SEATS
          ? { text: `Palikušas ${c.free_seats} ${plural(c.free_seats, "vieta", "vietas")}`, tone: "text-amber-ink font-medium" }
          : { text: `${c.free_seats} brīvas vietas`, tone: "text-ink-3" };
        return (
          <li key={c.id}>
            <Link
              href={`/flights/${c.id}`}
              className="group grid gap-4 rounded-xl bg-card p-4 shadow-card transition-shadow duration-200 ease-out hover:shadow-raised sm:grid-cols-[1fr_auto] sm:gap-6 sm:p-5"
            >
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span className="font-mono font-semibold text-ink-2">
                    {a.flight_no} + {b.flight_no}
                  </span>
                  <span aria-hidden>·</span>
                  <span>Kopā {formatMinutes(c.duration_minutes)}</span>
                  {c.layover_minutes > LONG_LAYOVER_MINUTES && (
                    <span className="inline-flex h-6 items-center rounded-full bg-danger-soft px-2.5 font-medium text-danger">Ilga pārsēšanās</span>
                  )}
                </div>
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-5">
                  <div>
                    <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums">{formatTime(a.departs_at, a.origin_tz)}</div>
                    <div className="mt-0.5 text-sm text-ink-3">
                      <span className="font-mono font-medium text-ink-2">{a.origin}</span> {a.origin_city}
                    </div>
                  </div>
                  <div className="flex min-w-16 flex-col items-center gap-1.5 text-xs">
                    <span className="font-medium text-amber-ink">1 pārsēšanās</span>
                    <span aria-hidden className="flex w-full items-center">
                      <span className="size-1.5 shrink-0 rounded-full border border-ink-4" />
                      <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,var(--color-ink-4)_0_4px,transparent_4px_8px)]" />
                      <span className="size-2.5 shrink-0 rounded-full border-2 border-amber bg-card" />
                      <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,var(--color-ink-4)_0_4px,transparent_4px_8px)]" />
                      <PlaneIcon className="size-4 shrink-0 text-ink-2" />
                    </span>
                    <span className={`inline-flex items-center gap-1 text-center ${c.layover_minutes > LONG_LAYOVER_MINUTES ? "font-medium text-danger" : "text-ink-3"}`}>
                      {c.layover_minutes > LONG_LAYOVER_MINUTES && <LayoverWarningIcon />}
                      {c.via_city} · {formatMinutes(c.layover_minutes)}
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                      {formatTime(b.arrives_at, b.destination_tz)}
                      {offset > 0 && <sup className="ml-0.5 font-sans text-xs font-semibold text-amber-ink">+{offset}</sup>}
                    </div>
                    <div className="mt-0.5 text-sm text-ink-3">
                      {b.destination_city} <span className="font-mono font-medium text-ink-2">{b.destination}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-line pt-3 sm:min-w-36 sm:flex-col sm:items-end sm:justify-center sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                {c.price_from !== null ? (
                  <div className="sm:text-right">
                    <div className="text-xs text-ink-3">kopā no</div>
                    <div className="text-2xl font-semibold tracking-tight tabular-nums">{formatPrice(c.price_from)}</div>
                  </div>
                ) : (
                  <div />
                )}
                <div className="flex flex-col items-end gap-1.5">
                  <span className={`text-xs ${seats.tone}`}>{seats.text}</span>
                  {c.free_seats > 0 && (
                    <span className="inline-flex h-9 items-center gap-1 rounded-lg bg-ink px-3.5 text-sm font-medium text-white transition-colors group-hover:bg-ink-2">
                      Izvēlēties
                      <span aria-hidden className="transition-transform duration-200 ease-out group-hover:translate-x-0.5">→</span>
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
