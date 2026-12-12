import { FLIGHT_STATUS_LABEL } from "@/lib/format";
import type { FlightStatus } from "@/lib/flights";

const LOOK: Record<FlightStatus, string> = {
  scheduled: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  delayed: "bg-amber-50 text-amber-800 ring-amber-200",
  cancelled: "bg-red-50 text-red-800 ring-red-200",
};

export function StatusBadge({ status }: { status: FlightStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${LOOK[status]}`}>
      {FLIGHT_STATUS_LABEL[status]}
    </span>
  );
}
