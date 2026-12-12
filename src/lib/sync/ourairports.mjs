// OurAirports avots (https://ourairports.com, public domain): reālas lidostas,
// no kuru koordinātām tiek aprēķināts attālums → lidojuma ilgums, lidmašīnas tips un bāzes cena.
// Galamērķi ir tipiski Rīgas lidostas galamērķi; izlidošanas laiki un dienas ir ģenerēti.
// Atpakaļreiss izlido no galamērķa ~50 min pēc ielidošanas (vietējā laikā).
// Papildus Rīgas reisiem: tiešie reisi starp tuvākajām pilsētām (katrai līdz 4 savienojumiem, 300–2500 km).

export const HUB = { code: "RIX", city: "Rīga", tz: "Europe/Riga" };

// Galamērķi: IATA, pilsēta latviski, laika josla, reisi nedēļā (14 = divreiz dienā),
// izlidošanas laiki no Rīgas. Laiki izvēlēti tā, lai Rīgā sanāktu pārsēšanās (45 min–8 h) starp
// pēc iespējas vairāk pilsētām: atgriešanās reisi ielido pirms nākamā izlidošanas "viļņa".
export const DESTINATIONS = [
  ["AMS", "Amsterdama", "Europe/Amsterdam", 14, ["10:45", "21:15"]],
  ["ARN", "Stokholma", "Europe/Stockholm", 14, ["05:45", "18:45"]],
  ["ATH", "Atēnas", "Europe/Athens", 3, ["21:15"]],
  ["BCN", "Barselona", "Europe/Madrid", 3, ["05:45"]],
  ["BER", "Berlīne", "Europe/Berlin", 7, ["09:45"]],
  ["BRU", "Brisele", "Europe/Brussels", 7, ["10:45"]],
  ["CDG", "Parīze", "Europe/Paris", 7, ["10:45"]],
  ["CPH", "Kopenhāgena", "Europe/Copenhagen", 14, ["05:45", "18:30"]],
  ["DUB", "Dublina", "Europe/Dublin", 4, ["21:30"]],
  ["DXB", "Dubaija", "Asia/Dubai", 3, ["15:30"]],
  ["EVN", "Erevāna", "Asia/Yerevan", 2, ["20:30"]],
  ["FCO", "Roma", "Europe/Rome", 4, ["10:45"]],
  ["FRA", "Frankfurte", "Europe/Berlin", 7, ["10:45"]],
  ["HEL", "Helsinki", "Europe/Helsinki", 14, ["05:45", "18:45"]],
  ["LGW", "Londona", "Europe/London", 14, ["10:45", "21:30"]],
  ["LIS", "Lisabona", "Europe/Lisbon", 2, ["18:30"]],
  ["MUC", "Minhene", "Europe/Berlin", 7, ["10:45"]],
  ["MXP", "Milāna", "Europe/Rome", 3, ["10:45"]],
  ["OSL", "Oslo", "Europe/Oslo", 7, ["05:45"]],
  ["PRG", "Prāga", "Europe/Prague", 4, ["09:45"]],
  ["TBS", "Tbilisi", "Asia/Tbilisi", 4, ["20:45"]],
  ["TLL", "Tallina", "Europe/Tallinn", 14, ["05:45", "19:00"]],
  ["TLV", "Telaviva", "Asia/Jerusalem", 3, ["19:15"]],
  ["VIE", "Vīne", "Europe/Vienna", 7, ["10:45"]],
  ["VNO", "Viļņa", "Europe/Vilnius", 14, ["06:15", "19:15"]],
  ["WAW", "Varšava", "Europe/Warsaw", 7, ["10:45"]],
  ["ZRH", "Cīrihe", "Europe/Zurich", 5, ["10:45"]],
];

// Kurās nedēļas dienās lido (1 = pirmdiena), pēc reisu skaita nedēļā.
const DAYS_BY_FREQUENCY = { 2: [3, 7], 3: [2, 4, 6], 4: [1, 3, 5, 7], 5: [1, 2, 3, 4, 5], 7: [1, 2, 3, 4, 5, 6, 7] };

// Lidmašīnu modeļi (tādi paši kā demonstrācijas datos).
const MODELS = {
  short: { name: "ATR 72-600", layout: "AC-DF", rows: 18, businessRows: 0 }, // līdz 600 km
  medium: { name: "Airbus A220-300", layout: "AC-DEF", rows: 25, businessRows: 3 }, // līdz 2300 km
  long: { name: "Boeing 737-800", layout: "ABC-DEF", rows: 30, businessRows: 4 },
};

// ── 1. OurAirports dati ──────────────────────────────────────────────────────
export const CSV_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv";
/** Lejupielādē OurAirports lidostu CSV (~13 MB). */
export async function fetchOurAirportsCsv() {
  const res = await fetch(CSV_URL, { cache: "no-store" });
  if (!res.ok) throw new Error(`Neizdevās lejupielādēt OurAirports datus (HTTP ${res.status}).`);
  return res.text();
}

/** Vienkāršs CSV parsētājs (OurAirports laukus liek pēdiņās; pēdiņas iekšā dubultotas). */
export function parseCsv(text) {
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

/** OurAirports CSV rindas → reisu tīkls no Rīgas (skat. network.mjs formātu). */
export function buildNetwork(airportRows) {
  const byIata = new Map(airportRows.filter((a) => a.iata_code).map((a) => [a.iata_code, a]));
  const toAirport = (code, city, tz) => {
    const a = byIata.get(code);
    if (!a) throw new Error(`OurAirports datos nav lidostas ${code}.`);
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

  DESTINATIONS.forEach(([code, city, tz, perWeek, times], i) => {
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

    const days = DAYS_BY_FREQUENCY[Math.min(perWeek, 7)];

    for (const outTime of times) {
      schedules.push({ origin: hub.code, destination: code, time: outTime, days, aircraft: model });

      // Atpakaļ: ielidošana galamērķī + 50 min apgrozījums, galamērķa vietējā laikā.
      const departUtc = zonedToUtc(refDate, outTime, hub.tz);
      const back = utcToZoned(departUtc + (minutes + 50) * 60_000, dest.tz);
      const dayShift = Math.round((Date.parse(back.date) - Date.parse(refDate)) / 86_400_000);
      const backDays = days.map((d) => ((d - 1 + dayShift) % 7) + 1);
      schedules.push({ origin: code, destination: hub.code, time: back.time, days: backDays, aircraft: model });
    }
  });

  // ── Tiešie reisi starp galamērķiem: katra pilsēta ar tuvākajām (300–2500 km), 2–3 reisi nedēļā ──
  const others = airports.filter((a) => a.code !== hub.code);
  const pairs = new Map();
  for (const a of others) {
    others
      .filter((b) => b.code !== a.code)
      .map((b) => ({ b, km: distanceKm(a, b) }))
      .filter(({ km }) => km >= MIN_DIRECT_KM && km <= MAX_DIRECT_KM)
      .sort((x, y) => x.km - y.km)
      .slice(0, DIRECT_PER_CITY)
      .forEach(({ b, km }) => {
        const [x, y] = [a, b].sort((p, q) => p.code.localeCompare(q.code));
        pairs.set(`${x.code}-${y.code}`, { x, y, km });
      });
  }

  [...pairs.values()]
    .sort((p, q) => `${p.x.code}${p.y.code}`.localeCompare(`${q.x.code}${q.y.code}`))
    .forEach(({ x, y, km }, j) => {
      const minutes = blockMinutes(km);
      const model = modelFor(km);
      const price = basePrice(km);
      const sourceRef = `OurAirports: ${x.name} – ${y.name}, ${Math.round(km)} km`;
      routes.push(
        { flight_no: `VL${301 + j * 2}`, origin: x.code, destination: y.code, duration: minutes, base_price: price, source_ref: sourceRef },
        { flight_no: `VL${302 + j * 2}`, origin: y.code, destination: x.code, duration: minutes, base_price: price, source_ref: sourceRef },
      );

      // Dienas un laiki izkliedēti, lai ne visi reisi lido vienā dienā un stundā.
      const base = DAYS_BY_FREQUENCY[km > 1800 ? 2 : 3];
      const days = base.map((d) => ((d - 1 + j) % 7) + 1);
      const outTime = hhmm(7 * 60 + ((j * 47) % 660));
      schedules.push({ origin: x.code, destination: y.code, time: outTime, days, aircraft: model });

      const departUtc = zonedToUtc(refDate, outTime, x.tz);
      const back = utcToZoned(departUtc + (minutes + 50) * 60_000, y.tz);
      const dayShift = Math.round((Date.parse(back.date) - Date.parse(refDate)) / 86_400_000);
      schedules.push({ origin: y.code, destination: x.code, time: back.time, days: days.map((d) => ((d - 1 + dayShift) % 7) + 1), aircraft: model });
    });

  return { airports, routes, schedules, models: Object.values(MODELS) };
}

const MIN_DIRECT_KM = 300;
const MAX_DIRECT_KM = 2500;
const DIRECT_PER_CITY = 4;

/** Pilna OurAirports sinhronizācija: lejupielāde → tīkls. */
export async function loadOurAirports({ csv } = {}) {
  const rows = parseCsv(csv ?? (await fetchOurAirportsCsv()));
  return { network: buildNetwork(rows), meta: { airportsInFile: rows.length, destinations: DESTINATIONS.length } };
}
