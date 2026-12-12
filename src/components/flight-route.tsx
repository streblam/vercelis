import type { FlightSummary } from "@/lib/flights";
import { arrivalDayOffset, formatDuration, formatTime } from "@/lib/format";

type Props = Pick<
  FlightSummary,
  | "origin"
  | "origin_city"
  | "origin_tz"
  | "destination"
  | "destination_city"
  | "destination_tz"
  | "departs_at"
  | "arrives_at"
>;

/** Maršruts ar laikiem katras lidostas vietējā laikā: 07:10 RIX —2 h 55 min→ 08:05 LHR */
export function FlightRoute(f: Props) {
  const offset = arrivalDayOffset(f.departs_at, f.origin_tz, f.arrives_at, f.destination_tz);
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
      <div>
        <div className="text-lg font-semibold tabular-nums">{formatTime(f.departs_at, f.origin_tz)}</div>
        <div className="text-sm text-zinc-500">
          <span className="font-medium text-zinc-700">{f.origin}</span> {f.origin_city}
        </div>
      </div>
      <div className="flex flex-col items-center px-2 text-xs text-zinc-500">
        <span>{formatDuration(f.departs_at, f.arrives_at)}</span>
        <span aria-hidden className="mt-1 h-px w-full bg-zinc-300" />
      </div>
      <div className="text-right">
        <div className="text-lg font-semibold tabular-nums">
          {formatTime(f.arrives_at, f.destination_tz)}
          {offset > 0 && (
            <sup className="ml-0.5 text-xs font-medium text-amber-700" title="Ielido nākamajā dienā">
              +{offset}
            </sup>
          )}
        </div>
        <div className="text-sm text-zinc-500">
          <span className="font-medium text-zinc-700">{f.destination}</span> {f.destination_city}
        </div>
      </div>
    </div>
  );
}
