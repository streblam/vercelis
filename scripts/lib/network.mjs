// Kopīgā daļa reālo datu importiem (OurAirports, AeroDataBox): aizvieto reisu tīklu datubāzē.
//
// data = {
//   airports:  [{ code, name, city, country, tz }],
//   models:    [{ name, layout, rows, businessRows }],
//   routes:    [{ flight_no, origin, destination, duration /* min */, base_price, source_ref }],
//   schedules: [{ origin, destination, time /* "HH:MM" vietējā laikā */, days /* Set vai masīvs 1..7 */, aircraft: { name } }],
// }
//
// Viss notiek vienā transakcijā: vecie reisi, laika tabula, lidojumi un cenas tiek izdzēsti,
// jaunie ierakstīti, un tad db/generate.sql ģenerē lidojumus un cenas. Lietotāji un lidostas paliek.
// Ja datubāzē ir biļetes, to dzēšana jāatļauj ar deleteBookings (citādi kļūda, nekas netiek mainīts).

import postgres from "postgres";
import { readFile } from "node:fs/promises";

export async function writeNetwork(data, { rollback = false, deleteBookings = false } = {}) {
  const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
  if (!raw) throw new Error("Nav POSTGRES_URL_NON_POOLING / POSTGRES_URL. Palaid: vercel env pull .env.local");
  const url = new URL(raw);
  url.searchParams.delete("supa");
  const sql = postgres(url.toString(), { prepare: false, max: 1, onnotice: () => {} });
  const ROLLBACK = Symbol("rollback");

  try {
    await sql.begin(async (tx) => {
      const [{ tickets }] = await tx`select count(*)::int as tickets from tickets`;
      if (tickets > 0 && !deleteBookings && !rollback) {
        throw new Error(
          `Datubāzē ir ${tickets} biļetes. Imports aizvieto visus reisus un lidojumus, tāpēc rezervācijas jāizdzēš.\n` +
            "  Ja tas ir pieņemami (piem. tie ir testa dati), palaid vēlreiz ar --delete-bookings.",
        );
      }

      // Vecais tīkls ārā (lietotāji un lidostas paliek).
      await tx`delete from payments`;
      await tx`delete from tickets`;
      await tx`delete from bookings`;
      await tx`delete from fares`;
      await tx`delete from flights`;
      await tx`delete from schedules`;
      await tx`delete from routes`;
      await tx`delete from aircraft`;

      for (const a of data.airports) {
        await tx`
          insert into airports (code, name, city, country, tz)
          values (${a.code}, ${a.name}, ${a.city}, ${a.country}, ${a.tz})
          on conflict (code) do update
            set name = excluded.name, city = excluded.city, country = excluded.country, tz = excluded.tz
        `;
      }

      // Lidmašīnu modeļi un pa vienai izdomātai lidmašīnai katram (YL-VLA, YL-VLB, …).
      const aircraftIds = new Map();
      for (const [i, m] of data.models.entries()) {
        const [model] = await tx`
          insert into aircraft_models (name, layout, rows, business_rows)
          values (${m.name}, ${m.layout}, ${m.rows}, ${m.businessRows})
          on conflict (name) do update set layout = excluded.layout, rows = excluded.rows,
                                           business_rows = excluded.business_rows
          returning id
        `;
        // Ja modelim mainījies izkārtojums, sēdvietas ģenerē no jauna (db/generate.sql).
        await tx`delete from aircraft_seats where model_id = ${model.id}`;
        const reg = `YL-V${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
        const [plane] = await tx`insert into aircraft (registration, model_id) values (${reg}, ${model.id}) returning id`;
        aircraftIds.set(m.name, plane.id);
      }

      const routeIds = new Map();
      for (const r of data.routes) {
        const [route] = await tx`
          insert into routes (flight_no, origin, destination, duration, base_price_eur, source_ref)
          values (${r.flight_no}, ${r.origin}, ${r.destination}, ${`${r.duration} minutes`}::interval, ${r.base_price}, ${r.source_ref})
          returning id
        `;
        routeIds.set(`${r.origin}-${r.destination}`, route.id);
      }

      for (const s of data.schedules) {
        await tx`
          insert into schedules (route_id, departure_time, days_of_week, aircraft_id, valid_from, valid_to)
          values (${routeIds.get(`${s.origin}-${s.destination}`)}, ${s.time}::time, ${[...s.days].sort()}::int[],
                  ${aircraftIds.get(s.aircraft.name)}, current_date, current_date + 90)
        `;
      }

      // Lidostas, uz kurām vairs nav neviena reisa, izņemam (citādi tās paliek meklēšanas sarakstā).
      await tx`
        delete from airports a
         where not exists (select 1 from routes r where r.origin = a.code or r.destination = a.code)
      `;

      const generate = await readFile(new URL("../../db/generate.sql", import.meta.url), "utf8");
      await tx.unsafe(generate).simple();

      const [counts] = await tx`
        select (select count(*) from airports)::int  as airports,
               (select count(*) from routes)::int    as routes,
               (select count(*) from schedules)::int as schedules,
               (select count(*) from flights)::int   as flights,
               (select count(*) from fares)::int     as fares
      `;
      console.log("Datubāzē pēc importa:", counts);
      if (rollback) throw ROLLBACK;
    });
    console.log("✓ Imports ierakstīts datubāzē.");
  } catch (err) {
    if (err === ROLLBACK) console.log("✓ Pārbaude izdevās. Izmaiņas atceltas (--check), datubāze nav mainīta.");
    else {
      console.error(`✗ ${err.message}`);
      process.exitCode = 1;
    }
  } finally {
    await sql.end();
  }
}
