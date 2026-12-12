import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFlight, getSeats } from "@/lib/flights";
import { airportCity } from "@/lib/airports";
import { formatLongDay, formatPrice } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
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

  const { departed } = flight;
  const seats = departed ? [] : await getSeats(flight.id);

  return (
    <>
      <header className="mt-4 mb-8 rounded-xl border border-zinc-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {airportCity(flight.origin)} → {airportCity(flight.destination)}
          </h1>
          <span className="text-xl font-semibold tabular-nums">{formatPrice(flight.price_eur)}</span>
        </div>
        <p className="mb-4 text-sm text-zinc-500">
          <span className="font-mono font-semibold text-zinc-800">{flight.flight_no}</span>
          {" · "}
          {formatLongDay(flight.departs_at, flight.origin)}
          {" · "}
          {flight.free_seats} brīvas vietas
        </p>
        <FlightRoute {...flight} />
        <p className="mt-4 text-xs text-zinc-500">Laiki norādīti katras lidostas vietējā laikā.</p>
      </header>

      {departed ? (
        <p className="rounded-xl border border-zinc-200 bg-white px-5 py-6 text-zinc-600">
          Šis lidojums jau ir izlidojis, tāpēc rezervēt vairs nevar.{" "}
          <Link href="/" className="font-medium text-sky-700 hover:underline">
            Meklēt citu lidojumu
          </Link>
        </p>
      ) : (
        <SeatPicker flightId={flight.id} seats={seats} />
      )}
    </>
  );
}

function FlightSkeleton() {
  return (
    <div aria-hidden className="mt-4 space-y-8">
      <div className="h-44 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white" />
    </div>
  );
}
