"use client";

import { useActionState, useState } from "react";
import type { SeatClass, SeatInfo } from "@/lib/flights";
import { CLASS_LABEL, formatPrice, plural } from "@/lib/format";
import { MAX_SEATS_PER_BOOKING } from "@/lib/booking-rules";
import { button, field, label } from "@/components/ui";
import { bookSeats, type BookingState } from "./actions";

export type Leg = {
  flightId: number;
  flightNo: string;
  title: string; // "Rīga → Amsterdama"
  layout: string; // piem. "ABC-DEF"; "-" ir eja
  seats: SeatInfo[];
  fares: Partial<Record<SeatClass, string>>;
};

/**
 * Sēdvietu izvēle vienam lidojumam vai savienojumam. Pasažieru skaitu nosaka vietas pirmajā lidojumā;
 * pārējos lidojumos jāizvēlas tikpat vietu (1. pasažierim pirmā izvēlētā vieta katrā lidojumā utt.).
 */
export function SeatPicker({ legs }: { legs: Leg[] }) {
  const flightIds = legs.map((l) => l.flightId);
  const [state, formAction, pending] = useActionState<BookingState, FormData>(bookSeats.bind(null, flightIds), {});
  const [picked, setPicked] = useState<Record<number, string[]>>({});
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const multi = legs.length > 1;

  const takenNow = (flightId: number) => new Set((state.takenSeats ?? []).filter((t) => t.flightId === flightId).map((t) => t.seat));
  const selectedOf = (leg: Leg) => {
    const taken = takenNow(leg.flightId);
    const bySeat = new Map(leg.seats.map((s) => [s.seat_no, s]));
    return (picked[leg.flightId] ?? []).map((no) => bySeat.get(no)).filter((s): s is SeatInfo => !!s && !s.taken && !taken.has(s.seat_no));
  };
  const selections = legs.map(selectedOf);
  const count = selections[0].length; // pasažieru skaits
  const complete = count > 0 && selections.every((sel) => sel.length === count);
  const total = legs.reduce((sum, leg, i) => sum + selections[i].reduce((x, s) => x + Number(leg.fares[s.class] ?? 0), 0), 0);
  const nextIncomplete = selections.findIndex((sel, i) => i > 0 && sel.length !== count);

  function toggle(legIndex: number, seatNo: string) {
    const leg = legs[legIndex];
    const current = selections[legIndex].map((s) => s.seat_no);
    const limit = legIndex === 0 ? MAX_SEATS_PER_BOOKING : count;
    setNotice(null);
    if (current.includes(seatNo)) {
      const next = { ...picked, [leg.flightId]: current.filter((s) => s !== seatNo) };
      // Mazāk pasažieru: pārējos lidojumos liekās vietas noņemam.
      if (legIndex === 0) for (const [i, l] of legs.entries()) if (i > 0) next[l.flightId] = selections[i].map((s) => s.seat_no).slice(0, current.length - 1);
      setPicked(next);
    } else if (legIndex > 0 && count === 0) {
      setNotice("Vispirms izvēlies vietas 1. lidojumā: tur izvēlēto vietu skaits nosaka pasažieru skaitu.");
    } else if (current.length >= limit) {
      setNotice(
        legIndex === 0
          ? `Vienā rezervācijā var būt līdz ${MAX_SEATS_PER_BOOKING} pasažieriem. Lielākai grupai izveido vēl vienu rezervāciju.`
          : `Šajā lidojumā jau izvēlētas ${count} ${plural(count, "vieta", "vietas")}: tikpat, cik pasažieru. Noņem kādu, lai izvēlētos citu.`,
      );
    } else {
      setPicked({ ...picked, [leg.flightId]: [...current, seatNo] });
    }
  }

  const leg = legs[active];
  const sel = selections[active];
  const legTaken = takenNow(leg.flightId);
  const freeCount = leg.seats.filter((s) => !s.taken && !legTaken.has(s.seat_no)).length;

  return (
    <div className="mt-8 grid gap-6 pb-24 lg:grid-cols-[auto_1fr] lg:items-start lg:pb-0">
      {/* ── Sēdvietu karte ── */}
      <section id="seatmap" aria-labelledby="seatmap-title" className="scroll-mt-24 rounded-2xl bg-card p-5 shadow-card sm:p-6 lg:w-[26rem]">
        <Step n={1} title="Izvēlies sēdvietas" id="seatmap-title" />

        {multi && (
          <div role="tablist" aria-label="Lidojumi" className="mt-4 grid gap-1.5 rounded-xl bg-ink/5 p-1">
            {legs.map((l, i) => {
              const done = selections[i].length > 0 && selections[i].length === count;
              return (
                <button
                  key={l.flightId}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => {
                    setActive(i);
                    setNotice(null);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-[background-color,box-shadow] duration-150 ${
                    i === active ? "bg-card shadow-card" : "hover:bg-card/60"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {i + 1}. {l.title}
                    </span>
                    <span className="font-mono text-xs text-ink-3">{l.flightNo}</span>
                  </span>
                  <span className={`shrink-0 text-xs font-medium tabular-nums ${done ? "text-ok" : "text-ink-3"}`}>
                    {done && <span aria-hidden>✓ </span>}
                    {selections[i].length}/{i === 0 ? Math.max(count, 1) : count || "–"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <p className="mt-3 text-sm text-ink-3">
          {freeCount} brīvas ·{" "}
          {active === 0
            ? `līdz ${MAX_SEATS_PER_BOOKING} pasažieriem`
            : count > 0
              ? `izvēlies ${count} ${plural(count, "vietu", "vietas")}, pa vienai katram pasažierim`
              : "vispirms izvēlies vietas 1. lidojumā"}
        </p>
        {notice && (
          <p className="mt-2 rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber-ink" role="status">
            {notice}
          </p>
        )}
        <Legend hasBusiness={leg.seats.some((s) => s.class === "business")} fares={leg.fares} />
        <SeatMap
          key={leg.flightId}
          leg={leg}
          taken={legTaken}
          selected={sel.map((s) => s.seat_no)}
          onToggle={(seatNo) => toggle(active, seatNo)}
        />

        {multi && active === 0 && count > 0 && nextIncomplete > 0 && (
          <button type="button" onClick={() => setActive(nextIncomplete)} className={`${button.primary} mt-5 w-full`}>
            Tālāk: vietas {nextIncomplete + 1}. lidojumā →
          </button>
        )}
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
            <ul className="space-y-2">
              {legs.map((l, i) => (
                <li key={l.flightId} className="flex flex-wrap items-center gap-1.5">
                  {multi && <span className="mr-1 w-14 font-mono text-xs text-ink-3">{l.flightNo}</span>}
                  {selections[i].map((s) => (
                    <button
                      key={s.seat_no}
                      type="button"
                      onClick={() => toggle(i, s.seat_no)}
                      aria-label={`Noņemt vietu ${s.seat_no}${multi ? ` lidojumā ${l.flightNo}` : ""}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-amber-soft pr-2 pl-3 font-mono text-sm font-semibold text-amber-ink hover:bg-amber/25"
                    >
                      {s.seat_no}
                      <span aria-hidden className="font-sans text-base leading-none">×</span>
                    </button>
                  ))}
                  {i > 0 && selections[i].length < count && (
                    <button type="button" onClick={() => setActive(i)} className="text-sm font-medium text-sea underline underline-offset-2">
                      izvēlies vēl {count - selections[i].length}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <form action={formAction} className="mt-5 space-y-6">
          {legs.map((l, i) =>
            selections[i].slice(0, count).map((s) => <input key={`${l.flightId}-${s.seat_no}`} type="hidden" name={`seat_${l.flightId}`} value={s.seat_no} />),
          )}

          {count > 0 && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-semibold">Pasažieri, kā vārds rakstīts pasē</legend>
              {Array.from({ length: count }, (_, i) => {
                const err = state.fieldErrors?.passengers?.[i];
                const id = `passenger-${i}`;
                const seats = selections.map((sel) => sel[i]).filter(Boolean);
                const price = seats.reduce((sum, s, li) => sum + Number(legs[li].fares[s.class] ?? 0), 0);
                return (
                  <div key={i}>
                    <label htmlFor={id} className={`flex items-baseline justify-between gap-3 ${label}`}>
                      <span>
                        {i + 1}. pasažieris · <span className="font-mono">{seats.map((s) => s.seat_no).join(" + ")}</span>
                      </span>
                      <span className="font-normal text-ink-3">{formatPrice(price)}</span>
                    </label>
                    <input
                      id={id}
                      name="passenger_name"
                      required
                      maxLength={100}
                      autoComplete={i === 0 ? "name" : "off"}
                      defaultValue={state.values?.passengers[i]}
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
                {legs.flatMap((l, li) =>
                  (["business", "economy"] as const).map((cls) => {
                    const n = selections[li].filter((s) => s.class === cls).length;
                    if (!n) return null;
                    return (
                      <li key={`${l.flightId}-${cls}`} className="flex justify-between gap-4 tabular-nums">
                        <span>
                          {multi && <span className="font-mono text-ink-3">{l.flightNo} · </span>}
                          {CLASS_LABEL[cls]} klase × {n}
                        </span>
                        <span>{formatPrice(n * Number(l.fares[cls] ?? 0))}</span>
                      </li>
                    );
                  }),
                )}
              </ul>
            )}
            <div className="flex items-baseline justify-between">
              <span className="font-medium">Kopā</span>
              <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatPrice(total)}</span>
            </div>
            <p className="mt-1 text-xs text-ink-3">Maksājums ir simulēts: bankas karte netiek prasīta.</p>
          </div>

          <button type="submit" disabled={!complete || pending} className={`${button.primary} h-12 w-full text-base`}>
            {pending ? (
              <>
                <Spinner /> Rezervē…
              </>
            ) : count === 0 ? (
              "Izvēlies vietu, lai turpinātu"
            ) : !complete ? (
              `Izvēlies vietas ${nextIncomplete + 1}. lidojumā`
            ) : (
              `Rezervēt ${count} ${plural(count, "pasažierim", "pasažieriem")} · ${formatPrice(total)}`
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
              {count} {plural(count, "pasažieris", "pasažieri")}
              {!complete && ` · trūkst vietu ${nextIncomplete + 1}. lidojumā`}
            </p>
            <p className="text-lg font-semibold tabular-nums">{formatPrice(total)}</p>
          </div>
          {complete ? (
            <a href="#booking-form" tabIndex={count === 0 ? -1 : undefined} className={button.primary}>
              Turpināt
            </a>
          ) : (
            <a href="#seatmap" onClick={() => setActive(Math.max(nextIncomplete, 0))} tabIndex={count === 0 ? -1 : undefined} className={button.primary}>
              {nextIncomplete + 1}. lidojums
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/** Lidmašīnas korpuss: noapaļots priekšgals, sēdvietas rindās, eja ar rindu numuriem. */
function SeatMap({ leg, taken, selected, onToggle }: { leg: Leg; taken: Set<string>; selected: string[]; onToggle: (seatNo: string) => void }) {
  const columns = leg.layout.split("");
  const gridTemplateColumns = columns.map((c) => (c === "-" ? "1.75rem" : "2.25rem")).join(" ");
  const rows = [...new Set(leg.seats.map((s) => s.row_no))];
  const businessRows = leg.seats.filter((s) => s.class === "business").map((s) => s.row_no);
  const lastBusinessRow = businessRows.length ? Math.max(...businessRows) : 0;
  const bySeatNo = new Map(leg.seats.map((s) => [s.seat_no, s]));

  return (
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
            <div key={row} className={`contents ${lastBusinessRow && row === lastBusinessRow + 1 ? "[&>*]:mt-3" : ""}`}>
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
                        taken={seat.taken || taken.has(seat.seat_no)}
                        selected={selected.includes(seat.seat_no)}
                        justTaken={taken.has(seat.seat_no)}
                        onToggle={() => onToggle(seat.seat_no)}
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
