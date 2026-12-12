"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Lidojumi", match: (p: string) => p === "/" || p.startsWith("/flights") },
  { href: "/timetable", label: "Laika tabula", short: "Tabula", match: (p: string) => p.startsWith("/timetable") },
  { href: "/bookings", label: "Mana rezervācija", short: "Rezervācija", match: (p: string) => p.startsWith("/bookings") },
];

export function NavLinks() {
  return <NavList pathname={usePathname()} />;
}

/** Pirms adrese zināma (prerender): tās pašas saites bez aktīvās iezīmes. */
export function NavLinksFallback() {
  return <NavList pathname="" />;
}

function NavList({ pathname }: { pathname: string }) {
  return (
    <ul className="flex items-center gap-0.5 text-sm font-medium sm:gap-1">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-10 items-center rounded-lg px-2.5 whitespace-nowrap transition-colors sm:px-3 ${
                active ? "text-ink" : "text-ink-3 hover:bg-ink/5 hover:text-ink"
              }`}
            >
              {l.short ? (
                <>
                  <span className="sm:hidden">{l.short}</span>
                  <span className="hidden sm:inline">{l.label}</span>
                </>
              ) : (
                l.label
              )}
              {active && <span aria-hidden className="absolute inset-x-2.5 -bottom-[13px] h-0.5 rounded-full bg-amber sm:inset-x-3" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
