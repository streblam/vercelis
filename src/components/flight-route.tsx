import type { FlightSummary } from "@/lib/flights";
import { arrivalDayOffset, formatDuration, formatTime } from "@/lib/format";

type Props = Pick<
  FlightSummary,
  "origin" | "origin_city" | "origin_tz" | "destination" | "destination_city" | "destination_tz" | "departs_at" | "arrives_at"
> & { size?: "md" | "lg" };

/** Maršruts kā lidostas tablo: 07:10 RIX ——2 h 55 min——✈ 08:05 LHR. Laiki katras lidostas vietējā laikā. */
export function FlightRoute({ size = "md", ...f }: Props) {
  const offset = arrivalDayOffset(f.departs_at, f.origin_tz, f.arrives_at, f.destination_tz);
  const time = size === "lg" ? "text-3xl sm:text-4xl" : "text-2xl";
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-5">
      <div>
        <div className={`font-mono font-semibold tracking-tight tabular-nums ${time}`}>{formatTime(f.departs_at, f.origin_tz)}</div>
        <div className="mt-0.5 text-sm text-ink-3">
          <span className="font-mono font-medium text-ink-2">{f.origin}</span> {f.origin_city}
        </div>
      </div>

      <div className="flex min-w-12 flex-col items-center gap-1.5 text-xs text-ink-3">
        <span className="tabular-nums">{formatDuration(f.departs_at, f.arrives_at)}</span>
        <span aria-hidden className="relative flex w-full items-center">
          <span className="size-1.5 shrink-0 rounded-full border border-ink-4" />
          <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,var(--color-ink-4)_0_4px,transparent_4px_8px)]" />
          <PlaneIcon className="size-4 shrink-0 text-ink-2" />
        </span>
        <span className="hidden sm:inline">Tiešais reiss</span>
      </div>

      <div className="text-right">
        <div className={`font-mono font-semibold tracking-tight tabular-nums ${time}`}>
          {formatTime(f.arrives_at, f.destination_tz)}
          {offset > 0 && (
            <sup className="ml-0.5 font-sans text-xs font-semibold text-amber-ink" title={`Ielido ${offset === 1 ? "nākamajā dienā" : `pēc ${offset} dienām`}`}>
              +{offset}
            </sup>
          )}
        </div>
        <div className="mt-0.5 text-sm text-ink-3">
          {f.destination_city} <span className="font-mono font-medium text-ink-2">{f.destination}</span>
        </div>
      </div>
    </div>
  );
}

export function PlaneIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M21.5 12c0-.7-.6-1.2-1.3-1.2h-5.4L10 3.5H8.2l2.4 7.3H5.8L4.2 8.6H2.8l1 3.4-1 3.4h1.4l1.6-2.2h4.8l-2.4 7.3H10l4.8-7.3h5.4c.7 0 1.3-.5 1.3-1.2z" />
    </svg>
  );
}
