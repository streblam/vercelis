// Datu sinhronizācija no termināļa (tas pats, ko dara poga lapas apakšā).
//
//   npm run sync                         # AeroDataBox, ja .env.local ir AERODATABOX_API_KEY, citādi OurAirports
//   npm run sync -- --source ourairports # konkrēts avots (ourairports | aerodatabox)
//   npm run sync -- --check              # izmēģina transakcijā un atceļ, datubāze netiek mainīta
//   npm run sync -- --cache              # izmanto lejupielādētos datus no db/import/ (API netiek saukts)
//
// Rezervācijas netiek dzēstas: lidojumi, kuros ir biļetes, paliek.

import postgres from "postgres";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolveSource, runSync } from "../src/lib/sync/run.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const source = resolveSource(option("source", "auto"));
const dryRun = flag("check");
const useCache = flag("cache");
const cacheDir = new URL("../db/import/", import.meta.url);
const cacheFile = new URL(source === "ourairports" ? "ourairports-airports.csv" : "aerodatabox-RIX.json", cacheDir);

const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
if (!raw) {
  console.error("✗ Nav POSTGRES_URL_NON_POOLING / POSTGRES_URL. Palaid: vercel env pull .env.local");
  process.exit(1);
}
const url = new URL(raw);
url.searchParams.delete("supa");
const sql = postgres(url.toString(), { prepare: false, max: 1, onnotice: () => {} });

let cached = {};
if (useCache) {
  if (!existsSync(cacheFile)) {
    console.error(`✗ Nav keša faila ${cacheFile.pathname.split("/vercelis/")[1]}. Palaid bez --cache.`);
    process.exit(1);
  }
  const text = await readFile(cacheFile, "utf8");
  cached = source === "ourairports" ? { csv: text } : { flights: JSON.parse(text).flights };
}

console.log(`Sinhronizēju no ${source === "aerodatabox" ? "AeroDataBox" : "OurAirports"}${dryRun ? " (pārbaude, bez izmaiņām)" : ""}…`);
const result = await runSync(sql, { source, dryRun, log: (m) => console.log(m), ...cached });
await sql.end();

if (!result.ok) {
  console.error(`✗ ${result.error}`);
  process.exit(1);
}

// Kešs atkārtotai palaišanai (db/import/ nav git repozitorijā).
if (!useCache) {
  await mkdir(cacheDir, { recursive: true });
  if (source === "aerodatabox") {
    await writeFile(cacheFile, JSON.stringify({ fetchedAt: new Date().toISOString(), flights: result.raw }, null, 2));
  }
}

console.log(`✓ ${dryRun ? "Pārbaude izdevās (izmaiņas atceltas)" : "Sinhronizēts"}: ${result.message}`);
console.log(result.stats);
