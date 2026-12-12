import Link from "next/link";
import { button } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-20 text-center sm:px-6">
      <p className="font-mono text-sm font-semibold tracking-[0.2em] text-amber-ink">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Šāda lapa netika atrasta</h1>
      <p className="mt-2 text-ink-3">Iespējams, lidojums vairs nav sarakstā vai rezervācijas kods ievadīts nepareizi.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className={button.primary}>Meklēt lidojumus</Link>
        <Link href="/bookings" className={button.secondary}>Atrast rezervāciju</Link>
      </div>
    </main>
  );
}
