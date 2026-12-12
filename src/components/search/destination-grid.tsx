import Link from "next/link";
import type { Destination } from "@/lib/flights";
import { formatMinutes, formatPrice } from "@/lib/format";

/** Galamērķi no izvēlētās lidostas: pilsēta, valsts, lidojuma ilgums, reisi nedēļā un zemākā cena. */
export function DestinationGrid({ origin, destinations }: { origin: string; destinations: Destination[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {destinations.map((d) => (
        <li key={d.code}>
          <Link
            href={`/?from=${origin}&to=${d.code}`}
            className="group flex items-center justify-between gap-4 rounded-xl bg-card px-4 py-3.5 shadow-card transition-shadow duration-200 ease-out hover:shadow-raised"
          >
            <span className="min-w-0">
              <span className="flex items-baseline gap-2">
                <span className="truncate font-semibold">{d.city}</span>
                <span className="font-mono text-xs text-ink-3">{d.code}</span>
              </span>
              <span className="mt-0.5 block truncate text-sm text-ink-3">
                {d.country} · {formatMinutes(d.duration_minutes)} · {d.flights_per_week}× nedēļā
              </span>
            </span>
            <span className="shrink-0 text-right">
              {d.min_price ? (
                <>
                  <span className="block text-xs text-ink-3">no</span>
                  <span className="font-semibold tabular-nums">{formatPrice(d.min_price)}</span>
                </>
              ) : (
                <span className="text-sm text-ink-4">—</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
