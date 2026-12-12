import { sql } from "@/lib/db";
import { runSync } from "@/lib/sync/run.mjs";

// AeroDataBox bezmaksas plānā 14 pieprasījumi × ~1,1 s; OurAirports ~3 s.
export const maxDuration = 60;

/** Poga "Sinhronizēt" lapas apakšā. Rezervācijas netiek dzēstas; starp sinhronizācijām ir pauze. */
export async function POST() {
  const result = await runSync(sql, { respectCooldown: true });
  return Response.json(
    { ok: result.ok, source: result.source, message: result.message, error: result.error, stats: result.stats },
    { status: result.ok ? 200 : 409 },
  );
}
