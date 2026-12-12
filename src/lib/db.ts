import "server-only";
import postgres from "postgres";

// Vercel + Supabase integrācija savienojuma adresei pievieno parametru `supa=...`.
// postgres.js nezināmus parametrus sūta serverim, un serveris tos noraida, tāpēc to izņemam.
function connectionUrl(raw: string | undefined): string {
  if (!raw) throw new Error("Nav iestatīts POSTGRES_URL (palaid `vercel env pull .env.local`).");
  const url = new URL(raw);
  url.searchParams.delete("supa");
  return url.toString();
}

// Izstrādes laikā Next.js pārlādē moduļus, tāpēc savienojumu grupu (pool)
// glabājam globāli, lai pēc katras izmaiņas netiktu atvērta jauna.
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export const sql =
  globalForDb.sql ??
  postgres(connectionUrl(process.env.POSTGRES_URL), {
    // POSTGRES_URL ved uz Supabase pooler (transaction mode), kas neatbalsta prepared statements.
    prepare: false,
    max: 5,
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
