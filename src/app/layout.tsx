import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "VL Air · Aviobiļešu rezervācija", template: "%s · VL Air" },
  description: "Lidojumu meklēšana un sēdvietu rezervācija",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="lv"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-50 text-zinc-900">
        <header className="border-b border-zinc-200 bg-white">
          <nav className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="font-semibold tracking-tight">
              VL<span className="text-sky-700"> Air</span>
            </Link>
            <div className="flex gap-5 text-sm font-medium text-zinc-600">
              <Link href="/timetable" className="hover:text-zinc-900">
                Laika tabula
              </Link>
              <Link href="/bookings" className="hover:text-zinc-900">
                Mana rezervācija
              </Link>
            </div>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
