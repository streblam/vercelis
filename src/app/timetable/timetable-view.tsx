"use client";

import { useState } from "react";
import Link from "next/link";
import type { TimetableRow } from "@/lib/flights";
import { formatMinutes, formatPrice, WEEKDAYS, WEEKDAY_NAMES } from "@/lib/format";
import { field } from "@/components/ui";

const HUB = "RIX";

type Group = { key: string; from: { code: string; city: string }; to: { code: string; city: string }; rows: TimetableRow[] };

/** Laika tabula pa maršrutiem (turp un atpakaļ kopā) ar meklēšanu pēc pilsētas, koda vai reisa numura. */
export function TimetableView({ rows }: { rows: TimetableRow[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase("lv");

  const groups = new Map<string, Group>();
  for (const r of rows) {
    // Pāris: Rīga vienmēr pirmā, citādi pēc alfabēta; turp un atpakaļ vienā grupā.
    const a = { code: r.origin, city: r.origin_city };
    const b = { code: r.destination, city: r.destination_city };
    const [from, to] = b.code === HUB || (a.code !== HUB && b.city.localeCompare(a.city, "lv") < 0) ? [b, a] : [a, b];
    const key = `${from.code}-${to.code}`;
    const g = groups.get(key) ?? { key, from, to, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  const all = [...groups.values()].sort(
    (a, b) => Number(b.from.code === HUB) - Number(a.from.code === HUB) || a.from.city.localeCompare(b.from.city, "lv") || a.to.city.localeCompare(b.to.city, "lv"),
  );
  const visible = q
    ? all.filter((g) => [g.from.city, g.from.code, g.to.city, g.to.code, ...g.rows.map((r) => r.flight_no)].some((s) => s.toLocaleLowerCase("lv").includes(q)))
    : all;
  for (const g of all) g.rows.sort((a, b) => Number(b.origin === g.from.code) - Number(a.origin === g.from.code) || a.departure_local.localeCompare(b.departure_local));

  return (
    <>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div className="w-full sm:w-80">
          <label htmlFor="tt-search" className="sr-only">Meklēt galamērķi vai reisu</label>
          <div className="relative">
            <svg viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 mt-[3px] size-4 -translate-y-1/2 text-ink-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3 3" />
            </svg>
            <input
              id="tt-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pilsēta, kods vai reiss"
              className={`${field} pl-9`}
            />
          </div>
        </div>
        <p className="text-sm text-ink-3" aria-live="polite">
          {visible.length} no {all.length} maršrutiem · {rows.length} laika tabulas ieraksti
        </p>
      </div>

      {visible.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
          <p className="font-semibold">Nekas netika atrasts</p>
          <p className="mt-1 text-sm text-ink-3">Pamēģini citu pilsētu, lidostas kodu (piem. LGW) vai reisa numuru (piem. VL129).</p>
          <button type="button" onClick={() => setQuery("")} className="mt-4 text-sm font-medium text-sea underline underline-offset-2">
            Notīrīt meklēšanu
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {visible.map((g) => (
            <section key={g.key} aria-labelledby={`tt-${g.key}`} className="overflow-hidden rounded-xl bg-card shadow-card">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
                <h2 id={`tt-${g.key}`} className="font-semibold">
                  {g.from.city} ⇄ {g.to.city}
                  <span className="ml-2 font-mono text-sm font-normal text-ink-3">
                    {g.from.code}–{g.to.code}
                  </span>
                </h2>
                <Link href={`/?from=${g.from.code}&to=${g.to.code}`} className="text-sm font-medium text-sea hover:underline">
                  Cenas un datumi →
                </Link>
              </header>
              <ul className="divide-y divide-line">
                {g.rows.map((r) => (
                  <li
                    key={r.schedule_id}
                    className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 px-5 py-3 text-sm md:grid-cols-[5rem_11rem_9rem_1fr_9rem_5rem] md:items-center"
                  >
                    <span className="font-mono font-semibold text-ink-2">{r.flight_no}</span>
                    <span className="text-right text-ink-2 md:order-none md:text-left">
                      {r.origin_city} → {r.destination_city}
                    </span>
                    <span className="font-mono tabular-nums">
                      <span className="font-semibold">{r.departure_local}</span>
                      <span className="text-ink-3"> – {r.arrival_local}</span>
                      {r.arrival_next_day && <sup className="ml-0.5 font-sans text-xs font-semibold text-amber-ink">+1</sup>}
                      <span className="ml-2 font-sans text-xs text-ink-3 md:hidden">{formatMinutes(r.duration_minutes)}</span>
                    </span>
                    <ul className="flex justify-end gap-1 md:justify-start" aria-label={`Lido: ${r.days_of_week.map((d) => WEEKDAY_NAMES[d - 1]).join(", ")}`}>
                      {WEEKDAYS.map((label, i) => {
                        const on = r.days_of_week.includes(i + 1);
                        return (
                          <li
                            key={label}
                            aria-hidden
                            className={`grid h-6 min-w-7 place-items-center rounded-md px-1 text-[0.6875rem] font-semibold ${on ? "bg-ink text-white" : "text-ink-4"}`}
                          >
                            {label}
                          </li>
                        );
                      })}
                    </ul>
                    <span className="hidden text-ink-3 md:block">
                      {r.aircraft_model}
                      <span className="block text-xs">{formatMinutes(r.duration_minutes)}</span>
                    </span>
                    <span className="hidden text-right font-semibold tabular-nums md:block">{formatPrice(r.base_price_eur)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
