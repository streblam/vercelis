import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { NavLinks, NavLinksFallback } from "@/components/nav-links";
import { SiteFooter, SiteFooterSkeleton } from "@/components/site-footer";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: { default: "VL Air · Aviobiļetes no Rīgas", template: "%s · VL Air" },
  description: "Lidojumu meklēšana, sēdvietu izvēle un rezervācija",
};

export const viewport: Viewport = { themeColor: "#0e2433" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="lv" className={`${plexSans.variable} ${plexMono.variable} h-full`}>
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#saturs"
          className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Pāriet uz saturu
        </a>
        <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-md">
          <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 rounded-md" aria-label="VL Air sākumlapa">
              <Logo />
              <span className="hidden text-[1.0625rem] font-semibold tracking-tight whitespace-nowrap min-[420px]:inline">
                VL <span className="text-amber">Air</span>
              </span>
            </Link>
            <Suspense fallback={<NavLinksFallback />}>
              <NavLinks />
            </Suspense>
          </nav>
        </header>
        <div id="saturs" className="flex flex-1 flex-col">
          {children}
        </div>
        <Suspense fallback={<SiteFooterSkeleton />}>
          <SiteFooter />
        </Suspense>
      </body>
    </html>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-ink" />
      <path d="M7 21.5 L16 9 L25 21.5" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="21.5" r="2.2" className="fill-amber" />
    </svg>
  );
}
