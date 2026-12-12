import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getBooking } from "@/lib/flights";
import { airportCity } from "@/lib/airports";
import { formatLongDay, formatPrice } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";

export default function BookingPage({ params }: PageProps<"/bookings/[code]">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <Suspense fallback={<div aria-hidden className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white" />}>
        <BookingDetails params={params} />
      </Suspense>
    </main>
  );
}

async function BookingDetails({ params }: { params: PageProps<"/bookings/[code]">["params"] }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{6}$/.test(code)) notFound();
  await connection();

  const b = await getBooking(code);
  if (!b) notFound();

  return (
    <article className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="border-b border-dashed border-zinc-300 bg-emerald-50 px-6 py-5">
        <p className="text-sm font-medium text-emerald-800">✓ Rezervācija apstiprināta</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {airportCity(b.origin)} → {airportCity(b.destination)}
        </h1>
      </div>

      <div className="space-y-6 px-6 py-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Rezervācijas kods</p>
          <p className="mt-1 font-mono text-3xl font-semibold tracking-[0.2em]">{b.code}</p>
          <p className="mt-1 text-sm text-zinc-500">Saglabā šo kodu: ar to vari atrast rezervāciju vēlāk.</p>
        </div>

        <div>
          <p className="mb-3 text-sm text-zinc-500">
            <span className="font-mono font-semibold text-zinc-800">{b.flight_no}</span>
            {" · "}
            {formatLongDay(b.departs_at, b.origin)}
          </p>
          <FlightRoute {...b} />
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-zinc-200 pt-5 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-zinc-500">Pasažieris</dt>
            <dd className="mt-0.5 font-medium">{b.passenger_name}</dd>
            <dd className="text-zinc-500">{b.passenger_email}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Sēdvieta</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold">{b.seat_no}</dd>
            <dd className="text-zinc-500">{b.seat_class === "business" ? "Biznesa" : "Ekonomiskā"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Cena</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{formatPrice(b.price_eur)}</dd>
          </div>
        </dl>
      </div>

      <div className="border-t border-zinc-200 px-6 py-4">
        <Link href="/" className="text-sm font-medium text-sky-700 hover:underline">
          Meklēt vēl lidojumus
        </Link>
      </div>
    </article>
  );
}
