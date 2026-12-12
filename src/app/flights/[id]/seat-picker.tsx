"use client";

import { useActionState, useState } from "react";
import type { SeatClass, SeatInfo } from "@/lib/flights";
import { CLASS_LABEL, formatPrice, plural } from "@/lib/format";
import { MAX_SEATS_PER_BOOKING } from "@/lib/booking-rules";
import { button, field, label } from "@/components/ui";
import { bookSeats, type BookingState } from "./actions";

type Props = {
  flightId: number;
  layout: string; // piem. "ABC-DEF"; "-" ir eja
  seats: SeatInfo[];
  fares: Partial<Record<SeatClass, string>>;
};

export function SeatPicker({ flightId, layout, seats, fares }: Props) {
  const [state, formAction, pending] = useActionState<BookingState, FormData>(bookSeats.bind(null, flightId), {});
  const [picked, setPicked] = useState<string[]>([]);
  const [limitHit, setLimitHit] = useState(false);

  const takenNow = new Set(state.takenSeats ?? []);
  const isTaken = (s: SeatInfo) => s.taken || takenNow.has(s.seat_no);
  const bySeatNo = new Map(seats.map((s) => [s.seat_no, s]));
  const selected = picked.map((no) => bySeatNo.get(no)).filter((s): s is SeatInfo => !!s && !isTaken(s));
  const total = selected.reduce((sum, s) => sum + Number(fares[s.class] ?? 0), 0);
  const count = selected.length;

  function toggle(seatNo: string) {
    if (picked.includes(seatNo)) {
      setPicked(picked.filter((s) => s !== seatNo));
      setLimitHit(false);
    } else if (count >= MAX_SEATS_PER_BOOKING) {
      setLimitHit(true);
    } else {
      setPicked([...picked, seatNo]);
    }
  }

  // Režģa kolonnas no izkārtojuma: rindas numurs + burti, eja kā šaura kolonna ar rindas numuru.
  const columns = layout.split("");
  const gridTemplateColumns = columns.map((c) => (c === "-" ? "1.75rem" : "2.25rem")).join(" ");
  const rows = [...new Set(seats.map((s) => s.row_no))];
  const businessRows = new Set(seats.filter((s) => s.class === "business").map((s) => s.row_no));
  const freeCount = seats.filter((s) => !isTaken(s)).length;

  return (
    <div className="mt-8 grid gap-6 pb-24 lg:grid-cols-[auto_1fr] lg:items-start lg:pb-0">
      {/* ── Sēdvietu karte ── */}
      <section aria-labelledby="seatmap-title" className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
        <Step n={1} title="Izvēlies sēdvietas" id="seatmap-title" />
        <p className="mt-1 text-sm text-ink-3">
          {freeCount} brīvas · līdz {MAX_SEATS_PER_BOOKING} vietām vienā rezervācijā
        </p>
        <Legend hasBusiness={businessRows.size > 0} fares={fares} />

        {/* Lidmašīnas korpuss: noapaļots priekšgals, sēdvietas rindās, eja ar rindu numuriem */}
        <div className="mt-6 flex justify-center">
          <div className="rounded-t-[7rem] rounded-b-[2.5rem] border border-line bg-paper px-4 pt-16 pb-6 sm:px-6">
            <p className="mb-4 text-center text-[0.6875rem] font-medium tracking-[0.2em] text-ink-3 uppercase">Priekšgals</p>
            <div className="grid justify-center gap-y-1.5" style={{ gridTemplateColumns, columnGap: "0.375rem" }}>
              {columns.map((c, i) => (
                <span key={i} aria-hidden className="pb-1 text-center font-mono text-xs text-ink-3">
                  {c === "-" ? "" : c}
                </span>
              ))}
              {rows.map((row) => (
                <div key={row} className={`contents ${row === Math.max(...businessRows) + 1 ? "[&>*]:mt-3" : ""}`}>
                  {columns.map((c, i) => {
                    if (c === "-")
                      return (
                        <span key={i} aria-hidden className="self-center text-center font-mono text-[0.6875rem] text-ink-4 tabular-nums">
                          {row}
                        </span>
                      );
                    const seat = bySeatNo.get(`${row}${c}`);
                    return (
                      <div key={i} className="size-9">
                        {seat && (
                          <SeatButton
                            seat={seat}
                            taken={isTaken(seat)}
                            selected={picked.includes(seat.seat_no) && !isTaken(seat)}
                            justTaken={takenNow.has(seat.seat_no)}
                            onToggle={() => toggle(seat.seat_no)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Pasažieri, kontakti, apmaksa ── */}
      <section
        id="booking-form"
        aria-labelledby="booking-title"
        className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:overscroll-contain"
      >
        <Step n={2} title="Pasažieri un kontakti" id="booking-title" />

        <div aria-live="polite" className="mt-3">
          {count === 0 ? (
            <p className="rounded-lg bg-well px-4 py-3 text-sm text-ink-2">Izvēlies vienu vai vairākas brīvas vietas kartē.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {selected.map((s) => (
                <li key={s.seat_no}>
                  <button
                    type="button"
                    onClick={() => toggle(s.seat_no)}
                    aria-label={`Noņemt vietu ${s.seat_no}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-amber-soft pr-2 pl-3 font-mono text-sm font-semibold text-amber-ink hover:bg-amber/25"
                  >
                    {s.seat_no}
                    <span aria-hidden className="font-sans text-base leading-none">×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {limitHit && (
            <p className="mt-2 text-sm text-amber-ink" role="status">
              Vienā rezervācijā var būt līdz {MAX_SEATS_PER_BOOKING} vietām. Lielākai grupai izveido vēl vienu rezervāciju.
            </p>
          )}
        </div>

        <form action={formAction} className="mt-5 space-y-6">
          {count > 0 && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-semibold">Pasažieri, kā vārds rakstīts pasē</legend>
              {selected.map((s, i) => {
                const err = state.fieldErrors?.passengers?.[s.seat_no];
                const id = `passenger-${s.seat_no}`;
                return (
                  <div key={s.seat_no}>
                    <input type="hidden" name="seat_no" value={s.seat_no} />
                    <label htmlFor={id} className={`flex items-baseline justify-between gap-3 ${label}`}>
                      <span>
                        {i + 1}. pasažieris · vieta <span className="font-mono">{s.seat_no}</span>
                      </span>
                      <span className="font-normal text-ink-3">
                        {CLASS_LABEL[s.class]} · {formatPrice(fares[s.class] ?? 0)}
                      </span>
                    </label>
                    <input
                      id={id}
                      name="passenger_name"
                      required
                      maxLength={100}
                      autoComplete={i === 0 ? "name" : "off"}
                      defaultValue={state.values?.passengers[s.seat_no]}
                      aria-invalid={Boolean(err)}
                      aria-describedby={err ? `${id}-error` : undefined}
                      className={field}
                    />
                    {err && <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">{err}</p>}
                  </div>
                );
              })}
            </fieldset>
          )}

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-semibold">Kontaktpersona</legend>
            <TextField name="name" label="Vārds un uzvārds" autoComplete="name" required defaultValue={state.values?.name} error={state.fieldErrors?.name} />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField name="email" label="E-pasts" type="email" autoComplete="email" required defaultValue={state.values?.email} error={state.fieldErrors?.email} hint="Vajadzīgs rezervācijas atcelšanai" />
              <TextField name="phone" label="Tālrunis" type="tel" autoComplete="tel" defaultValue={state.values?.phone} error={state.fieldErrors?.phone} hint="Nav obligāts" />
            </div>
          </fieldset>

          {(state.error || state.fieldErrors?.seats) && (
            <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
              {state.error ?? state.fieldErrors?.seats}
            </p>
          )}

          <div className="rounded-xl bg-well p-4">
            {count > 0 && (
              <ul className="mb-3 space-y-1 border-b border-line pb-3 text-sm text-ink-2">
                {(["business", "economy"] as const).map((cls) => {
                  const n = selected.filter((s) => s.class === cls).length;
                  if (!n) return null;
                  return (
                    <li key={cls} className="flex justify-between tabular-nums">
                      <span>
                        {CLASS_LABEL[cls]} klase × {n}
                      </span>
                      <span>{formatPrice(n * Number(fares[cls] ?? 0))}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex items-baseline justify-between">
              <span className="font-medium">Kopā</span>
              <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatPrice(total)}</span>
            </div>
            <p className="mt-1 text-xs text-ink-3">Maksājums ir simulēts: bankas karte netiek prasīta.</p>
          </div>

          <button type="submit" disabled={count === 0 || pending} className={`${button.primary} h-12 w-full text-base`}>
            {pending ? (
              <>
                <Spinner /> Rezervē…
              </>
            ) : count === 0 ? (
              "Izvēlies vietu, lai turpinātu"
            ) : (
              `Rezervēt ${count} ${plural(count, "vietu", "vietas")} · ${formatPrice(total)}`
            )}
          </button>
        </form>
      </section>

      {/* ── Mobilajā: izvēle un summa vienmēr redzama ── */}
      <div
        className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 px-4 py-3 backdrop-blur-md transition-transform duration-300 ease-out lg:hidden ${
          count > 0 ? "translate-y-0" : "translate-y-full"
        }`}
        aria-hidden={count === 0}
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-sm text-ink-3">
              {count} {plural(count, "vieta", "vietas")}: <span className="font-mono text-ink-2">{selected.map((s) => s.seat_no).join(", ")}</span>
            </p>
            <p className="text-lg font-semibold tabular-nums">{formatPrice(total)}</p>
          </div>
          <a href="#booking-form" tabIndex={count === 0 ? -1 : undefined} className={button.primary}>
            Turpināt
          </a>
        </div>
      </div>
    </div>
  );
}

function Step({ n, title, id }: { n: number; title: string; id: string }) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
      <span aria-hidden className="grid size-6 place-items-center rounded-full bg-ink font-mono text-xs text-white">{n}</span>
      {title}
    </h2>
  );
}

function TextField({
  name,
  label: text,
  error,
  hint,
  ...input
}: { name: string; label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <div>
      <label htmlFor={name} className={label}>
        {text}
      </label>
      <input id={name} name={name} {...input} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={field} />
      {hint && !error && <p id={`${name}-hint`} className="mt-1.5 text-xs text-ink-3">{hint}</p>}
      {error && <p id={`${name}-error`} className="mt-1.5 text-sm text-danger">{error}</p>}
    </div>
  );
}

function SeatButton({
  seat,
  taken,
  selected,
  justTaken,
  onToggle,
}: {
  seat: SeatInfo;
  taken: boolean;
  selected: boolean;
  justTaken: boolean;
  onToggle: () => void;
}) {
  const business = seat.class === "business";
  const look = taken
    ? `cursor-not-allowed bg-ink/[0.07] text-ink-4 ${justTaken ? "ring-2 ring-danger/50" : ""}`
    : selected
      ? "bg-amber text-ink shadow-[inset_0_-2px_0_rgb(0_0_0/0.15)]"
      : business
        ? "bg-sea-soft text-sea shadow-[inset_0_0_0_1px_rgb(29_90_133/0.25)] hover:shadow-[inset_0_0_0_2px_var(--color-sea)]"
        : "bg-card text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:shadow-[inset_0_0_0_2px_var(--color-ink-2)]";
  return (
    <button
      type="button"
      disabled={taken}
      aria-pressed={selected}
      aria-label={`Vieta ${seat.seat_no}, ${CLASS_LABEL[seat.class].toLowerCase()} klase, ${taken ? "aizņemta" : selected ? "izvēlēta" : "brīva"}`}
      onClick={onToggle}
      className={`relative size-9 rounded-t-lg rounded-b-md font-mono text-[0.6875rem] font-semibold tabular-nums transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-95 ${look}`}
    >
      {taken ? (
        <svg viewBox="0 0 12 12" className="mx-auto size-3" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="m3 3 6 6M9 3 3 9" />
        </svg>
      ) : (
        seat.seat_no
      )}
    </button>
  );
}

function Legend({ hasBusiness, fares }: { hasBusiness: boolean; fares: Partial<Record<SeatClass, string>> }) {
  const item = (cls: string, text: string) => (
    <li className="flex items-center gap-2">
      <span aria-hidden className={`inline-block size-4 rounded-t-[5px] rounded-b-[3px] ${cls}`} />
      {text}
    </li>
  );
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-2">
      {item("bg-card shadow-[inset_0_0_0_1px_var(--color-line-strong)]", `Ekonomiskā${fares.economy ? ` · ${formatPrice(fares.economy)}` : ""}`)}
      {hasBusiness && item("bg-sea-soft shadow-[inset_0_0_0_1px_rgb(29_90_133/0.25)]", `Biznesa${fares.business ? ` · ${formatPrice(fares.business)}` : ""}`)}
      {item("bg-amber", "Izvēlēta")}
      {item("bg-ink/[0.07]", "Aizņemta")}
    </ul>
  );
}

function Spinner() {
  return <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />;
}
