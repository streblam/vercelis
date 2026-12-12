import Link from "next/link";
import { redirect } from "next/navigation";
import { button, card, field, label, link } from "@/components/ui";

export const metadata = { title: "Mana rezervācija" };

async function findBooking(formData: FormData) {
  "use server";
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  redirect(`/bookings/${encodeURIComponent(code)}`);
}

export default function FindBookingPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Mana rezervācija</h1>
      <p className="mt-2 text-ink-3">
        Ievadi 6 zīmju rezervācijas kodu no apstiprinājuma lapas, lai apskatītu biļetes vai atceltu rezervāciju.
      </p>
      <form action={findBooking} className={`${card} mt-8 p-5 sm:p-6`}>
        <label htmlFor="code" className={label}>Rezervācijas kods</label>
        <input
          id="code"
          name="code"
          required
          minLength={6}
          maxLength={6}
          pattern="[A-Za-z0-9]{6}"
          title="6 burti vai cipari, piem. K7Q2XD"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby="code-hint"
          className={`${field} h-14 text-center font-mono text-2xl font-semibold tracking-[0.35em] uppercase`}
        />
        <p id="code-hint" className="mt-1.5 text-xs text-ink-3">6 burti vai cipari, piemēram K7Q2XD</p>
        <button type="submit" className={`${button.primary} mt-5 w-full`}>Atrast rezervāciju</button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-3">
        Vēl nav rezervācijas?{" "}
        <Link href="/" className={link}>Meklēt lidojumus</Link>
      </p>
    </main>
  );
}
