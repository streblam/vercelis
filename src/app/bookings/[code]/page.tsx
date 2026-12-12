import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getBooking } from "@/lib/flights";
import { CLASS_LABEL, formatLongDay, formatPrice, maskEmail } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
import { StatusBadge } from "@/components/status-badge";
import { CancelForm } from "./cancel-form";

export default function BookingPage({ params }: PageProps<"/bookings/[code]">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <Suspense fallback={<div aria-hidden className="h-[32rem] animate-pulse rounded-xl border border-zinc-200 bg-white" />}>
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

  const f = b.flight;
  const cancelled = b.status === "cancelled";

  return (
    <article className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className={`border-b border-dashed border-zinc-300 px-6 py-5 ${cancelled ? "bg-zinc-100" : "bg-emerald-50"}`}>
        <p className={`text-sm font-medium ${cancelled ? "text-zinc-600" : "text-emerald-800"}`}>
          {cancelled ? "Rezervācija atcelta" : "✓ Rezervācija apstiprināta"}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {f.origin_city} → {f.destination_city}
        </h1>
      </div>

      <div className="space-y-6 px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Rezervācijas kods</p>
            <p className={`mt-1 font-mono text-3xl font-semibold tracking-[0.2em] ${cancelled ? "text-zinc-400 line-through" : ""}`}>
              {b.code}
            </p>
          </div>
          {!cancelled && <p className="text-sm text-zinc-500">Saglabā kodu: ar to vari atrast rezervāciju vēlāk.</p>}
        </div>

        <div>
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
            <span className="font-mono font-semibold text-zinc-800">{f.flight_no}</span>
            <span>{formatLongDay(f.departs_at, f.origin_tz)}</span>
            {f.status !== "scheduled" && <StatusBadge status={f.status} />}
          </p>
          <FlightRoute {...f} />
          <p className="mt-2 text-xs text-zinc-500">
            {f.aircraft_model} · {f.aircraft_registration}
          </p>
        </div>

        {/* Biļetes */}
        <section aria-labelledby="tickets-title">
          <h2 id="tickets-title" className="mb-2 text-sm font-semibold">
            Biļetes ({b.tickets.length})
          </h2>
          <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
            {b.tickets.map((t) => (
              <li key={t.ticket_no} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 px-4 py-3 text-sm">
                <span className={`font-medium ${t.status === "cancelled" ? "text-zinc-400 line-through" : ""}`}>
                  {t.passenger_name}
                </span>
                <span className="text-right font-mono text-lg font-semibold">{t.seat_no}</span>
                <span className="text-xs text-zinc-500">
                  Biļete Nr. <span className="font-mono">{t.ticket_no}</span>
                  {t.status === "cancelled" && " · anulēta"}
                </span>
                <span className="text-right text-xs text-zinc-500">
                  {CLASS_LABEL[t.class]} · {formatPrice(t.price_eur)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-zinc-200 pt-5 text-sm">
          <div>
            <dt className="text-zinc-500">Kontaktpersona</dt>
            <dd className="mt-0.5 font-medium">{b.user_name}</dd>
            <dd className="text-zinc-500">{maskEmail(b.user_email)}</dd>
          </div>
          <div className="text-right">
            <dt className="text-zinc-500">Kopā</dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums">{formatPrice(b.total_eur)}</dd>
            <dd className="text-xs text-zinc-500">
              {b.payment_status === "refunded" ? "Atmaksāts" : "Apmaksāts"}
              {b.payment_method === "demo" && " (simulēts maksājums)"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200 px-6 py-4">
        <Link href="/" className="text-sm font-medium text-sky-700 hover:underline">
          Meklēt vēl lidojumus
        </Link>
        {!cancelled && !f.departed && <CancelForm code={b.code} />}
      </div>
    </article>
  );
}
