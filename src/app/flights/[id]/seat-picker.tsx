"use client";

import { useActionState, useState } from "react";
import type { SeatClass, SeatInfo } from "@/lib/flights";
import { CLASS_LABEL, formatPrice } from "@/lib/format";
import { MAX_SEATS_PER_BOOKING } from "@/lib/booking-rules";
import { bookSeats, type BookingState } from "./actions";

type Props = {
  flightId: number;
  layout: string; // piem. "ABC-DEF"; "-" ir eja
  seats: SeatInfo[];
  fares: Partial<Record<SeatClass, string>>;
};

const field =
  "mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base focus:border-sky-600 focus:outline-2 focus:outline-sky-600/30 aria-invalid:border-red-600";

export function SeatPicker({ flightId, layout, seats, fares }: Props) {
  const [state, formAction, pending] = useActionState<BookingState, FormData>(bookSeats.bind(null, flightId), {});
  const [picked, setPicked] = useState<string[]>([]);
  const [limitHit, setLimitHit] = useState(false);

  const takenNow = new Set(state.takenSeats ?? []);
  const isTaken = (s: SeatInfo) => s.taken || takenNow.has(s.seat_no);
  const bySeatNo = new Map(seats.map((s) => [s.seat_no, s]));
  const selected = picked.map((no) => bySeatNo.get(no)).filter((s): s is SeatInfo => !!s && !isTaken(s));
  const total = selected.reduce((sum, s) => sum + Number(fares[s.class] ?? 0), 0);

  function toggle(seatNo: string) {
    if (picked.includes(seatNo)) {
      setPicked(picked.filter((s) => s !== seatNo));
      setLimitHit(false);
    } else if (selected.length >= MAX_SEATS_PER_BOOKING) {
      setLimitHit(true);
    } else {
      setPicked([...picked, seatNo]);
    }
  }

  // Režģa kolonnas no izkārtojuma: rindas numurs + burti, eja kā šaura tukša kolonna.
  const columns = layout.split("");
  const gridTemplateColumns = ["1.5rem", ...columns.map((c) => (c === "-" ? "1.25rem" : "2.25rem"))].join(" ");
  const rows = [...new Set(seats.map((s) => s.row_no))];

  return (
    <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-start">
      {/* ── Sēdvietu karte ── */}
      <section aria-labelledby="seatmap-title" className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
        <h2 id="seatmap-title" className="font-semibold">Izvēlies sēdvietas</h2>
        <p className="mt-1 mb-3 text-xs text-zinc-500">Līdz {MAX_SEATS_PER_BOOKING} vietām vienā rezervācijā.</p>
        <Legend hasBusiness={seats.some((s) => s.class === "business")} />
        <div className="mt-4 grid justify-center gap-1.5" style={{ gridTemplateColumns }}>
          <span />
          {columns.map((c, i) => (
            <span key={i} className="text-center text-xs text-zinc-500">{c === "-" ? "" : c}</span>
          ))}
          {rows.map((row) => (
            <div key={row} className="contents">
              <span className="self-center text-right text-xs tabular-nums text-zinc-500">{row}</span>
              {columns.map((c, i) => {
                if (c === "-") return <span key={i} aria-hidden />;
                const seat = bySeatNo.get(`${row}${c}`);
                return (
                  <div key={i} className="size-9">
                    {seat && (
                      <SeatButton
                        seat={seat}
                        taken={isTaken(seat)}
                        selected={picked.includes(seat.seat_no) && !isTaken(seat)}
                        onToggle={() => toggle(seat.seat_no)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {/* ── Rezervācijas forma ── */}
      <section aria-labelledby="booking-title" className="rounded-xl border border-zinc-200 bg-white p-5 md:sticky md:top-6">
        <h2 id="booking-title" className="font-semibold">Rezervācija</h2>
        <p className="mt-1 text-sm text-zinc-600" aria-live="polite">
          {selected.length === 0
            ? "Vispirms izvēlies brīvu vietu kartē."
            : `Izvēlētas vietas: ${selected.map((s) => s.seat_no).join(", ")}`}
        </p>
        {limitHit && (
          <p className="mt-1 text-sm text-amber-800" role="status">
            Vienā rezervācijā var būt līdz {MAX_SEATS_PER_BOOKING} vietām.
          </p>
        )}

        <form action={formAction} className="mt-5 space-y-5">
          {/* Pasažieri: viens katrai izvēlētajai vietai */}
          {selected.length > 0 && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-semibold text-zinc-800">Pasažieri</legend>
              {selected.map((s, i) => {
                const err = state.fieldErrors?.passengers?.[s.seat_no];
                const id = `passenger-${s.seat_no}`;
                return (
                  <div key={s.seat_no}>
                    <input type="hidden" name="seat_no" value={s.seat_no} />
                    <label htmlFor={id} className="flex justify-between text-sm font-medium text-zinc-700">
                      <span>
                        {i + 1}. pasažieris · vieta {s.seat_no}
                      </span>
                      <span className="font-normal text-zinc-500">
                        {CLASS_LABEL[s.class]} · {formatPrice(fares[s.class] ?? 0)}
                      </span>
                    </label>
                    <input
                      id={id}
                      name="passenger_name"
                      required
                      maxLength={100}
                      placeholder="Vārds Uzvārds kā pasē"
                      defaultValue={state.values?.passengers[s.seat_no]}
                      aria-invalid={Boolean(err)}
                      aria-describedby={err ? `${id}-error` : undefined}
                      className={field}
                    />
                    {err && <p id={`${id}-error`} className="mt-1 text-sm text-red-700">{err}</p>}
                  </div>
                );
              })}
            </fieldset>
          )}

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-semibold text-zinc-800">Kontaktinformācija</legend>
            <TextField name="name" label="Vārds un uzvārds" autoComplete="name" required defaultValue={state.values?.name} error={state.fieldErrors?.name} />
            <TextField name="email" label="E-pasts" type="email" autoComplete="email" required defaultValue={state.values?.email} error={state.fieldErrors?.email} />
            <TextField name="phone" label="Tālrunis (nav obligāts)" type="tel" autoComplete="tel" defaultValue={state.values?.phone} error={state.fieldErrors?.phone} />
          </fieldset>

          {(state.error || state.fieldErrors?.seats) && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
              {state.error ?? state.fieldErrors?.seats}
            </p>
          )}

          <div className="flex items-baseline justify-between border-t border-zinc-200 pt-4">
            <span className="text-sm text-zinc-600">Kopā</span>
            <span className="text-xl font-semibold tabular-nums">{formatPrice(total)}</span>
          </div>
          <p className="-mt-3 text-xs text-zinc-500">Maksājums ir simulēts: karte netiek prasīta.</p>

          <button
            type="submit"
            disabled={selected.length === 0 || pending}
            className="w-full rounded-lg bg-zinc-900 px-5 py-2.5 font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            {pending
              ? "Rezervē…"
              : selected.length === 0
                ? "Rezervēt"
                : `Rezervēt ${selected.length} ${selected.length === 1 ? "vietu" : "vietas"} un apmaksāt`}
          </button>
        </form>
      </section>
    </div>
  );
}

function TextField({
  name,
  label,
  error,
  ...input
}: { name: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-medium text-zinc-700">{label}</label>
      <input
        id={name}
        name={name}
        {...input}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className={field}
      />
      {error && <p id={`${name}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

function SeatButton({ seat, taken, selected, onToggle }: { seat: SeatInfo; taken: boolean; selected: boolean; onToggle: () => void }) {
  const business = seat.class === "business";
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
      aria-label={`Vieta ${seat.seat_no}, ${CLASS_LABEL[seat.class].toLowerCase()} klase, ${taken ? "aizņemta" : "brīva"}`}
      onClick={onToggle}
      className={`size-9 rounded-md border text-[0.6875rem] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${look}`}
    >
      {seat.seat_no}
    </button>
  );
}

function Legend({ hasBusiness }: { hasBusiness: boolean }) {
  const item = (cls: string, label: string) => (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={`inline-block size-3.5 rounded border ${cls}`} />
      {label}
    </li>
  );
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
      {item("border-zinc-300 bg-white", "Brīva")}
      {hasBusiness && item("border-amber-300 bg-amber-50", "Biznesa klase")}
      {item("border-sky-700 bg-sky-700", "Izvēlēta")}
      {item("border-zinc-200 bg-zinc-200", "Aizņemta")}
    </ul>
  );
}
