// Izveido tabulas, ieliek demo datus (tikai tukšā datubāzē) un ģenerē lidojumus 60 dienām.
// Palaišana: npm run db:setup   (nolasa .env.local)
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { GENERATE_SQL } from "../src/lib/sync/generate-sql.mjs";

const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
if (!raw) {
  console.error("Nav POSTGRES_URL_NON_POOLING / POSTGRES_URL. Palaid: vercel env pull .env.local");
  process.exit(1);
}
const url = new URL(raw);
url.searchParams.delete("supa");

const sql = postgres(url.toString(), { prepare: false, max: 1, onnotice: () => {} });

try {
  for (const file of ["db/schema.sql", "db/seed.sql"]) {
    const text = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    await sql.unsafe(text).simple();
    console.log(`✓ ${file}`);
  }
  await sql.unsafe(GENERATE_SQL).simple();
  console.log("✓ lidojumi un cenas 60 dienām (src/lib/sync/generate-sql.mjs)");
  const [counts] = await sql`
    select
      (select count(*) from airports)::int  as airports,
      (select count(*) from aircraft)::int  as aircraft,
      (select count(*) from routes)::int    as routes,
      (select count(*) from schedules)::int as schedules,
      (select count(*) from flights)::int   as flights,
      (select count(*) from fares)::int     as fares,
      (select count(*) from bookings)::int  as bookings,
      (select count(*) from tickets)::int   as tickets
  `;
  console.log("Datubāzē:", counts);
} catch (err) {
  console.error("Kļūda:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
