// AeroDataBox avots (https://aerodatabox.com): reālais lidostas lidojumu saraksts.
// Vajag API atslēgu (AERODATABOX_API_KEY no API.market vai RapidAPI).
// Reālo aviokompāniju nosaukumi un reisu numuri lapā netiek rādīti: tie tiek saglabāti
// tikai routes.source_ref atsaucei. Cenas tiek aprēķinātas (reālu cenu avota nav).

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

async function fetchWindow(provider, key, airport, from, to, log) {
  const query = new URLSearchParams({
    direction: "Both",
    withLeg: "true", // katram reisam abas lidostas un abi laiki
    withCancelled: "false",
    withCodeshared: "false", // bez dublikātiem ar citu aviokompāniju numuriem
    withCargo: "false",
    withPrivate: "false",
    withLocation: "false",
  });
  const url = `${provider.base}/flights/airports/iata/${airport}/${from}/${to}?${query}`;

  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { headers: { ...provider.headers(key), accept: "application/json" }, cache: "no-store" });
    if (res.status === 204) return { departures: [], arrivals: [] }; // šajā logā reisu nav
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < 4) {
      log(`… pārāk daudz pieprasījumu, gaidu ${attempt * 2} s`);
      await sleep(attempt * 2000);
      continue;
    }
    const body = (await res.text()).slice(0, 300);
    if (res.status === 401 || res.status === 403) {
      throw new Error(`AeroDataBox nepieņēma API atslēgu (HTTP ${res.status}). Pārbaudi AERODATABOX_API_KEY un vai plāns ir abonēts.`);
    }
    throw new Error(`AeroDataBox kļūda ${res.status} (${from} – ${to}): ${body}`);
  }
  throw new Error("AeroDataBox: pārāk daudz pieprasījumu. Pamēģini pēc minūtes.");
}

/**
 * Ielādē lidostas reālos izlidojošos un ielidojošos reisus `days` dienām, sākot ar rītdienu.
 * Katra diena = 2 pieprasījumi (12 h logi) × 2 API vienības; bezmaksas plānā 1 pieprasījums sekundē.
 */
export async function fetchAerodatabox({ key, provider: providerName = "apimarket", airport = "RIX", days = 7, log = () => {} }) {
  if (!key) throw new Error("Nav AERODATABOX_API_KEY.");
  const provider = PROVIDERS[providerName.toLowerCase()];
  if (!provider) throw new Error(`Nezināms AERODATABOX_PROVIDER "${providerName}" (der: apimarket, rapidapi).`);
  const windows = [];
  for (let day = 1; day <= days; day++) {
    const date = localDate("Europe/Riga", day);
    windows.push([`${date}T00:00`, `${date}T11:59`], [`${date}T12:00`, `${date}T23:59`]);
  }
  log(`Ielādēju ${airport} reisus ${days} dienām: ${windows.length} pieprasījumi (~${windows.length * 2} API vienības)…`);
  const flights = [];
  for (const [i, [from, to]] of windows.entries()) {
    const data = await fetchWindow(provider, key, airport, from, to, log);
    const batch = [...(data.departures ?? []), ...(data.arrivals ?? [])];
    flights.push(...batch);
    log(`  ${i + 1}/${windows.length}  ${from} – ${to.slice(11)}  ${batch.length} reisi`);
    if (i < windows.length - 1) await sleep(1100);
  }
  return flights;
}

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

/** AeroDataBox reisi → reisu tīkls (skat. network.mjs formātu). */
export function transform(rawFlights, AIRPORT = "RIX") {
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

/** Pilna AeroDataBox sinhronizācija: API → tīkls. */
export async function loadAerodatabox({ key, provider, airport = "RIX", days = 7, flights, log } = {}) {
  const raw = flights ?? (await fetchAerodatabox({ key, provider, airport, days, log }));
  const network = transform(raw, airport);
  return { network, raw, meta: { flightsFromApi: network.legs, skipped: network.skipped, days } };
}
