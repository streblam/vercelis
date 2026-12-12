import { Suspense } from "react";
import { connection } from "next/server";
import { getTimetable } from "@/lib/flights";
import { TimetableView } from "./timetable-view";

export const metadata = { title: "Laika tabula" };

export default function TimetablePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-semibold tracking-tight">Laika tabula</h1>
      <p className="mt-2 max-w-2xl text-ink-3">
        Visi VL Air reisi: kurās nedēļas dienās un cikos tie lido. Laiki norādīti katras lidostas vietējā laikā.
      </p>
      <Suspense fallback={<div aria-hidden className="mt-8 h-[40rem] animate-pulse rounded-2xl bg-card shadow-card" />}>
        <Timetable />
      </Suspense>
    </main>
  );
}

async function Timetable() {
  await connection();
  const rows = await getTimetable();
  return <TimetableView rows={rows} />;
}
