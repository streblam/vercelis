import { redirect } from "next/navigation";

export const metadata = { title: "Mana rezervācija" };

async function findBooking(formData: FormData) {
  "use server";
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  redirect(`/bookings/${encodeURIComponent(code)}`);
}

export default function FindBookingPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-2xl font-semibold tracking-tight">Mana rezervācija</h1>
      <p className="mt-2 text-zinc-600">Ievadi 6 zīmju rezervācijas kodu no apstiprinājuma lapas.</p>
      <form action={findBooking} className="mt-6 rounded-xl border border-zinc-200 bg-white p-5">
        <label htmlFor="code" className="text-sm font-medium text-zinc-700">
          Rezervācijas kods
        </label>
        <input
          id="code"
          name="code"
          required
          minLength={6}
          maxLength={6}
          pattern="[A-Za-z0-9]{6}"
          autoComplete="off"
          spellCheck={false}
          placeholder="piem. K7Q2XD"
          className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-lg uppercase tracking-widest focus:border-sky-600 focus:outline-2 focus:outline-sky-600/30"
        />
        <button
          type="submit"
          className="mt-4 w-full rounded-lg bg-zinc-900 px-5 py-2.5 font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          Atrast rezervāciju
        </button>
      </form>
    </main>
  );
}
