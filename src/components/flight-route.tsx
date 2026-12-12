import type { FlightSummary } from "@/lib/flights";
import { airportCity } from "@/lib/airports";
import { arrivalDayOffset, formatDuration, formatTime } from "@/lib/format";

type Props = Pick<FlightSummary, "origin" | "destination" | "departs_at" | "arrives_at">;

/** Maršruts ar laikiem: RIX 07:10 —2 h 55 min→ LHR 08:05 */
export function FlightRoute({ origin, destination, departs_at, arrives_at }: Props) {
  const offset = arrivalDayOffset(departs_at, origin, arrives_at, destination);
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
      <div>
        <div className="text-lg font-semibold tabular-nums">{formatTime(departs_at, origin)}</div>
        <div className="text-sm text-zinc-500">
          <span className="font-medium text-zinc-700">{origin}</span> {airportCity(origin)}
        </div>
      </div>
      <div className="flex flex-col items-center px-2 text-xs text-zinc-500">
        <span>{formatDuration(departs_at, arrives_at)}</span>
        <span aria-hidden className="mt-1 h-px w-full bg-zinc-300" />
      </div>
      <div className="text-right">
        <div className="text-lg font-semibold tabular-nums">
          {formatTime(arrives_at, destination)}
          {offset > 0 && (
            <sup className="ml-0.5 text-xs font-medium text-amber-700" title="Ielido nākamajā dienā">
              +{offset}
            </sup>
          )}
        </div>
        <div className="text-sm text-zinc-500">
          <span className="font-medium text-zinc-700">{destination}</span> {airportCity(destination)}
        </div>
      </div>
    </div>
  );
}
