import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getBooking } from "@/lib/flights";
import { CLASS_LABEL, formatLongDay, formatPrice, maskEmail, plural } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
import { StatusBadge } from "@/components/status-badge";
import { link } from "@/components/ui";
import { LayoverNote } from "@/components/layover";
import { CancelForm } from "./cancel-form";

export const metadata = { title: "Rezervācija" };

export default function BookingPage({ params }: PageProps<"/bookings/[code]">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <Suspense fallback={<div aria-hidden className="h-[36rem] animate-pulse rounded-2xl bg-card shadow-card" />}>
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

  const f = b.flights[0];
  const last = b.flights[b.flights.length - 1];
  const multi = b.flights.length > 1;
  const cancelled = b.status === "cancelled";
  const active = b.tickets.filter((t) => t.status === "active");

  return (
    <>
      {/* Statuss */}
      <div className="mb-6 flex items-start gap-4">
        <span
          aria-hidden
          className={`grid size-11 shrink-0 place-items-center rounded-full ${cancelled ? "bg-ink/5 text-ink-3" : "bg-ok-soft text-ok"}`}
        >
          {cancelled ? (
            <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 8 8M14 6l-8 8" /></svg>
          ) : (
            <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
          )}
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {cancelled ? "Rezervācija ir atcelta" : "Rezervācija apstiprināta"}
          </h1>
          <p className="mt-1 text-ink-3">
            {cancelled
              ? "Biļetes ir anulētas, vietas atbrīvotas un maksājums atgriezts."
              : `Saglabā rezervācijas kodu: ar to vari atvērt šo lapu vēlāk sadaļā "Mana rezervācija".`}
          </p>
        </div>
      </div>

      {/* Iekāpšanas karte */}
      <article className={`overflow-hidden rounded-2xl bg-card shadow-raised ${cancelled ? "opacity-75" : ""}`}>
        <header className="flex flex-wrap items-end justify-between gap-4 bg-ink px-6 py-5 text-white">
          <div>
            <p className="text-xs font-medium tracking-[0.15em] text-white/60 uppercase">Rezervācijas kods</p>
            <p className={`mt-1 font-mono text-3xl font-semibold tracking-[0.25em] ${cancelled ? "line-through decoration-2" : "text-amber"}`}>
              {b.code}
            </p>
          </div>
          <div className="text-right text-sm">
            <p className="font-mono font-semibold">{b.flights.map((x) => x.flight_no).join(" + ")}</p>
            <p className="text-white/70 first-letter:uppercase">{formatLongDay(f.departs_at, f.origin_tz)}</p>
          </div>
        </header>

        <ol className="space-y-6 px-6 py-6">
          {multi && (
            <li className="text-sm font-medium text-ink-2">
              {f.origin_city} → {last.destination_city} · 1 pārsēšanās: {f.destination_city}
            </li>
          )}
          {b.flights.map((x, i) => (
            <li key={x.id}>
              {(multi || x.status !== "scheduled") && (
                <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  {multi && <span className="grid size-5 place-items-center rounded-full bg-ink font-mono text-[0.625rem] text-white">{i + 1}</span>}
                  {multi && <span className="font-mono font-semibold text-ink-2">{x.flight_no}</span>}
                  {x.status !== "scheduled" && <StatusBadge status={x.status} />}
                </p>
              )}
              <FlightRoute {...x} size={multi ? "md" : "lg"} />
              <p className="mt-3 text-sm text-ink-3">
                {x.aircraft_model} · {x.aircraft_registration}
                {!multi && " · laiki lidostu vietējā laikā"}
              </p>
              {multi && i < b.flights.length - 1 && (
                <div className="mt-4">
                  <LayoverNote
                    city={x.destination_city}
                    code={x.destination}
                    minutes={Math.round((b.flights[i + 1].departs_at.getTime() - x.arrives_at.getTime()) / 60_000)}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>

        {/* Perforācija */}
        <div aria-hidden className="relative h-6">
          <span className="absolute top-1/2 -left-3 size-6 -translate-y-1/2 rounded-full bg-paper shadow-[inset_-1px_0_0_rgb(14_36_51/0.08)]" />
          <span className="absolute top-1/2 -right-3 size-6 -translate-y-1/2 rounded-full bg-paper shadow-[inset_1px_0_0_rgb(14_36_51/0.08)]" />
          <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line" />
        </div>

        <section aria-labelledby="tickets-title" className="px-6 pt-2 pb-6">
          <h2 id="tickets-title" className="mb-3 text-sm font-semibold">
            {b.tickets.length} {plural(b.tickets.length, "biļete", "biļetes")}
          </h2>
          <div className="space-y-4">
            {b.flights.map((x) => (
              <div key={x.id}>
                {multi && (
                  <p className="mb-2 text-xs text-ink-3">
                    <span className="font-mono font-semibold text-ink-2">{x.flight_no}</span> · {x.origin_city} → {x.destination_city}
                  </p>
                )}
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {b.tickets
                    .filter((t) => t.flight_id === x.id)
                    .map((t) => {
                      const voided = t.status === "cancelled";
                      return (
                        <li key={t.ticket_no} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3.5">
                          <span className={`font-medium ${voided ? "text-ink-3 line-through" : ""}`}>{t.passenger_name}</span>
                          <span className="row-span-2 text-right">
                            <span className="block text-[0.6875rem] font-medium tracking-wider text-ink-3 uppercase">Vieta</span>
                            <span className={`font-mono text-2xl font-semibold ${voided ? "text-ink-4" : ""}`}>{t.seat_no}</span>
                          </span>
                          <span className="text-xs text-ink-3">
                            {CLASS_LABEL[t.class]} · {formatPrice(t.price_eur)} · biļete <span className="font-mono">{t.ticket_no}</span>
                            {voided && " · anulēta"}
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line bg-well/60 px-6 py-5 text-sm">
          <div>
            <dt className="text-ink-3">Kontaktpersona</dt>
            <dd className="mt-0.5 font-medium">{b.user_name}</dd>
            <dd className="text-ink-3">{maskEmail(b.user_email)}</dd>
          </div>
          <div className="text-right">
            <dt className="text-ink-3">{b.payment_status === "refunded" ? "Atmaksāts" : "Samaksāts"}</dt>
            <dd className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{formatPrice(b.total_eur)}</dd>
            {b.payment_method === "demo" && <dd className="text-xs text-ink-3">simulēts maksājums</dd>}
          </div>
        </dl>
      </article>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <Link href="/" className={`text-sm ${link}`}>
          Meklēt citus lidojumus
        </Link>
        {!cancelled && !b.flights.some((x) => x.departed) && active.length > 0 && <CancelForm code={b.code} />}
      </div>
    </>
  );
}
