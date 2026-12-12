import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getTimetable } from "@/lib/flights";
import { formatPrice, WEEKDAYS, WEEKDAY_NAMES } from "@/lib/format";

export const metadata = { title: "Laika tabula" };

export default function TimetablePage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-semibold tracking-tight">Laika tabula</h1>
      <p className="mt-2 mb-8 text-zinc-600">
        Visi VL Air reisi: kurās dienās un cikos tie lido. Laiki norādīti katras lidostas vietējā laikā.
      </p>
      <Suspense fallback={<div aria-hidden className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white" />}>
        <Timetable />
      </Suspense>
    </main>
  );
}

function duration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

async function Timetable() {
  await connection();
  const rows = await getTimetable();

  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="border-b border-zinc-200 text-left text-xs text-zinc-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Reiss</th>
            <th scope="col" className="px-4 py-3 font-medium">Maršruts</th>
            <th scope="col" className="px-4 py-3 font-medium">Laiks</th>
            <th scope="col" className="px-4 py-3 font-medium">Dienas</th>
            <th scope="col" className="px-4 py-3 font-medium">Lidmašīna</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Bāzes cena</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((r) => (
            <tr key={r.schedule_id}>
              <td className="px-4 py-3 font-mono font-semibold">{r.flight_no}</td>
              <td className="px-4 py-3">
                <Link
                  href={`/?from=${r.origin}&to=${r.destination}`}
                  className="hover:underline"
                  title="Rādīt šī maršruta lidojumus"
                >
                  {r.origin_city} → {r.destination_city}
                </Link>
                <div className="text-xs text-zinc-500">{r.origin} → {r.destination}</div>
              </td>
              <td className="px-4 py-3 tabular-nums">
                {r.departure_local} – {r.arrival_local}
                {r.arrival_next_day && <sup className="ml-0.5 text-xs text-amber-700">+1</sup>}
                <div className="text-xs text-zinc-500">{duration(r.duration_minutes)}</div>
              </td>
              <td className="px-4 py-3">
                <ul className="flex gap-1" aria-label={`Lido: ${r.days_of_week.map((d) => WEEKDAY_NAMES[d - 1]).join(", ")}`}>
                  {WEEKDAYS.map((label, i) => {
                    const on = r.days_of_week.includes(i + 1);
                    return (
                      <li
                        key={label}
                        aria-hidden
                        className={`grid h-6 min-w-6 place-items-center rounded px-1 text-[0.6875rem] font-medium ${on ? "bg-sky-700 text-white" : "bg-zinc-100 text-zinc-400"}`}
                      >
                        {label}
                      </li>
                    );
                  })}
                </ul>
              </td>
              <td className="px-4 py-3 text-zinc-600">{r.aircraft_model}</td>
              <td className="px-4 py-3 text-right font-medium tabular-nums">{formatPrice(r.base_price_eur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
