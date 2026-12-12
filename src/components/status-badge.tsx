import { FLIGHT_STATUS_LABEL } from "@/lib/format";
import type { FlightStatus } from "@/lib/flights";

const LOOK: Record<FlightStatus, string> = {
  scheduled: "bg-ok-soft text-ok",
  delayed: "bg-amber-soft text-amber-ink",
  cancelled: "bg-danger-soft text-danger",
};

export function StatusBadge({ status }: { status: FlightStatus }) {
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ${LOOK[status]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {FLIGHT_STATUS_LABEL[status]}
    </span>
  );
}
