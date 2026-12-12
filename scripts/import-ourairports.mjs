// Reisu tīkls no Rīgas ar reālām lidostām no OurAirports (https://ourairports.com, public domain).
//
// No OurAirports tiek ņemts: lidostas nosaukums, valsts un koordinātas.
// No tām tiek aprēķināts: attālums → lidojuma ilgums, lidmašīnas tips un bāzes cena.
// Galamērķu saraksts ir tipiski Rīgas lidostas galamērķi; izlidošanas laiki un dienas ir ģenerēti.
// Atpakaļreiss izlido no galamērķa ~50 min pēc ielidošanas (vietējā laikā).
//
// Lietošana:
//   npm run import:airports                          # kopsavilkums, datubāze netiek mainīta
//   npm run import:airports -- --check               # izmēģina ierakstīšanu transakcijā un atceļ
//   npm run import:airports -- --apply               # ieraksta datubāzē
//   ... --delete-bookings                            # atļauj izdzēst esošās rezervācijas (vajag, ja tādas ir)
//   ... --refresh                                    # lejupielādē OurAirports datus no jauna

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { writeNetwork } from "./lib/network.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const APPLY = flag("apply");
const CHECK = flag("check");
const DELETE_BOOKINGS = flag("delete-bookings");
const REFRESH = flag("refresh");

const HUB = { code: "RIX", city: "Rīga", tz: "Europe/Riga" };

// Galamērķi: IATA, pilsēta latviski, laika josla, reisi nedēļā (14 = divreiz dienā).
const DESTINATIONS = [
  ["AMS", "Amsterdama", "Europe/Amsterdam", 14],
  ["ARN", "Stokholma", "Europe/Stockholm", 14],
  ["ATH", "Atēnas", "Europe/Athens", 3],
  ["BCN", "Barselona", "Europe/Madrid", 3],
  ["BER", "Berlīne", "Europe/Berlin", 7],
  ["BRU", "Brisele", "Europe/Brussels", 7],
  ["CDG", "Parīze", "Europe/Paris", 7],
  ["CPH", "Kopenhāgena", "Europe/Copenhagen", 14],
  ["DUB", "Dublina", "Europe/Dublin", 4],
  ["DXB", "Dubaija", "Asia/Dubai", 3],
  ["EVN", "Erevāna", "Asia/Yerevan", 2],
  ["FCO", "Roma", "Europe/Rome", 4],
  ["FRA", "Frankfurte", "Europe/Berlin", 7],
  ["HEL", "Helsinki", "Europe/Helsinki", 14],
  ["LGW", "Londona", "Europe/London", 14],
  ["LIS", "Lisabona", "Europe/Lisbon", 2],
  ["MUC", "Minhene", "Europe/Berlin", 7],
  ["MXP", "Milāna", "Europe/Rome", 3],
  ["OSL", "Oslo", "Europe/Oslo", 7],
  ["PRG", "Prāga", "Europe/Prague", 4],
  ["TBS", "Tbilisi", "Asia/Tbilisi", 4],
  ["TLL", "Tallina", "Europe/Tallinn", 14],
  ["TLV", "Telaviva", "Asia/Jerusalem", 3],
  ["VIE", "Vīne", "Europe/Vienna", 7],
  ["VNO", "Viļņa", "Europe/Vilnius", 14],
  ["WAW", "Varšava", "Europe/Warsaw", 7],
  ["ZRH", "Cīrihe", "Europe/Zurich", 5],
];

// Kurās nedēļas dienās lido (1 = pirmdiena), pēc reisu skaita nedēļā.
const DAYS_BY_FREQUENCY = { 2: [3, 7], 3: [2, 4, 6], 4: [1, 3, 5, 7], 5: [1, 2, 3, 4, 5], 7: [1, 2, 3, 4, 5, 6, 7] };

// Lidmašīnu modeļi (tādi paši kā demonstrācijas datos).
const MODELS = {
  short: { name: "ATR 72-600", layout: "AC-DF", rows: 18, businessRows: 0 }, // līdz 600 km
  medium: { name: "Airbus A220-300", layout: "AC-DEF", rows: 25, businessRows: 3 }, // līdz 2300 km
  long: { name: "Boeing 737-800", layout: "ABC-DEF", rows: 30, businessRows: 4 },
};

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

// ── 1. OurAirports dati ──────────────────────────────────────────────────────
const CSV_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const CSV_CACHE = new URL("../db/import/ourairports-airports.csv", import.meta.url);

async function loadAirportsCsv() {
  if (!REFRESH && existsSync(CSV_CACHE)) return readFile(CSV_CACHE, "utf8");
  console.log(`Lejupielādēju ${CSV_URL} …`);
  const res = await fetch(CSV_URL);
  if (!res.ok) fail(`Neizdevās lejupielādēt OurAirports datus (${res.status}).`);
  const text = await res.text();
  await mkdir(new URL("../db/import/", import.meta.url), { recursive: true });
  await writeFile(CSV_CACHE, text);
  console.log(`✓ Saglabāts db/import/ourairports-airports.csv (${(text.length / 1e6).toFixed(1)} MB)`);
  return text;
}

/** Vienkāršs CSV parsētājs (OurAirports laukus liek pēdiņās; pēdiņas iekšā dubultotas). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...data] = rows;
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

// ── 2. Aprēķini ──────────────────────────────────────────────────────────────
/** Lielā loka attālums kilometros. */
function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const round5 = (n) => Math.round(n / 5) * 5;
/** Lidojuma ilgums: ~35 min uz pacelšanos/nosēšanos + 750 km/h. */
const blockMinutes = (km) => round5(35 + (km / 750) * 60);
const basePrice = (km) => round5(29 + km * 0.055);
const modelFor = (km) => (km < 600 ? MODELS.short : km < 2300 ? MODELS.medium : MODELS.long);

/** Laika joslas nobīde minūtēs konkrētā brīdī, piem. Europe/Riga ziemā = 120. */
function tzOffsetMinutes(tz, instant) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(new Date(instant))
    .find((p) => p.type === "timeZoneName").value; // "GMT+02:00"
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
}

/** Vietējais laiks laika joslā → UTC milisekundes. */
function zonedToUtc(date, time, tz) {
  const naive = Date.parse(`${date}T${time}:00Z`);
  let utc = naive - tzOffsetMinutes(tz, naive) * 60_000;
  utc = naive - tzOffsetMinutes(tz, utc) * 60_000; // precizē ap vasaras laika maiņu
  return utc;
}

/** UTC → { date: "YYYY-MM-DD", time: "HH:MM" } laika joslā. */
function utcToZoned(utc, tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(utc))
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

const hhmm = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// ── 3. Tīkla izveide ─────────────────────────────────────────────────────────
const countryLv = new Intl.DisplayNames(["lv"], { type: "region" });

function buildNetwork(airportRows) {
  const byIata = new Map(airportRows.filter((a) => a.iata_code).map((a) => [a.iata_code, a]));
  const toAirport = (code, city, tz) => {
    const a = byIata.get(code);
    if (!a) fail(`OurAirports datos nav lidostas ${code}.`);
    return {
      code,
      name: a.name,
      city,
      country: countryLv.of(a.iso_country) ?? a.iso_country,
      tz,
      lat: Number(a.latitude_deg),
      lon: Number(a.longitude_deg),
    };
  };

  const hub = toAirport(HUB.code, HUB.city, HUB.tz);
  const airports = [hub];
  const routes = [];
  const schedules = [];

  // Atsauces datums laiku pārrēķinam starp laika joslām (nākamā trešdiena).
  const ref = new Date();
  ref.setUTCDate(ref.getUTCDate() + ((3 - ref.getUTCDay() + 7) % 7 || 7));
  const refDate = ref.toISOString().slice(0, 10);

  DESTINATIONS.forEach(([code, city, tz, perWeek], i) => {
    const dest = toAirport(code, city, tz);
    airports.push(dest);
    const km = distanceKm(hub, dest);
    const minutes = blockMinutes(km);
    const model = modelFor(km);
    const price = basePrice(km);
    const sourceRef = `OurAirports: ${dest.name}, ${Math.round(km)} km`;

    routes.push(
      { flight_no: `VL${101 + i * 2}`, origin: hub.code, destination: code, duration: minutes, base_price: price, source_ref: sourceRef },
      { flight_no: `VL${102 + i * 2}`, origin: code, destination: hub.code, duration: minutes, base_price: price, source_ref: sourceRef },
    );

    // Izlidošanas no Rīgas: rīta vilnis 06:00–09:45, divreiz dienā vēl vakara vilnis 16:30–19:00.
    const waves = perWeek >= 14 ? [6 * 60 + (i * 15) % 240, 16 * 60 + 30 + (i * 10) % 150] : [6 * 60 + (i * 15) % 240];
    const days = DAYS_BY_FREQUENCY[Math.min(perWeek, 7)];

    for (const wave of waves) {
      const outTime = hhmm(wave);
      schedules.push({ origin: hub.code, destination: code, time: outTime, days, aircraft: model });

      // Atpakaļ: ielidošana galamērķī + 50 min apgrozījums, galamērķa vietējā laikā.
      const departUtc = zonedToUtc(refDate, outTime, hub.tz);
      const back = utcToZoned(departUtc + (minutes + 50) * 60_000, dest.tz);
      const dayShift = Math.round((Date.parse(back.date) - Date.parse(refDate)) / 86_400_000);
      const backDays = days.map((d) => ((d - 1 + dayShift) % 7) + 1);
      schedules.push({ origin: code, destination: hub.code, time: back.time, days: backDays, aircraft: model });
    }
  });

  return { airports, routes, schedules, models: Object.values(MODELS) };
}

// ── Palaišana ────────────────────────────────────────────────────────────────
const rows = parseCsv(await loadAirportsCsv());
const data = buildNetwork(rows);

console.log(`
Kopsavilkums:
  OurAirports lidostas failā: ${rows.length}
  galamērķi no Rīgas: ${DESTINATIONS.length}   reisi: ${data.routes.length}   laika tabulas ieraksti: ${data.schedules.length}
`);
console.log("  Reiss  Maršruts                    Attālums  Ilgums     Cena  Lidmašīna        Laiks (vietējais)");
for (const r of data.routes.filter((r) => r.origin === HUB.code)) {
  const dest = data.airports.find((a) => a.code === r.destination);
  const km = r.source_ref.match(/(\d+) km/)[1];
  const out = data.schedules.filter((s) => s.origin === HUB.code && s.destination === r.destination);
  const back = data.schedules.filter((s) => s.destination === HUB.code && s.origin === r.destination);
  console.log(
    `  ${r.flight_no}  ${`Rīga → ${dest.city}`.padEnd(26)}  ${km.padStart(5)} km  ${`${Math.floor(r.duration / 60)} h ${String(r.duration % 60).padStart(2, "0")}`.padEnd(9)}  ${String(r.base_price).padStart(3)} €  ${out[0].aircraft.name.padEnd(15)}  ${out.map((s) => s.time).join(", ")} → atpakaļ ${back.map((s) => s.time).join(", ")}`,
  );
}

if (APPLY || CHECK) await writeNetwork(data, { rollback: CHECK && !APPLY, deleteBookings: DELETE_BOOKINGS });
else console.log("\nDatubāze nav mainīta. Lai ierakstītu, pievieno --apply (vai --check, lai tikai izmēģinātu).");
