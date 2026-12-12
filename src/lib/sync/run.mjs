// Sinhronizācijas palaišana: izvēlas avotu, ielādē datus, ieraksta tīklu un pieraksta rezultātu sync_runs.
// Izmanto gan poga lapas apakšā (/api/sync), gan `npm run sync`.
//
// Avots:
//  - "aerodatabox": reālais Rīgas lidostas lidojumu saraksts (vajag AERODATABOX_API_KEY);
//  - "ourairports": reālas lidostas, aprēķināti ilgumi un ģenerēta laika tabula (atslēga nav vajadzīga);
//  - "auto" (noklusējums): AeroDataBox, ja ir atslēga, citādi OurAirports.

import { applyNetwork } from "./network.mjs";
import { loadOurAirports } from "./ourairports.mjs";
import { loadAerodatabox } from "./aerodatabox.mjs";

/** Cik ilgi pēc veiksmīgas sinhronizācijas poga atkal ir pieejama. */
export const COOLDOWN_SECONDS = 60;

export function resolveSource(source = "auto", env = process.env) {
  if (source === "auto") return env.AERODATABOX_API_KEY ? "aerodatabox" : "ourairports";
  if (source !== "aerodatabox" && source !== "ourairports") throw new Error(`Nezināms avots "${source}".`);
  return source;
}

/**
 * @param {import("postgres").Sql} sql
 * @param {{ source?: string, dryRun?: boolean, respectCooldown?: boolean, env?: Record<string, string | undefined>,
 *           csv?: string, flights?: any[], log?: (msg: string) => void }} [options]
 */
export async function runSync(sql, options = {}) {
  const { dryRun = false, respectCooldown = false, env = process.env, log = () => {} } = options;
  const source = resolveSource(options.source, env);

  if (respectCooldown) {
    const [recent] = await sql`
      select status, extract(epoch from now() - coalesce(finished_at, started_at))::int as ago
        from sync_runs
       where status = 'running' and started_at > now() - interval '5 minutes'
          or status = 'success' and finished_at > now() - make_interval(secs => ${COOLDOWN_SECONDS})
       order by started_at desc limit 1
    `;
    if (recent?.status === "running") return { ok: false, source, error: "Sinhronizācija jau notiek. Pamēģini pēc brīža." };
    if (recent) {
      const wait = Math.max(1, COOLDOWN_SECONDS - recent.ago);
      return { ok: false, source, error: `Dati tikko atjaunināti. Nākamā sinhronizācija iespējama pēc ${wait} s.` };
    }
  }

  const [run] = dryRun ? [{ id: null }] : await sql`insert into sync_runs (source) values (${source}) returning id`;
  const startedAt = Date.now();
  try {
    const loaded =
      source === "aerodatabox"
        ? await loadAerodatabox({
            key: env.AERODATABOX_API_KEY,
            provider: env.AERODATABOX_PROVIDER,
            airport: env.AERODATABOX_AIRPORT || "RIX",
            days: Number(env.AERODATABOX_DAYS) || 7,
            flights: options.flights,
            log,
          })
        : await loadOurAirports({ csv: options.csv });

    const stats = { ...(await applyNetwork(sql, loaded.network, { dryRun })), ...loaded.meta, seconds: Math.round((Date.now() - startedAt) / 100) / 10 };
    const message = summary(stats);
    if (run.id) {
      await sql`
        update sync_runs set status = 'success', finished_at = now(), message = ${message}, stats = ${sql.json(stats)}
         where id = ${run.id}
      `;
    }
    return { ok: true, source, message, stats, network: loaded.network, raw: loaded.raw };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    if (run.id) {
      await sql`update sync_runs set status = 'error', finished_at = now(), message = ${error} where id = ${run.id}`.catch(() => {});
    }
    return { ok: false, source, error };
  }
}

function summary(s) {
  const parts = [`${s.routes} reisi`, `${s.futureFlights} nākotnes lidojumi`];
  if (s.routesAdded) parts.push(`+${s.routesAdded} jauni reisi`);
  if (s.routesRemoved) parts.push(`−${s.routesRemoved} reisi vairs nelido`);
  if (s.flightsWithBookingsKept) parts.push(`${s.flightsWithBookingsKept} lidojumi ar rezervācijām saglabāti`);
  return parts.join(" · ");
}
