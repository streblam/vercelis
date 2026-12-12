import Link from "next/link";
import type { CalendarDay } from "@/lib/flights";
import { dateParts, formatPrice } from "@/lib/format";

type Props = {
  days: CalendarDay[];
  selected: string;
  href: (date: string) => string;
  prev?: string;
  next?: string;
};

/** Cenu kalendārs: katrai dienai zemākā cena; lētākā diena iezīmēta ar dzintaru. */
export function FareCalendar({ days, selected, href, prev, next }: Props) {
  const prices = days.filter((d) => d.min_price).map((d) => Number(d.min_price));
  const cheapest = prices.length > 1 ? Math.min(...prices) : null;

  return (
    <nav aria-label="Datumi un zemākās cenas" className="flex items-stretch gap-2">
      <ShiftLink to={prev} label="Iepriekšējās dienas" href={href} direction="prev" />
      <ol className="grid flex-1 grid-cols-4 gap-1.5 sm:grid-cols-7">
        {days.map((d, i) => {
          const p = dateParts(d.date);
          const active = d.date === selected;
          const isCheapest = cheapest !== null && Number(d.min_price) === cheapest;
          const empty = d.flights === 0;
          return (
            <li key={d.date} className={i >= 4 ? "hidden sm:block" : undefined}>
              <Link
                href={href(d.date)}
                scroll={false}
                aria-current={active ? "date" : undefined}
                aria-label={`${p.weekday} ${p.day}. ${p.month}: ${empty ? "lidojumu nav" : `no ${formatPrice(d.min_price!)}`}${isCheapest ? ", lētākā diena" : ""}`}
                className={`group relative flex h-full flex-col items-center rounded-xl px-1 pt-2 pb-2.5 text-center transition-[background-color,box-shadow] duration-150 ease-out ${
                  active ? "bg-ink text-white shadow-raised" : "bg-card shadow-card hover:shadow-raised"
                }`}
              >
                <span className={`text-xs ${active ? "text-white/70" : "text-ink-3"}`}>{p.weekday}</span>
                <span className="font-mono text-lg leading-tight font-semibold tabular-nums">{p.day}</span>
                <span
                  className={`mt-0.5 text-xs font-medium tabular-nums ${
                    empty ? (active ? "text-white/50" : "text-ink-4") : isCheapest ? (active ? "text-amber" : "text-amber-ink") : active ? "text-white" : "text-ink-2"
                  }`}
                >
                  {empty ? "—" : formatPrice(d.min_price!)}
                </span>
                {isCheapest && <span aria-hidden className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-amber" />}
              </Link>
            </li>
          );
        })}
      </ol>
      <ShiftLink to={next} label="Nākamās dienas" href={href} direction="next" />
    </nav>
  );
}

function ShiftLink({ to, label, href, direction }: { to?: string; label: string; href: (d: string) => string; direction: "prev" | "next" }) {
  const icon = (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={direction === "prev" ? "m12 5-5 5 5 5" : "m8 5 5 5-5 5"} />
    </svg>
  );
  const cls = "grid w-9 shrink-0 place-items-center rounded-xl";
  if (!to) return <span className={`${cls} text-ink-4`} aria-hidden>{icon}</span>;
  return (
    <Link href={href(to)} scroll={false} aria-label={label} className={`${cls} text-ink-2 hover:bg-ink/5 hover:text-ink`}>
      {icon}
    </Link>
  );
}
