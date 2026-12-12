import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFlight, getSeatMap, type SeatClass } from "@/lib/flights";
import { CLASS_LABEL, formatLongDay, formatPrice } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
import { StatusBadge } from "@/components/status-badge";
import { link } from "@/components/ui";
import { SeatPicker } from "./seat-picker";

export default function FlightPage({ params }: PageProps<"/flights/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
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

  const bookable = !flight.departed && flight.status !== "cancelled" && flight.free_seats > 0;
  const seats = bookable ? await getSeatMap(flight.id) : [];
  const fares = Object.fromEntries(flight.fares.map((f) => [f.class, f.price_eur])) as Partial<Record<SeatClass, string>>;
  const backHref = `/?from=${flight.origin}&to=${flight.destination}&date=${new Intl.DateTimeFormat("en-CA", { timeZone: flight.origin_tz }).format(flight.departs_at)}`;

  return (
    <>
      <nav aria-label="Ceļš" className="mb-4 flex items-center gap-2 text-sm text-ink-3">
        <Link href={backHref} className="inline-flex h-9 items-center gap-1.5 rounded-lg pr-2 font-medium text-ink-2 hover:text-ink">
          <span aria-hidden>←</span> {flight.origin_city} → {flight.destination_city}: citi lidojumi
        </Link>
      </nav>

      <header className="rounded-2xl bg-card p-5 shadow-card sm:p-7">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
              <span className="font-mono font-semibold text-ink-2">{flight.flight_no}</span>
              <span aria-hidden>·</span>
              <span className="first-letter:uppercase">{formatLongDay(flight.departs_at, flight.origin_tz)}</span>
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              {flight.origin_city} → {flight.destination_city}
            </h1>
          </div>
          <StatusBadge status={flight.status} />
        </div>

        <FlightRoute {...flight} size="lg" />

        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 text-sm sm:grid-cols-4">
          <Fact term="Lidmašīna" value={flight.aircraft_model} note={flight.aircraft_registration} />
          <Fact term="Brīvas vietas" value={String(flight.free_seats)} />
          {flight.fares.map((f) => (
            <Fact key={f.class} term={`${CLASS_LABEL[f.class]} klase`} value={formatPrice(f.price_eur)} note="par vienu vietu" />
          ))}
        </dl>
        <p className="mt-5 text-xs text-ink-3">Laiki norādīti katras lidostas vietējā laikā.</p>
      </header>

      {bookable ? (
        <SeatPicker flightId={flight.id} layout={flight.layout} seats={seats} fares={fares} />
      ) : (
        <div className="mt-8 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
          <p className="font-semibold">
            {flight.status === "cancelled"
              ? "Šis lidojums ir atcelts"
              : flight.departed
                ? "Šis lidojums jau ir izlidojis"
                : "Visas vietas ir izpārdotas"}
          </p>
          <p className="mt-1 text-sm text-ink-3">Rezervēt šajā lidojumā vairs nevar.</p>
          <Link href={backHref} className={`mt-4 inline-block text-sm ${link}`}>
            Meklēt citu lidojumu šajā maršrutā
          </Link>
        </div>
      )}
    </>
  );
}

function Fact({ term, value, note }: { term: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-ink-3">{term}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-ink-3">{note}</dd>}
    </div>
  );
}

function FlightSkeleton() {
  return (
    <div aria-hidden className="space-y-8">
      <div className="h-5 w-56 animate-pulse rounded bg-ink/5" />
      <div className="h-72 animate-pulse rounded-2xl bg-card shadow-card" />
      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <div className="h-[32rem] w-80 animate-pulse rounded-2xl bg-card shadow-card" />
        <div className="h-96 animate-pulse rounded-2xl bg-card shadow-card" />
      </div>
    </div>
  );
}
