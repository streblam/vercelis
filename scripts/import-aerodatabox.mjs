// Reālo lidojumu saraksta imports no AeroDataBox (https://aerodatabox.com) uz mūsu datubāzi.
//
// Skripts paņem vienas lidostas (pēc noklusējuma RIX) reālos izlidojošos un ielidojošos reisus
// vairākām dienām, no tiem izveido "VL Air" reisus (routes), laika tabulu (schedules),
// lidmašīnu modeļus un lidostas, un tad ģenerē konkrētus lidojumus un cenas (db/generate.sql).
// Reālo aviokompāniju nosaukumi un reisu numuri lapā netiek rādīti: tie tiek saglabāti
// tikai kolonnā routes.source_ref atsaucei. Cenas tiek aprēķinātas (reālu cenu avota nav).
//
// Lietošana:
//   npm run import:flights                       # ielādē no API, saglabā kešu, parāda kopsavilkumu (DB nemaina)
//   npm run import:flights -- --apply            # ... un ieraksta datubāzē
//   npm run import:flights -- --from-cache       # izmanto iepriekš saglabātos datus (API netiek saukts)
//   npm run import:flights -- --check            # izmēģina ierakstīšanu transakcijā un atceļ (DB nemaina)
//
// Citas opcijas:
//   --airport RIX          lidostas IATA kods
//   --days 7               cik dienas paņemt (katra diena = 2 pieprasījumi × 2 vienības)
//   --delete-bookings      atļauj izdzēst esošās rezervācijas, biļetes un maksājumus (vajag, ja tādas ir)
//
// Vides mainīgie (.env.local):
//   AERODATABOX_API_KEY    atslēga no API.market (vai RapidAPI)
//   AERODATABOX_PROVIDER   "apimarket" (noklusējums) vai "rapidapi"
//   POSTGRES_URL_NON_POOLING / POSTGRES_URL

import postgres from "postgres";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

// ── Argumenti ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const AIRPORT = option("airport", "RIX").toUpperCase();
const DAYS = Math.min(Math.max(parseInt(option("days", "7"), 10) || 7, 1), 14);
const APPLY = flag("apply");
const CHECK = flag("check");
const FROM_CACHE = flag("from-cache");
const DELETE_BOOKINGS = flag("delete-bookings");
const CACHE_FILE = new URL(`../db/import/aerodatabox-${AIRPORT}.json`, import.meta.url);

if (!/^[A-Z]{3}$/.test(AIRPORT)) fail("--airport jābūt 3 burtu IATA kodam, piem. RIX.");

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

// ── 1. Datu ielāde (API vai kešs) ────────────────────────────────────────────
const PROVIDERS = {
  apimarket: {
    base: "https://prod.api.market/api/v1/aedbx/aerodatabox",
    headers: (key) => ({ "x-api-market-key": key }),
  },
  rapidapi: {
    base: "https://aerodatabox.p.rapidapi.com",
    headers: (key) => ({ "X-RapidAPI-Key": key, "X-RapidAPI-Host": "aerodatabox.p.rapidapi.com" }),
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Datums YYYY-MM-DD lidostas laika joslā, pēc `offsetDays` dienām no šodienas. */
function localDate(tz, offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
}

async function fetchWindow(provider, key, from, to) {
  const query = new URLSearchParams({
    direction: "Both",
    withLeg: "true", // katram reisam abas lidostas un abi laiki
    withCancelled: "false",
    withCodeshared: "false", // bez dublikātiem ar citu aviokompāniju numuriem
    withCargo: "false",
    withPrivate: "false",
    withLocation: "false",
  });
  const url = `${provider.base}/flights/airports/iata/${AIRPORT}/${from}/${to}?${query}`;

  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { headers: { ...provider.headers(key), accept: "application/json" } });
    if (res.status === 204) return { departures: [], arrivals: [] }; // šajā logā reisu nav
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < 4) {
      console.log(`  … pārāk daudz pieprasījumu, gaidu ${attempt * 2} s`);
      await sleep(attempt * 2000);
      continue;
    }
    const body = (await res.text()).slice(0, 300);
    if (res.status === 401 || res.status === 403) {
      fail(`API atslēga netika pieņemta (${res.status}). Pārbaudi AERODATABOX_API_KEY un vai esi abonējis AeroDataBox plānu.\n  ${body}`);
    }
    fail(`API kļūda ${res.status} (${from} – ${to}): ${body}`);
  }
}

async function loadFromApi() {
  const key = process.env.AERODATABOX_API_KEY;
  if (!key) fail("Nav AERODATABOX_API_KEY. Ieliec to .env.local vai Vercel un palaid `vercel env pull .env.local`.");
  const providerName = (process.env.AERODATABOX_PROVIDER || "apimarket").toLowerCase();
  const provider = PROVIDERS[providerName];
  if (!provider) fail(`Nezināms AERODATABOX_PROVIDER "${providerName}" (der: apimarket, rapidapi).`);

  // Lidostas laika joslu vēl nezinām, tāpēc dienas skaitām pēc Rīgas laika (Eiropai pietiekami precīzi).
  const windows = [];
  for (let day = 1; day <= DAYS; day++) {
    const date = localDate("Europe/Riga", day); // sākam ar rītdienu: šodienas reisi daļēji jau notikuši
    windows.push([`${date}T00:00`, `${date}T11:59`], [`${date}T12:00`, `${date}T23:59`]);
  }
  console.log(`Ielādēju ${AIRPORT} reisus ${DAYS} dienām: ${windows.length} pieprasījumi (~${windows.length * 2} API vienības)…`);

  const flights = [];
  for (const [i, [from, to]] of windows.entries()) {
    const data = await fetchWindow(provider, key, from, to);
    const batch = [...(data.departures ?? []), ...(data.arrivals ?? [])];
    flights.push(...batch);
    console.log(`  ${i + 1}/${windows.length}  ${from} – ${to.slice(11)}  ${batch.length} reisi`);
    if (i < windows.length - 1) await sleep(1100); // bezmaksas plānā: 1 pieprasījums sekundē
  }

  // Kešs: atkārtotai palaišanai bez API vienību tērēšanas. db/import/ ir .gitignore,
  // jo AeroDataBox noteikumi neļauj datus tālāk izplatīt.
  await mkdir(new URL("../db/import/", import.meta.url), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify({ airport: AIRPORT, fetchedAt: new Date().toISOString(), days: DAYS, flights }, null, 2));
  console.log(`✓ Saglabāts kešs: db/import/aerodatabox-${AIRPORT}.json`);
  return flights;
}

async function loadFromCache() {
  if (!existsSync(CACHE_FILE)) fail(`Nav keša faila db/import/aerodatabox-${AIRPORT}.json. Palaid bez --from-cache.`);
  const cache = JSON.parse(await readFile(CACHE_FILE, "utf8"));
  console.log(`Izmantoju kešu no ${cache.fetchedAt} (${cache.flights.length} ieraksti, ${cache.days} dienas).`);
  return cache.flights;
}

// ── 2. Pārveidošana mūsu modelī ──────────────────────────────────────────────

// Zināmie lidmašīnu tipi: sēdvietu izkārtojums ("-" ir eja), rindas, biznesa klases rindas.
// Skaitļi ir tipiski, ne konkrētas aviokompānijas konfigurācija.
const AIRCRAFT_TYPES = [
  [/A220-100|BCS1/i, "Airbus A220-100", "AC-DEF", 22, 2],
  [/A220|BCS3|CS300/i, "Airbus A220-300", "AC-DEF", 25, 3],
  [/A319/i, "Airbus A319", "ABC-DEF", 24, 3],
  [/A321/i, "Airbus A321", "ABC-DEF", 36, 4],
  [/A320/i, "Airbus A320", "ABC-DEF", 30, 4],
  [/737 MAX 9|737-9/i, "Boeing 737 MAX 9", "ABC-DEF", 33, 4],
  [/737 MAX|737-8 MAX|B38M/i, "Boeing 737 MAX 8", "ABC-DEF", 32, 4],
  [/737-900/i, "Boeing 737-900", "ABC-DEF", 33, 4],
  [/737-700/i, "Boeing 737-700", "ABC-DEF", 24, 3],
  [/737/i, "Boeing 737-800", "ABC-DEF", 30, 4],
  [/787|777|A330|A350|767/i, "Platā korpusa lidmašīna", "AC-DEFG-HK", 40, 6],
  [/E19|Embraer 19|ERJ-19/i, "Embraer 195", "AC-DF", 28, 3],
  [/E17|Embraer 17|ERJ-17/i, "Embraer 175", "AC-DF", 20, 3],
  [/CRJ|Canadair/i, "Bombardier CRJ900", "AC-DF", 22, 0],
  [/Dash 8|DHC-8|Q400/i, "De Havilland Dash 8-400", "AC-DF", 19, 0],
  [/ATR 42|AT4/i, "ATR 42", "AC-DF", 12, 0],
  [/ATR|AT7/i, "ATR 72", "AC-DF", 18, 0],
  [/Saab/i, "Saab 340", "A-CD", 12, 0],
];
const DEFAULT_TYPE = ["Airbus A320", "ABC-DEF", 30, 4];

function aircraftType(model) {
  const hit = model && AIRCRAFT_TYPES.find(([re]) => re.test(model));
  const [name, layout, rows, businessRows] = hit ? hit.slice(1) : DEFAULT_TYPE;
  return { name, layout, rows, businessRows };
}

// Biežāko pilsētu latviskie nosaukumi; pārējās paliek, kā API tās nosauc.
const CITY_LV = {
  Riga: "Rīga", London: "Londona", Paris: "Parīze", Berlin: "Berlīne", Barcelona: "Barselona",
  Copenhagen: "Kopenhāgena", Stockholm: "Stokholma", Oslo: "Oslo", Vilnius: "Viļņa", Tallinn: "Tallina",
  Warsaw: "Varšava", Frankfurt: "Frankfurte", "Frankfurt-am-Main": "Frankfurte", Munich: "Minhene",
  Vienna: "Vīne", Prague: "Prāga", Rome: "Roma", Milan: "Milāna", Brussels: "Brisele",
  Amsterdam: "Amsterdama", Istanbul: "Stambula", Dublin: "Dublina", Zurich: "Cīrihe", Geneva: "Ženēva",
  Lisbon: "Lisabona", Athens: "Atēnas", Nice: "Nica", Venice: "Venēcija", Naples: "Neapole",
  Hamburg: "Hamburga", Dusseldorf: "Diseldorfa", Düsseldorf: "Diseldorfa", Budapest: "Budapešta",
  Kyiv: "Kijiva", Tbilisi: "Tbilisi", Yerevan: "Erevāna", Dubai: "Dubaija", Malaga: "Malaga",
  Seville: "Sevilja", Valencia: "Valensija", Madrid: "Madride", Bergen: "Bergena", Gothenburg: "Gēteborga",
};
const countryLv = new Intl.DisplayNames(["lv"], { type: "region" });

/** "2026-12-13 08:30+02:00" → { date: "2026-12-13", time: "08:30" } (lidostas vietējā laikā) */
function splitLocal(local) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(local ?? "");
  return m ? { date: m[1], time: m[2] } : null;
}
const parseUtc = (utc) => Date.parse(String(utc).replace(" ", "T"));
const isoDow = (date) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = pirmdiena

function transform(rawFlights) {
  const airports = new Map(); // IATA → { code, name, city, country, tz }
  const skipped = { noAirport: 0, noTime: 0, duplicate: 0 };
  const seen = new Set();
  const legs = [];

  const addAirport = (a) => {
    if (!a?.iata || !a.timeZone) return false;
    if (!airports.has(a.iata)) {
      const city = a.municipalityName || a.shortName || a.name;
      airports.set(a.iata, {
        code: a.iata,
        name: a.name,
        city: CITY_LV[city] ?? city,
        country: a.countryCode ? (countryLv.of(a.countryCode) ?? a.countryCode) : "",
        tz: a.timeZone,
      });
    }
    return true;
  };

  for (const f of rawFlights) {
    const dep = f.departure;
    const arr = f.arrival;
    if (!dep?.airport || !arr?.airport || !addAirport(dep.airport) || !addAirport(arr.airport)) {
      skipped.noAirport++;
      continue;
    }
    const depLocal = splitLocal(dep.scheduledTime?.local);
    const depUtc = parseUtc(dep.scheduledTime?.utc);
    const arrUtc = parseUtc(arr.scheduledTime?.utc);
    if (!depLocal || !Number.isFinite(depUtc) || !Number.isFinite(arrUtc) || arrUtc <= depUtc) {
      skipped.noTime++;
      continue;
    }
    const key = `${f.number}|${dep.scheduledTime.utc}`;
    if (seen.has(key)) {
      skipped.duplicate++;
      continue;
    }
    seen.add(key);
    legs.push({
      number: f.number.replace(/\s+/g, ""),
      airline: f.airline?.name ?? "",
      origin: dep.airport.iata,
      destination: arr.airport.iata,
      date: depLocal.date,
      time: depLocal.time,
      minutes: Math.round((arrUtc - depUtc) / 60_000),
      aircraft: aircraftType(f.aircraft?.model),
    });
  }

  // Laika tabula: viens ieraksts katram reālajam reisam un izlidošanas laikam; dienas = kurās tas lidoja.
  const schedules = new Map();
  for (const l of legs) {
    const key = `${l.number}|${l.origin}|${l.destination}|${l.time}`;
    const s = schedules.get(key) ?? { ...l, days: new Set() };
    s.days.add(isoDow(l.date));
    schedules.set(key, s);
  }

  // Reisi (maršruti): viens VL Air reiss katram virzienam. Numurs: VL1xx, turp nepāra, atpakaļ pāra.
  const routeMap = new Map();
  for (const s of schedules.values()) {
    const key = `${s.origin}-${s.destination}`;
    const r = routeMap.get(key) ?? { origin: s.origin, destination: s.destination, minutes: [], refs: new Set() };
    r.minutes.push(s.minutes);
    r.refs.add(`${s.number} ${s.airline}`.trim());
    routeMap.set(key, r);
  }
  const other = (r) => (r.origin === AIRPORT ? r.destination : r.origin);
  const pairs = [...new Set([...routeMap.values()].map(other))].sort();
  for (const r of routeMap.values()) {
    const i = pairs.indexOf(other(r));
    r.flight_no = `VL${100 + i * 2 + (r.origin === AIRPORT ? 1 : 2)}`;
    const sorted = [...r.minutes].sort((a, b) => a - b);
    r.duration = sorted[Math.floor(sorted.length / 2)]; // mediāna
    // Bāzes cena pēc ilguma: 35 € + ~0,45 €/min, noapaļota līdz 5 €.
    r.base_price = Math.round((35 + r.duration * 0.45) / 5) * 5;
    r.source_ref = [...r.refs].slice(0, 5).join(", ");
  }

  const models = new Map();
  for (const s of schedules.values()) models.set(s.aircraft.name, s.aircraft);

  return { airports: [...airports.values()], routes: [...routeMap.values()], schedules: [...schedules.values()], models: [...models.values()], skipped, legs: legs.length };
}

// ── 3. Ierakstīšana datubāzē ─────────────────────────────────────────────────
async function writeToDatabase(data, { rollback }) {
  const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
  if (!raw) fail("Nav POSTGRES_URL_NON_POOLING / POSTGRES_URL. Palaid: vercel env pull .env.local");
  const url = new URL(raw);
  url.searchParams.delete("supa");
  const sql = postgres(url.toString(), { prepare: false, max: 1, onnotice: () => {} });
  const ROLLBACK = Symbol("rollback");

  try {
    await sql.begin(async (tx) => {
      const [{ tickets }] = await tx`select count(*)::int as tickets from tickets`;
      if (tickets > 0 && !DELETE_BOOKINGS && !rollback) {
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
          on conflict (code) do update set tz = excluded.tz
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

      const generate = await readFile(new URL("../db/generate.sql", import.meta.url), "utf8");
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

// ── Palaišana ────────────────────────────────────────────────────────────────
const rawFlights = FROM_CACHE ? await loadFromCache() : await loadFromApi();
const data = transform(rawFlights);

const fromHub = data.routes.filter((r) => r.origin === AIRPORT).length;
console.log(`
Kopsavilkums (${AIRPORT}):
  reisi no API (bez dublikātiem): ${data.legs}   izlaisti: ${JSON.stringify(data.skipped)}
  lidostas: ${data.airports.length}
  VL Air reisi: ${data.routes.length} (${fromHub} no ${AIRPORT}, ${data.routes.length - fromHub} uz ${AIRPORT})
  laika tabulas ieraksti: ${data.schedules.length}
  lidmašīnu modeļi: ${data.models.map((m) => m.name).join(", ")}
Piemēri:`);
for (const r of data.routes.slice(0, 6)) {
  const a = (code) => data.airports.find((x) => x.code === code)?.city ?? code;
  console.log(`  ${r.flight_no}  ${a(r.origin)} → ${a(r.destination)}  ${Math.floor(r.duration / 60)} h ${r.duration % 60} min  ${r.base_price} €`);
}

if (data.routes.length === 0) fail("Nav neviena reisa, ko importēt.");
if (APPLY || CHECK) await writeToDatabase(data, { rollback: CHECK && !APPLY });
else console.log("\nDatubāze nav mainīta. Lai ierakstītu, pievieno --apply (vai --check, lai tikai izmēģinātu).");
