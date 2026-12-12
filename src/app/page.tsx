import { Suspense } from "react";
import { connection } from "next/server";
import { sql } from "@/lib/db";

type FlightRow = {
  id: number;
  flight_no: string;
  origin: string;
  destination: string;
  departs_at: Date;
  arrives_at: Date;
  price_eur: string;
  free_seats: number;
};

const time = new Intl.DateTimeFormat("lv-LV", {
  timeZone: "Europe/Riga",
  hour: "2-digit",
  minute: "2-digit",
});
const day = new Intl.DateTimeFormat("lv-LV", {
  timeZone: "Europe/Riga",
  weekday: "short",
  day: "numeric",
  month: "short",
});

async function UpcomingFlights() {
  await connection(); // dati katram pieprasījumam jāņem svaigi no DB

  const flights = await sql<FlightRow[]>`
    select f.id, f.flight_no, f.origin, f.destination, f.departs_at, f.arrives_at, f.price_eur,
           count(s.id) filter (where b.id is null)::int as free_seats
    from flights f
    join seats s on s.flight_id = f.id
    left join bookings b on b.seat_id = s.id
    where f.departs_at > now()
    group by f.id
    order by f.departs_at
    limit 12
  `;

  if (flights.length === 0) {
    return (
      <p className="text-zinc-500">
        Nav neviena lidojuma. Palaid <code>npm run db:setup</code>, lai ieliktu testa datus.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
      {flights.map((f) => (
        <li key={f.id} className="grid grid-cols-[6rem_1fr_auto] items-center gap-4 px-5 py-4">
          <div>
            <div className="font-mono text-sm font-semibold">{f.flight_no}</div>
            <div className="text-xs text-zinc-500">{day.format(f.departs_at)}</div>
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            <span className="font-semibold">{f.origin}</span>
            <span className="text-zinc-500">{time.format(f.departs_at)}</span>
            <span aria-hidden className="text-zinc-300">→</span>
            <span className="font-semibold">{f.destination}</span>
            <span className="text-zinc-500">{time.format(f.arrives_at)}</span>
          </div>
          <div className="text-right">
            <div className="font-semibold tabular-nums">{Number(f.price_eur).toFixed(0)} €</div>
            <div className="text-xs text-zinc-500">{f.free_seats} brīvas vietas</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function FlightsSkeleton() {
  return (
    <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="h-[4.25rem] animate-pulse px-5 py-4">
          <div className="h-4 w-1/2 rounded bg-zinc-100" />
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Tuvākie lidojumi</h1>
      <p className="mt-2 mb-8 text-zinc-600">Dati tiek ielādēti no Postgres datubāzes.</p>
      <Suspense fallback={<FlightsSkeleton />}>
        <UpcomingFlights />
      </Suspense>
    </main>
  );
}
