import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getAirports, searchFlights, type Airport } from "@/lib/flights";
import { formatDay, formatPrice, todayInRiga } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
import { StatusBadge } from "@/components/status-badge";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Filters = { origin?: string; destination?: string; date?: string };

function parseFilters(sp: Awaited<SearchParams>, airports: Airport[]): Filters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const known = new Set(airports.map((a) => a.code));
  const origin = one(sp.from);
  const destination = one(sp.to);
  const date = one(sp.date);
  return {
    origin: origin && known.has(origin) ? origin : undefined,
    destination: destination && known.has(destination) ? destination : undefined,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
  };
}

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-semibold tracking-tight">Kurp lidosim?</h1>
      <p className="mt-2 mb-8 text-zinc-600">Izvēlies maršrutu un datumu, tad rezervē sēdvietas.</p>
      <Suspense fallback={<SearchSkeleton />}>
        <SearchAndResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SearchAndResults({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  await connection();
  const airports = await getAirports();
  const filters = parseFilters(sp, airports);
  const flights = await searchFlights(filters);
  const hasFilters = Boolean(filters.origin || filters.destination || filters.date);

  return (
    <>
      <SearchForm filters={filters} airports={airports} />
      <h2 className="mt-10 mb-3 text-sm font-medium text-zinc-500">
        {hasFilters ? `Atrasti lidojumi: ${flights.length}` : "Tuvākie lidojumi"}
      </h2>
      {flights.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
          <p className="font-medium">Šim maršrutam un datumam lidojumu nav.</p>
          <p className="mt-1 text-sm text-zinc-500">
            Pamēģini citu datumu vai apskati{" "}
            <Link href="/timetable" className="font-medium text-sky-700 hover:underline">
              laika tabulu
            </Link>
            , lai redzētu, kurās dienās reiss lido.
          </p>
          <Link href="/" className="mt-4 inline-block text-sm font-medium text-sky-700 hover:underline">
            Notīrīt filtrus
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {flights.map((f) => {
            const cancelled = f.status === "cancelled";
            return (
              <li key={f.id}>
                <Link
                  href={`/flights/${f.id}`}
                  className={`block rounded-xl border border-zinc-200 bg-white px-5 py-4 transition-colors hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${cancelled ? "opacity-70" : ""}`}
                >
                  <div className="mb-3 flex items-center justify-between gap-4 text-sm">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-zinc-500">
                      <span className="font-mono font-semibold text-zinc-800">{f.flight_no}</span>
                      <span>{formatDay(f.departs_at, f.origin_tz)}</span>
                      {f.status !== "scheduled" && <StatusBadge status={f.status} />}
                    </span>
                    {f.price_from && !cancelled && (
                      <span className="shrink-0 text-right">
                        <span className="text-xs text-zinc-500">no </span>
                        <span className="text-lg font-semibold tabular-nums">{formatPrice(f.price_from)}</span>
                      </span>
                    )}
                  </div>
                  <FlightRoute {...f} />
                  <div className="mt-3 flex justify-between text-xs text-zinc-500">
                    <span>{f.aircraft_model}</span>
                    <span>{cancelled ? "Rezervēt nevar" : f.free_seats === 0 ? "Izpārdots" : `${f.free_seats} brīvas vietas`}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function SearchForm({ filters, airports }: { filters: Filters; airports: Airport[] }) {
  const field =
    "mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base focus:border-sky-600 focus:outline-2 focus:outline-sky-600/30";
  return (
    <form
      action="/"
      method="get"
      className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-5 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
    >
      <label className="text-sm font-medium text-zinc-700">
        No
        <select name="from" defaultValue={filters.origin ?? ""} className={field}>
          <option value="">Jebkuras lidostas</option>
          {airports.map((a) => (
            <option key={a.code} value={a.code}>
              {a.city} ({a.code})
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-zinc-700">
        Uz
        <select name="to" defaultValue={filters.destination ?? ""} className={field}>
          <option value="">Jebkuru lidostu</option>
          {airports.map((a) => (
            <option key={a.code} value={a.code}>
              {a.city} ({a.code})
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-zinc-700">
        Datums
        <input type="date" name="date" min={todayInRiga()} defaultValue={filters.date ?? ""} className={field} />
      </label>
      <button
        type="submit"
        className="h-[2.625rem] rounded-lg bg-zinc-900 px-5 font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
      >
        Meklēt lidojumus
      </button>
    </form>
  );
}

function SearchSkeleton() {
  return (
    <div aria-hidden>
      <div className="h-[5.75rem] animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="mt-10 space-y-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[9rem] animate-pulse rounded-xl border border-zinc-200 bg-white" />
        ))}
      </div>
    </div>
  );
}
