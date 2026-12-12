// Reisu tīkla ierakstīšana datubāzē: kopīga OurAirports un AeroDataBox sinhronizācijai.
//
// network = {
//   airports:  [{ code, name, city, country, tz }],
//   models:    [{ name, layout, rows, businessRows }],
//   routes:    [{ flight_no, origin, destination, duration /* min */, base_price, source_ref }],
//   schedules: [{ origin, destination, time /* "HH:MM" vietējā laikā */, days /* 1..7 */, aircraft: { name } }],
// }
//
// Sinhronizācija NEDZĒŠ rezervācijas:
//  - maršruts tiek atpazīts pēc lidostu pāra, tāpēc esošie reisi saglabā savu numuru;
//  - laika tabula tiek aizvietota, nākotnes lidojumi bez biļetēm tiek ģenerēti no jauna;
//  - lidojumi, kuros ir biļetes, paliek (pasažieru rezervācijas strādā arī tad, ja reiss vairs nelido);
//  - pagātnes lidojumi paliek vēsturei.
// Viss notiek vienā transakcijā: kļūdas gadījumā datubāze netiek mainīta.

import { GENERATE_SQL } from "./generate-sql.mjs";

const ROLLBACK = Symbol("rollback");

/**
 * @param {import("postgres").Sql} sql
 * @param {{ airports: any[], models: any[], routes: any[], schedules: any[] }} network
 * @param {{ dryRun?: boolean }} [options]
 */
export async function applyNetwork(sql, network, { dryRun = false } = {}) {
  if (network.routes.length === 0) throw new Error("Avots neatgrieza nevienu reisu, datubāze netika mainīta.");
  let stats;
  try {
    await sql.begin(async (tx) => {
      // Vienlaikus drīkst notikt tikai viena sinhronizācija.
      const [{ locked }] = await tx`select pg_try_advisory_xact_lock(814201) as locked`;
      if (!locked) throw new Error("Sinhronizācija jau notiek. Pamēģini pēc brīža.");

      const before = await counts(tx);

      // ── Lidostas ──
      await tx`
        insert into airports (code, name, city, country, tz)
        select code, name, city, country, tz
          from jsonb_to_recordset(${tx.json(network.airports)})
            as x(code text, name text, city text, country text, tz text)
        on conflict (code) do update
          set name = excluded.name, city = excluded.city, country = excluded.country, tz = excluded.tz
      `;

      // ── Lidmašīnu modeļi un pa vienai lidmašīnai katram ──
      const aircraftIds = new Map();
      for (const m of network.models) {
        const [old] = await tx`select id, layout, rows, business_rows from aircraft_models where name = ${m.name}`;
        const [model] = await tx`
          insert into aircraft_models (name, layout, rows, business_rows)
          values (${m.name}, ${m.layout}, ${m.rows}, ${m.businessRows})
          on conflict (name) do update
            set layout = excluded.layout, rows = excluded.rows, business_rows = excluded.business_rows
          returning id
        `;
        // Mainījies izkārtojums: sēdvietas ģenerē no jauna (GENERATE_SQL).
        if (old && (old.layout !== m.layout || old.rows !== m.rows || old.business_rows !== m.businessRows)) {
          await tx`delete from aircraft_seats where model_id = ${model.id}`;
        }
        let [plane] = await tx`select id from aircraft where model_id = ${model.id} order by id limit 1`;
        if (!plane) {
          const registration = await freeRegistration(tx);
          [plane] = await tx`insert into aircraft (registration, model_id) values (${registration}, ${model.id}) returning id`;
        }
        aircraftIds.set(m.name, plane.id);
      }

      // ── Laika tabula ārā; nākotnes lidojumi bez biļetēm ārā (cenas tiek dzēstas kaskādē) ──
      await tx`delete from schedules`;
      const pairs = network.routes.map((r) => `${r.origin}-${r.destination}`);
      const removed = await tx`
        delete from flights f
         using routes r
         where r.id = f.route_id
           and not exists (select 1 from tickets t where t.flight_id = f.id)
           and (f.departs_at > now() or not (r.origin || '-' || r.destination = any (${pairs}::text[])))
        returning f.id
      `;

      // ── Maršruti: esošie tiek atjaunināti (numurs paliek), jaunie pievienoti ──
      const existing = new Map(
        (await tx`select id, origin, destination from routes`).map((r) => [`${r.origin}-${r.destination}`, r.id]),
      );
      const routeIds = new Map();
      const updates = [];
      let added = 0;
      for (const r of network.routes) {
        const key = `${r.origin}-${r.destination}`;
        if (existing.has(key)) {
          routeIds.set(key, existing.get(key));
          updates.push({ id: existing.get(key), minutes: r.duration, price: r.base_price, ref: r.source_ref ?? null });
        } else {
          const flightNo = await freeFlightNo(tx, r.flight_no);
          const [route] = await tx`
            insert into routes (flight_no, origin, destination, duration, base_price_eur, source_ref)
            values (${flightNo}, ${r.origin}, ${r.destination}, make_interval(mins => ${r.duration}), ${r.base_price}, ${r.source_ref})
            returning id
          `;
          routeIds.set(key, route.id);
          added++;
        }
      }
      if (updates.length) {
        await tx`
          update routes r
             set duration = make_interval(mins => x.minutes), base_price_eur = x.price, source_ref = x.ref
            from jsonb_to_recordset(${tx.json(updates)}) as x(id int, minutes int, price numeric, ref text)
           where r.id = x.id
        `;
      }

      const scheduleRows = network.schedules.map((s) => ({
        route_id: routeIds.get(`${s.origin}-${s.destination}`),
        time: s.time,
        days: [...s.days].sort(),
        aircraft_id: aircraftIds.get(s.aircraft.name),
      }));
      await tx`
        insert into schedules (route_id, departure_time, days_of_week, aircraft_id, valid_from, valid_to)
        select route_id, time::time, days, aircraft_id, current_date, current_date + 120
          from jsonb_to_recordset(${tx.json(scheduleRows)}) as x(route_id int, time text, days int[], aircraft_id int)
      `;

      // ── Sakopšana: maršruti, lidmašīnas un lidostas, kas vairs nav vajadzīgas ──
      const droppedRoutes = await tx`
        delete from routes r
         where not (r.id = any (${[...routeIds.values()]}::int[]))
           and not exists (select 1 from flights f where f.route_id = r.id)
        returning r.id
      `;
      await tx`
        delete from aircraft a
         where not exists (select 1 from schedules s where s.aircraft_id = a.id)
           and not exists (select 1 from flights f where f.aircraft_id = a.id)
      `;
      await tx`
        delete from airports a
         where not exists (select 1 from routes r where r.origin = a.code or r.destination = a.code)
      `;

      // ── Lidojumi un cenas no jaunās laika tabulas ──
      await tx.unsafe(GENERATE_SQL).simple();

      const after = await counts(tx);
      const [{ kept }] = await tx`
        select count(distinct f.id)::int as kept
          from flights f join tickets t on t.flight_id = f.id and t.status = 'active'
         where f.departs_at > now()
      `;
      stats = {
        airports: after.airports,
        routes: after.routes,
        routesAdded: added,
        routesRemoved: droppedRoutes.length,
        schedules: after.schedules,
        futureFlights: after.future_flights,
        flightsAdded: Math.max(0, after.flights - before.flights + removed.length),
        flightsRemoved: removed.length,
        flightsWithBookingsKept: kept,
      };
      if (dryRun) throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
  return stats;
}

async function counts(tx) {
  const [c] = await tx`
    select (select count(*) from airports)::int  as airports,
           (select count(*) from routes)::int    as routes,
           (select count(*) from schedules)::int as schedules,
           (select count(*) from flights)::int   as flights,
           (select count(*) from flights where departs_at > now())::int as future_flights
  `;
  return c;
}

/** Brīvs izdomātas lidmašīnas reģistrācijas numurs: YL-VAA, YL-VAB, … */
async function freeRegistration(tx) {
  const taken = new Set((await tx`select registration from aircraft`).map((r) => r.registration));
  for (let i = 0; i < 26 * 26; i++) {
    const reg = `YL-V${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
    if (!taken.has(reg)) return reg;
  }
  throw new Error("Beigušies lidmašīnu reģistrācijas numuri.");
}

/** Vēlamais reisa numurs, ja tas ir brīvs; citādi nākamais brīvais VLxxx. */
async function freeFlightNo(tx, preferred) {
  const taken = new Set((await tx`select flight_no from routes`).map((r) => r.flight_no));
  if (preferred && !taken.has(preferred)) return preferred;
  for (let n = 101; n < 10000; n++) if (!taken.has(`VL${n}`)) return `VL${n}`;
  throw new Error("Beigušies reisu numuri.");
}
