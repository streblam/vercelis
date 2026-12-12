import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getItinerary, getSeatMap, type SeatClass } from "@/lib/flights";
import { CLASS_LABEL, formatLongDay, formatMinutes, formatPrice } from "@/lib/format";
import { FlightRoute } from "@/components/flight-route";
import { StatusBadge } from "@/components/status-badge";
import { link } from "@/components/ui";
import { LayoverNote } from "@/components/layover";
import { SeatPicker, type Leg } from "./seat-picker";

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
  // Viens lidojums ("123") vai savienojums ar pārsēšanos ("123-456").
  if (!/^\d+(-\d+)?$/.test(id)) notFound();
  await connection(); // sēdvietu aizņemtība jārāda aktuāla katram pieprasījumam

  const legs = await getItinerary(id.split("-").map(Number));
  if (!legs) notFound();
  const first = legs[0];
  const last = legs[legs.length - 1];
  const multi = legs.length > 1;

  const blocked = legs.find((f) => f.departed || f.status === "cancelled" || f.free_seats === 0);
  const seatMaps = blocked ? [] : await Promise.all(legs.map((f) => getSeatMap(f.id)));
  const pickerLegs: Leg[] = legs.map((f, i) => ({
    flightId: f.id,
    flightNo: f.flight_no,
    title: `${f.origin_city} → ${f.destination_city}`,
    layout: f.layout,
    seats: seatMaps[i] ?? [],
    fares: Object.fromEntries(f.fares.map((x) => [x.class, x.price_eur])) as Partial<Record<SeatClass, string>>,
  }));
  const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: first.origin_tz }).format(first.departs_at);
  const backHref = `/?from=${first.origin}&to=${last.destination}&date=${localDate}`;
  const totalMinutes = Math.round((last.arrives_at.getTime() - first.departs_at.getTime()) / 60_000);

  return (
    <>
      <nav aria-label="Ceļš" className="mb-4 flex items-center gap-2 text-sm text-ink-3">
        <Link href={backHref} className="inline-flex h-9 items-center gap-1.5 rounded-lg pr-2 font-medium text-ink-2 hover:text-ink">
          <span aria-hidden>←</span> {first.origin_city} → {last.destination_city}: citi varianti
        </Link>
      </nav>

      <header className="rounded-2xl bg-card p-5 shadow-card sm:p-7">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
              <span className="font-mono font-semibold text-ink-2">{legs.map((f) => f.flight_no).join(" + ")}</span>
              <span aria-hidden>·</span>
              <span className="first-letter:uppercase">{formatLongDay(first.departs_at, first.origin_tz)}</span>
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              {first.origin_city} → {last.destination_city}
            </h1>
            {multi && (
              <p className="mt-1 text-sm text-ink-2">
                1 pārsēšanās: {first.destination_city} · kopā ceļā {formatMinutes(totalMinutes)}
              </p>
            )}
          </div>
          {!multi && <StatusBadge status={first.status} />}
        </div>

        <ol className="space-y-6">
          {legs.map((f, i) => (
            <li key={f.id}>
              {multi && (
                <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span className="grid size-5 place-items-center rounded-full bg-ink font-mono text-[0.625rem] text-white">{i + 1}</span>
                  <span className="font-mono font-semibold text-ink-2">{f.flight_no}</span>
                  <span aria-hidden>·</span>
                  <span>{f.aircraft_model}</span>
                  {f.status !== "scheduled" && <StatusBadge status={f.status} />}
                </p>
              )}
              <FlightRoute {...f} size={multi ? "md" : "lg"} />
              {multi && i < legs.length - 1 && (
                <div className="mt-5">
                  <LayoverNote
                    city={f.destination_city}
                    code={f.destination}
                    minutes={Math.round((legs[i + 1].departs_at.getTime() - f.arrives_at.getTime()) / 60_000)}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>

        {!multi && (
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 text-sm sm:grid-cols-4">
            <Fact term="Lidmašīna" value={first.aircraft_model} note={first.aircraft_registration} />
            <Fact term="Brīvas vietas" value={String(first.free_seats)} />
            {first.fares.map((f) => (
              <Fact key={f.class} term={`${CLASS_LABEL[f.class]} klase`} value={formatPrice(f.price_eur)} note="par vienu vietu" />
            ))}
          </dl>
        )}
        {multi && (
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 text-sm sm:grid-cols-4">
            <Fact
              term="Ekonomiskā klase"
              value={formatPrice(legs.reduce((sum, f) => sum + Number(f.fares.find((x) => x.class === "economy")?.price_eur ?? 0), 0))}
              note="abi lidojumi, par vienu pasažieri"
            />
            <Fact term="Brīvas vietas" value={String(Math.min(...legs.map((f) => f.free_seats)))} note="mazāk noslogotajā lidojumā" />
          </dl>
        )}
        <p className="mt-5 text-xs text-ink-3">Laiki norādīti katras lidostas vietējā laikā.</p>
      </header>

      {!blocked ? (
        <SeatPicker legs={pickerLegs} />
      ) : (
        <div className="mt-8 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
          <p className="font-semibold first-letter:uppercase">
            {multi ? `Lidojums ${blocked.flight_no}: ` : ""}
            {blocked.status === "cancelled"
              ? "lidojums ir atcelts"
              : blocked.departed
                ? "lidojums jau ir izlidojis"
                : "visas vietas ir izpārdotas"}
          </p>
          <p className="mt-1 text-sm text-ink-3">Rezervēt vairs nevar.</p>
          <Link href={backHref} className={`mt-4 inline-block text-sm ${link}`}>
            Meklēt citu variantu šajā maršrutā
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
