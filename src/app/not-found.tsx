import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Šāda lapa netika atrasta</h1>
      <p className="mt-2 text-zinc-600">
        Varbūt lidojums vai rezervācijas kods ir ievadīts nepareizi.
      </p>
      <div className="mt-6 flex justify-center gap-4 text-sm font-medium">
        <Link href="/" className="text-sky-700 hover:underline">
          Meklēt lidojumus
        </Link>
        <Link href="/bookings" className="text-sky-700 hover:underline">
          Atrast rezervāciju
        </Link>
      </div>
    </main>
  );
}
