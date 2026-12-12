import { LONG_LAYOVER_MINUTES } from "@/lib/booking-rules";
import { formatMinutes } from "@/lib/format";

/** Pārsēšanās josla starp lidojumiem; ilgākai par 6 h ar brīdinājumu. */
export function LayoverNote({ city, code, minutes }: { city: string; code: string; minutes: number }) {
  const long = minutes > LONG_LAYOVER_MINUTES;
  return (
    <div
      role={long ? "note" : undefined}
      className={`flex items-start gap-3 rounded-lg px-4 py-2.5 text-sm ${long ? "bg-danger-soft text-danger" : "bg-amber-soft text-amber-ink"}`}
    >
      {long ? <LayoverWarningIcon className="mt-0.5 size-4 shrink-0" /> : <ClockIcon />}
      <div>
        <p>
          Pārsēšanās {city} ({code}): <strong className="font-semibold">{formatMinutes(minutes)}</strong>
        </p>
        {long && (
          <p className="mt-0.5 text-ink-2">
            Ilga pārsēšanās. Pārliecinies, ka tev der gaidīt lidostā tik ilgi.
          </p>
        )}
      </div>
    </div>
  );
}

export function LayoverWarningIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 3 2.5 16.5h15L10 3z" />
      <path d="M10 8.5v3.5M10 14.5v.01" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.5 2" />
    </svg>
  );
}
