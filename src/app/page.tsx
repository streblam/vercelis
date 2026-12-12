import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  getAirports,
  getConnections,
  getDestinations,
  getFareCalendar,
  searchConnections,
  searchFlights,
  type Airport,
} from "@/lib/flights";
import { addDays, daysBetween, formatDateHeading, plural, SEARCH_DAYS, todayInRiga } from "@/lib/format";
import { SearchForm } from "@/components/search/search-form";
import { FareCalendar } from "@/components/search/fare-calendar";
import { ConnectionCards, DepartureBoard, FlightCards } from "@/components/search/flight-list";
import { DestinationGrid } from "@/components/search/destination-grid";
import { link } from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Filters = { origin: string; destination?: string; date?: string; sort: "time" | "price" };

const HUB = "RIX";
const CALENDAR_DAYS = 7;
const BOARD_PREVIEW = 12;

function parseFilters(sp: Awaited<SearchParams>, airports: Airport[], today: string): Filters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.toUpperCase();
  const known = new Set(airports.map((a) => a.code));
  const origin = one(sp.from);
  const destination = one(sp.to);
  const date = (Array.isArray(sp.date) ? sp.date[0] : sp.date) ?? "";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && daysBetween(today, date) >= 0 && daysBetween(today, date) < SEARCH_DAYS;
  return {
    origin: origin && known.has(origin) ? origin : known.has(HUB) ? HUB : (airports[0]?.code ?? HUB),
    destination: destination && known.has(destination) && destination !== origin ? destination : undefined,
    date: validDate ? date : undefined,
    sort: one(sp.sort) === "PRICE" ? "price" : "time",
  };
}

function searchHref(f: Partial<Filters>, patch: Partial<Filters> = {}) {
  const merged = { ...f, ...patch };
  const q = new URLSearchParams();
  if (merged.origin) q.set("from", merged.origin);
  if (merged.destination) q.set("to", merged.destination);
  if (merged.date) q.set("date", merged.date);
  if (merged.sort === "price") q.set("sort", "price");
  return `/?${q}`;
}

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="flex-1">
      <Suspense fallback={<HomeSkeleton />}>
        <SearchPage searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  await connection();
  const today = todayInRiga();
  const [airports, connections] = await Promise.all([getAirports(), getConnections()]);
  const filters = parseFilters(sp, airports, today);
  const origin = airports.find((a) => a.code === filters.origin);
  const destination = airports.find((a) => a.code === filters.destination);
  const landing = !filters.destination && !filters.date;
  const destinationCount = connections[filters.origin]?.length ?? 0;

  return (
    <>
      {/* ── Meklēšana ── */}
      <section className="bg-ink text-white">
        <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-24 sm:px-6 sm:pt-14 sm:pb-28">
          <p className="text-sm font-medium text-amber">
            {origin?.city ?? "Rīga"} · {destinationCount} {plural(destinationCount, "galamērķis", "galamērķi")} · tiešie reisi
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Kurp lidosim?</h1>
          <p className="mt-3 max-w-xl text-white/70">
            Izvēlies galamērķi un datumu, salīdzini cenas pa dienām un rezervē sēdvietas visai kompānijai.
          </p>
        </div>
      </section>
      <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:-mt-20 sm:px-6">
        <SearchForm
          key={`${filters.origin}-${filters.destination ?? ""}`}
          airports={airports}
          connections={connections}
          origin={filters.origin}
          destination={filters.destination}
          date={filters.date}
          today={today}
          maxDate={addDays(today, SEARCH_DAYS - 1)}
        />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        {landing ? (
          <Landing filters={filters} originCity={origin?.city ?? filters.origin} today={today} />
        ) : (
          <Results filters={filters} originCity={origin?.city ?? filters.origin} destinationCity={destination?.city} today={today} />
        )}
      </div>
    </>
  );
}

/** Sākumlapa bez filtriem: galamērķi un šodienas izlidojumi. */
async function Landing({ filters, originCity, today }: { filters: Filters; originCity: string; today: string }) {
  const [destinations, flights] = await Promise.all([
    getDestinations(filters.origin),
    searchFlights({ origin: filters.origin, date: today }),
  ]);
  const upcoming = flights.slice(0, BOARD_PREVIEW);
  const totalToday = flights.length;

  return (
    <>
      <section aria-labelledby="destinations-title" className="mt-12">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 id="destinations-title" className="text-xl font-semibold tracking-tight">Galamērķi no {genitive(originCity)}</h2>
            <p className="mt-1 text-sm text-ink-3">Zemākā cena nākamajām {SEARCH_DAYS} dienām. Izvēlies pilsētu, lai redzētu cenas pa dienām.</p>
          </div>
        </div>
        <DestinationGrid origin={filters.origin} destinations={destinations} />
      </section>

      <section aria-labelledby="board-title" className="mt-14">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <h2 id="board-title" className="text-xl font-semibold tracking-tight">Tuvākie izlidojumi</h2>
            <p className="mt-1 text-sm text-ink-3">Šodien, {formatDateHeading(today)}. Laiki izlidošanas lidostas vietējā laikā.</p>
          </div>
          {totalToday > BOARD_PREVIEW && (
            <Link href={searchHref(filters, { date: today })} className={`${link} text-sm`}>
              Visi {totalToday} šodienas lidojumi →
            </Link>
          )}
        </div>
        {upcoming.length > 0 ? (
          <DepartureBoard flights={upcoming} />
        ) : (
          <EmptyState
            title="Šodien vairs izlidojumu nav"
            text="Visi šodienas reisi jau ir izlidojuši. Apskati rītdienas lidojumus."
            action={{ href: searchHref(filters, { date: addDays(today, 1) }), label: "Rītdienas lidojumi" }}
          />
        )}
      </section>
    </>
  );
}

/** Meklēšanas rezultāti: cenu kalendārs + izvēlētās dienas lidojumi. */
async function Results({
  filters,
  originCity,
  destinationCity,
  today,
}: {
  filters: Filters;
  originCity: string;
  destinationCity?: string;
  today: string;
}) {
  // Ja datums nav izvēlēts, rādām pirmo dienu, kurā šajā maršrutā ir lidojums.
  let date = filters.date;
  if (!date) {
    const firstWeek = await getFareCalendar({ ...filters, start: today, days: 14 });
    date = firstWeek.find((d) => d.flights > 0)?.date ?? today;
  }
  const offset = Math.min(Math.max(daysBetween(today, date) - 3, 0), SEARCH_DAYS - CALENDAR_DAYS);
  const start = addDays(today, offset);

  const [calendar, flights, connections] = await Promise.all([
    getFareCalendar({ origin: filters.origin, destination: filters.destination, start, days: CALENDAR_DAYS }),
    searchFlights({ origin: filters.origin, destination: filters.destination, date, sort: filters.sort }),
    filters.destination ? searchConnections({ origin: filters.origin, destination: filters.destination, date }) : Promise.resolve([]),
  ]);
  if (filters.sort === "price") connections.sort((a, b) => (a.price_from ?? Infinity) - (b.price_from ?? Infinity));
  const total = flights.length + connections.length;
  const current = { ...filters, date };
  const prev = offset > 0 ? addDays(start, -Math.min(CALENDAR_DAYS, offset) + 3) : undefined;
  const next = offset < SEARCH_DAYS - CALENDAR_DAYS ? addDays(start, CALENDAR_DAYS + 3) : undefined;
  const nextAvailable = calendar.find((d) => d.flights > 0 && d.date > date);

  return (
    <>
      <div className="mt-10 mb-6">
        <h2 className="text-2xl font-semibold tracking-tight">
          {originCity} → {destinationCity ?? "visi galamērķi"}
        </h2>
        <p className="mt-1 text-sm text-ink-3">
          Zemākā cena katrā dienā{filters.destination ? ", ieskaitot savienojumus ar pārsēšanos" : ""}. Lētākā diena ir iezīmēta.
        </p>
      </div>

      <FareCalendar days={calendar} selected={date} href={(d) => searchHref(current, { date: d })} prev={prev} next={next} />

      <section aria-labelledby="results-title" className="mt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 id="results-title" className="text-lg font-semibold tracking-tight first-letter:uppercase">
            {formatDateHeading(date)}
            <span className="ml-2 text-base font-normal text-ink-3">
              {total} {plural(total, "variants", "varianti")}
            </span>
          </h3>
          {total > 1 && (
            <div role="group" aria-label="Kārtot" className="inline-flex rounded-lg bg-ink/5 p-1 text-sm font-medium">
              {(["time", "price"] as const).map((s) => (
                <Link
                  key={s}
                  href={searchHref(current, { sort: s })}
                  scroll={false}
                  aria-current={filters.sort === s ? "true" : undefined}
                  className={`rounded-md px-3 py-1.5 transition-colors ${filters.sort === s ? "bg-card text-ink shadow-card" : "text-ink-3 hover:text-ink"}`}
                >
                  {s === "time" ? "Pēc laika" : "Lētākie vispirms"}
                </Link>
              ))}
            </div>
          )}
        </div>

        {total === 0 ? (
          <EmptyState
            title={date === today ? "Šodien šajā maršrutā vairs lidojumu nav" : "Šajā datumā lidojumu nav"}
            text={
              nextAvailable
                ? "Reiss nelido katru dienu. Tuvākā diena, kad ir lidojums, ir norādīta zemāk."
                : "Izvēlies citu datumu kalendārā vai apskati laika tabulu, lai redzētu, kurās dienās reiss lido."
            }
            action={
              nextAvailable
                ? { href: searchHref(current, { date: nextAvailable.date }), label: `Rādīt ${formatDateHeading(nextAvailable.date)}` }
                : { href: "/timetable", label: "Atvērt laika tabulu" }
            }
          />
        ) : filters.destination ? (
          <div className="space-y-8">
            {flights.length > 0 && (
              <div>
                {connections.length > 0 && <h4 className="mb-3 text-sm font-semibold text-ink-2">Tiešie reisi</h4>}
                <FlightCards flights={flights} />
              </div>
            )}
            {connections.length > 0 && (
              <div>
                <h4 className="mb-3 text-sm font-semibold text-ink-2">
                  Ar pārsēšanos <span className="font-normal text-ink-3">· pārsēšanās no 45 min līdz 12 h; ilgākas par 6 h ir atzīmētas</span>
                </h4>
                <ConnectionCards connections={connections} />
              </div>
            )}
          </div>
        ) : (
          <DepartureBoard flights={flights} />
        )}
      </section>
    </>
  );
}

function EmptyState({ title, text, action }: { title: string; text: string; action: { href: string; label: string } }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-ink-3">{text}</p>
      <Link href={action.href} className="mt-5 inline-flex h-10 items-center rounded-lg bg-card px-4 text-sm font-medium shadow-card hover:shadow-raised">
        {action.label}
      </Link>
    </div>
  );
}

/** "Rīga" → "Rīgas" (virsrakstam "Galamērķi no …"); citām pilsētām forma paliek. */
function genitive(city: string) {
  if (city.endsWith("a")) return `${city.slice(0, -1)}as`;
  if (city.endsWith("e")) return `${city.slice(0, -1)}es`;
  return city;
}

function HomeSkeleton() {
  return (
    <div aria-hidden>
      <div className="h-72 bg-ink" />
      <div className="mx-auto -mt-20 w-full max-w-6xl px-4 sm:px-6">
        <div className="h-24 rounded-2xl bg-card shadow-raised" />
        <div className="mt-12 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-[4.5rem] animate-pulse rounded-xl bg-card shadow-card" />
          ))}
        </div>
      </div>
    </div>
  );
}
