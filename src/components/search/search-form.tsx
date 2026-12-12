"use client";

import { useState } from "react";
import type { Airport } from "@/lib/flights";
import { button, field, label } from "../ui";

type Props = {
  airports: Airport[];
  connections: Record<string, string[]>;
  origin: string;
  destination?: string;
  date?: string;
  today: string;
  maxDate: string;
};

/** Meklēšana: no → uz → datums. Galamērķi sadalīti: tiešie reisi un ar vienu pārsēšanos. */
export function SearchForm({ airports, connections, origin: initialOrigin, destination: initialDestination, date, today, maxDate }: Props) {
  const [origin, setOrigin] = useState(initialOrigin);
  const [destination, setDestination] = useState(initialDestination ?? "");
  const byCode = new Map(airports.map((a) => [a.code, a]));
  const origins = airports.filter((a) => connections[a.code]?.length);
  // Tiešie galamērķi un tie, uz kuriem var aizlidot ar vienu pārsēšanos.
  const reach = (from: string) => {
    const direct = new Set(connections[from] ?? []);
    const oneStop = new Set([...direct].flatMap((x) => connections[x] ?? []).filter((c) => c !== from && !direct.has(c)));
    return { direct, oneStop };
  };
  const toAirports = (codes: Set<string>) =>
    [...codes].map((c) => byCode.get(c)).filter((a): a is Airport => !!a).sort((a, b) => a.city.localeCompare(b.city, "lv"));
  const { direct, oneStop } = reach(origin);
  const canReach = (from: string, to: string) => reach(from).direct.has(to) || reach(from).oneStop.has(to);
  const canSwap = Boolean(destination) && canReach(destination, origin);

  function changeOrigin(code: string) {
    setOrigin(code);
    if (destination && !canReach(code, destination)) setDestination("");
  }

  return (
    <form
      action="/"
      method="get"
      className="grid gap-3 rounded-2xl bg-card p-4 text-ink shadow-raised sm:p-5 md:grid-cols-[1fr_auto_1fr_11rem_auto] md:items-end md:gap-2 lg:gap-3"
    >
      <AirportSelect id="from" name="from" title="No" value={origin} onChange={changeOrigin} airports={origins} />

      <button
        type="button"
        onClick={() => {
          setOrigin(destination);
          setDestination(origin);
        }}
        disabled={!canSwap}
        aria-label="Samainīt vietām izlidošanas un galamērķa lidostu"
        title="Samainīt vietām"
        className="mx-auto -my-1 grid size-10 place-items-center rounded-full border border-line-strong bg-card text-ink-2 transition-[transform,background-color] duration-200 ease-out hover:bg-well active:scale-95 disabled:text-ink-4 md:mb-0.5"
      >
        <svg viewBox="0 0 20 20" className="size-4 rotate-90 md:rotate-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 7h12l-3-3M16 13H4l3 3" />
        </svg>
      </button>

      <AirportSelect
        id="to"
        name="to"
        title="Uz"
        value={destination}
        onChange={setDestination}
        airports={toAirports(direct)}
        oneStop={toAirports(oneStop)}
        emptyLabel="Jebkurš galamērķis"
      />

      <div>
        <label htmlFor="date" className={label}>Datums</label>
        <input id="date" type="date" name="date" min={today} max={maxDate} defaultValue={date ?? ""} className={field} />
      </div>

      <button type="submit" className={`${button.primary} md:px-6`}>
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.5 13.5 3 3" />
        </svg>
        Meklēt
      </button>
    </form>
  );
}

function AirportSelect({
  id,
  name,
  title,
  value,
  onChange,
  airports,
  oneStop = [],
  emptyLabel,
}: {
  id: string;
  name: string;
  title: string;
  value: string;
  onChange: (code: string) => void;
  airports: Airport[];
  oneStop?: Airport[];
  emptyLabel?: string;
}) {
  const option = (a: Airport) => (
    <option key={a.code} value={a.code}>
      {a.city} · {a.code}
    </option>
  );
  return (
    <div>
      <label htmlFor={id} className={label}>{title}</label>
      <div className="relative">
        <select
          id={id}
          name={value ? name : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${field} appearance-none pr-9 font-medium`}
        >
          {emptyLabel && <option value="">{emptyLabel}</option>}
          {oneStop.length > 0 ? (
            <>
              <optgroup label="Tiešie reisi">{airports.map(option)}</optgroup>
              <optgroup label="Ar pārsēšanos">{oneStop.map(option)}</optgroup>
            </>
          ) : (
            airports.map(option)
          )}
        </select>
        <svg viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 right-3 mt-[3px] size-4 -translate-y-1/2 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 8 4 4 4-4" />
        </svg>
      </div>
    </div>
  );
}
