import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFlight, getSeatMap, type SeatClass } from "@/lib/flights";
import { CLASS_LABEL, formatLongDay, formatPrice } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
import { StatusBadge } from "@/components/status-badge";
import { SeatPicker } from "./seat-picker";

export default function FlightPage({ params }: PageProps<"/flights/[id]">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/" className="text-sm font-medium text-zinc-600 hover:text-zinc-900">
        ← Atpakaļ uz meklēšanu
      </Link>
      <Suspense fallback={<FlightSkeleton />}>
        <FlightDetails params={params} />
      </Suspense>
    </main>
  );
}

async function FlightDetails({ params }: { params: PageProps<"/flights/[id]">["params"] }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  await connection(); // sēdvietu aizņemtība jārāda aktuāla katram pieprasījumam

  const flight = await getFlight(Number(id));
  if (!flight) notFound();

  const bookable = !flight.departed && flight.status !== "cancelled";
  const seats = bookable ? await getSeatMap(flight.id) : [];
  const fares = Object.fromEntries(flight.fares.map((f) => [f.class, f.price_eur])) as Partial<Record<SeatClass, string>>;

  return (
    <>
      <header className="mt-4 mb-8 rounded-xl border border-zinc-200 bg-white p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {flight.origin_city} → {flight.destination_city}
          </h1>
          <StatusBadge status={flight.status} />
        </div>
        <p className="mb-4 text-sm text-zinc-500">
          <span className="font-mono font-semibold text-zinc-800">{flight.flight_no}</span>
          {" · "}
          {formatLongDay(flight.departs_at, flight.origin_tz)}
        </p>
        <FlightRoute {...flight} />
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-zinc-200 pt-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-zinc-500">Lidmašīna</dt>
            <dd className="font-medium">{flight.aircraft_model}</dd>
            <dd className="text-xs text-zinc-500">{flight.aircraft_registration}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Brīvas vietas</dt>
            <dd className="font-medium tabular-nums">{flight.free_seats}</dd>
          </div>
          {flight.fares.map((f) => (
            <div key={f.class}>
              <dt className="text-zinc-500">{CLASS_LABEL[f.class]} klase</dt>
              <dd className="font-medium tabular-nums">{formatPrice(f.price_eur)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-zinc-500">Laiki norādīti katras lidostas vietējā laikā.</p>
      </header>

      {bookable ? (
        <SeatPicker flightId={flight.id} layout={flight.layout} seats={seats} fares={fares} />
      ) : (
        <p className="rounded-xl border border-zinc-200 bg-white px-5 py-6 text-zinc-600">
          {flight.status === "cancelled"
            ? "Šis lidojums ir atcelts, tāpēc rezervēt nevar."
            : "Šis lidojums jau ir izlidojis, tāpēc rezervēt vairs nevar."}{" "}
          <Link href={`/?from=${flight.origin}&to=${flight.destination}`} className="font-medium text-sky-700 hover:underline">
            Meklēt citu lidojumu šajā maršrutā
          </Link>
        </p>
      )}
    </>
  );
}

function FlightSkeleton() {
  return (
    <div aria-hidden className="mt-4 space-y-8">
      <div className="h-56 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white" />
    </div>
  );
}
