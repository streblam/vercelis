"use client";

import { useActionState, useState } from "react";
import type { Seat } from "@/lib/flights";
import { bookSeat, type BookingState } from "./actions";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export function SeatPicker({ flightId, seats }: { flightId: number; seats: Seat[] }) {
  const [state, formAction, pending] = useActionState<BookingState, FormData>(
    bookSeat.bind(null, flightId),
    {},
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Ja serveris pateica, ka vietu kāds paspēja aizņemt, to rādām kā aizņemtu un noņemam izvēli.
  const takenNow = state.takenSeatId;
  const isTaken = (s: Seat) => s.taken || s.id === takenNow;
  const selected = seats.find((s) => s.id === selectedId && !isTaken(s)) ?? null;

  const bySeatNo = new Map(seats.map((s) => [s.seat_no, s]));
  const rows = [...new Set(seats.map((s) => parseInt(s.seat_no, 10)))].sort((a, b) => a - b);

  const field =
    "mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base focus:border-sky-600 focus:outline-2 focus:outline-sky-600/30 aria-invalid:border-red-600";

  return (
    <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-start">
      {/* Sēdvietu karte */}
      <section aria-labelledby="seatmap-title" className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
        <h2 id="seatmap-title" className="mb-3 font-semibold">
          Izvēlies sēdvietu
        </h2>
        <Legend />
        <div className="mt-4 grid grid-cols-[1.5rem_repeat(3,2.25rem)_1.25rem_repeat(3,2.25rem)] gap-1.5 justify-center">
          <span />
          {LETTERS.slice(0, 3).map((l) => (
            <span key={l} className="text-center text-xs text-zinc-500">{l}</span>
          ))}
          <span />
          {LETTERS.slice(3).map((l) => (
            <span key={l} className="text-center text-xs text-zinc-500">{l}</span>
          ))}

          {rows.map((row) => (
            <Row key={row}>
              <span className="self-center text-right text-xs tabular-nums text-zinc-500">{row}</span>
              {LETTERS.map((letter, i) => {
                const seat = bySeatNo.get(`${row}${letter}`);
                return (
                  <SeatCell key={letter} aisleBefore={i === 3}>
                    {seat && (
                      <SeatButton
                        seat={seat}
                        taken={isTaken(seat)}
                        selected={selected?.id === seat.id}
                        onSelect={() => setSelectedId(seat.id)}
                      />
                    )}
                  </SeatCell>
                );
              })}
            </Row>
          ))}
        </div>
      </section>

      {/* Pasažiera dati */}
      <section aria-labelledby="passenger-title" className="rounded-xl border border-zinc-200 bg-white p-5 md:sticky md:top-6">
        <h2 id="passenger-title" className="font-semibold">
          Pasažiera dati
        </h2>
        <p className="mt-1 text-sm text-zinc-600" aria-live="polite">
          {selected
            ? `Izvēlētā vieta: ${selected.seat_no} (${selected.class === "business" ? "biznesa klase" : "ekonomiskā klase"})`
            : "Vispirms izvēlies brīvu vietu kartē."}
        </p>

        <form action={formAction} className="mt-5 space-y-4">
          <input type="hidden" name="seat_id" value={selected?.id ?? ""} />

          <div>
            <label htmlFor="name" className="text-sm font-medium text-zinc-700">
              Vārds un uzvārds
            </label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              required
              maxLength={100}
              defaultValue={state.values?.name}
              aria-invalid={Boolean(state.fieldErrors?.name)}
              aria-describedby={state.fieldErrors?.name ? "name-error" : undefined}
              className={field}
            />
            {state.fieldErrors?.name && (
              <p id="name-error" className="mt-1 text-sm text-red-700">{state.fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="email" className="text-sm font-medium text-zinc-700">
              E-pasts
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={state.values?.email}
              aria-invalid={Boolean(state.fieldErrors?.email)}
              aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
              className={field}
            />
            {state.fieldErrors?.email && (
              <p id="email-error" className="mt-1 text-sm text-red-700">{state.fieldErrors.email}</p>
            )}
          </div>

          {(state.error || state.fieldErrors?.seat) && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
              {state.error ?? state.fieldErrors?.seat}
            </p>
          )}

          <button
            type="submit"
            disabled={!selected || pending}
            className="w-full rounded-lg bg-zinc-900 px-5 py-2.5 font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            {pending ? "Rezervē…" : selected ? `Rezervēt vietu ${selected.seat_no}` : "Rezervēt vietu"}
          </button>
        </form>
      </section>
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="contents">{children}</div>;
}

function SeatCell({ aisleBefore, children }: { aisleBefore: boolean; children: React.ReactNode }) {
  return (
    <>
      {aisleBefore && <span aria-hidden />}
      <div className="size-9">{children}</div>
    </>
  );
}

function SeatButton({
  seat,
  taken,
  selected,
  onSelect,
}: {
  seat: Seat;
  taken: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const business = seat.class === "business";
  const base =
    "size-9 rounded-md border text-[0.6875rem] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600";
  const look = taken
    ? "cursor-not-allowed border-zinc-200 bg-zinc-200 text-zinc-400 line-through"
    : selected
      ? "border-sky-700 bg-sky-700 text-white"
      : business
        ? "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500"
        : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500";

  return (
    <button
      type="button"
      disabled={taken}
      aria-pressed={selected}
      aria-label={`Vieta ${seat.seat_no}, ${business ? "biznesa klase" : "ekonomiskā klase"}, ${taken ? "aizņemta" : "brīva"}`}
      onClick={onSelect}
      className={`${base} ${look}`}
    >
      {seat.seat_no}
    </button>
  );
}

function Legend() {
  const item = (cls: string, label: string) => (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={`inline-block size-3.5 rounded border ${cls}`} />
      {label}
    </li>
  );
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
      {item("border-zinc-300 bg-white", "Brīva")}
      {item("border-amber-300 bg-amber-50", "Biznesa klase")}
      {item("border-sky-700 bg-sky-700", "Izvēlēta")}
      {item("border-zinc-200 bg-zinc-200", "Aizņemta")}
    </ul>
  );
}
