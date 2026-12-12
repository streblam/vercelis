// Izveido tabulas un ieliek testa datus.
// Palaišana: npm run db:setup   (nolasa .env.local)
import postgres from "postgres";
import { readFile } from "node:fs/promises";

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
  const [counts] = await sql`
    select
      (select count(*) from flights)::int  as flights,
      (select count(*) from seats)::int    as seats,
      (select count(*) from bookings)::int as bookings
  `;
  console.log("Datubāzē:", counts);
} catch (err) {
  console.error("Kļūda:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
