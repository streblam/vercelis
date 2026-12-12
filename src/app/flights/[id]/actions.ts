"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";

export type BookingState = {
  error?: string;
  fieldErrors?: { name?: string; email?: string; seat?: string };
  /** Vieta, kuru kāds cits paspēja rezervēt pirmais. */
  takenSeatId?: number;
  values?: { name: string; email: string };
};

// Bez līdzīgām zīmēm (0/O, 1/I), lai kodu ir viegli nolasīt un ievadīt.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

function isUniqueViolation(err: unknown, constraint: string): boolean {
  const e = err as { code?: string; constraint_name?: string };
  return e?.code === "23505" && e.constraint_name === constraint;
}

export async function bookSeat(
  flightId: number,
  _prev: BookingState,
  formData: FormData,
): Promise<BookingState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const seatId = Number(formData.get("seat_id"));
  const values = { name, email };

  const fieldErrors: BookingState["fieldErrors"] = {};
  if (!Number.isInteger(seatId) || seatId <= 0) fieldErrors.seat = "Izvēlies sēdvietu kartē.";
  if (name.length < 2) fieldErrors.name = "Ievadi pasažiera vārdu un uzvārdu.";
  else if (name.length > 100) fieldErrors.name = "Vārds ir pārāk garš (līdz 100 zīmēm).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "Ievadi e-pastu formātā vards@piemers.lv.";
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  let code: string | null = null;

  // Mēģinām dažas reizes tikai gadījumā, ja nejauši ģenerētais kods jau ir aizņemts.
  for (let attempt = 0; attempt < 3 && !code; attempt++) {
    try {
      // Ievietojam tikai tad, ja vieta pieder šim lidojumam un lidojums vēl nav izlidojis.
      // Ja vietu jau kāds rezervējis, datubāze atgriež unique kļūdu (bookings_seat_id_key).
      const rows = await sql<{ code: string }[]>`
        insert into bookings (code, seat_id, passenger_name, passenger_email)
        select ${generateCode()}, s.id, ${name}, ${email}
          from seats s
          join flights f on f.id = s.flight_id
         where s.id = ${seatId}
           and s.flight_id = ${flightId}
           and f.departs_at > now()
        returning code
      `;
      if (rows.length === 0) {
        return { error: "Šo vietu vairs nevar rezervēt: lidojums ir izlidojis vai vieta neeksistē.", values };
      }
      code = rows[0].code;
    } catch (err) {
      if (isUniqueViolation(err, "bookings_seat_id_key")) {
        return {
          error: "Kāds tikko rezervēja šo vietu. Izvēlies citu, un tavi dati paliks formā.",
          takenSeatId: seatId,
          values,
        };
      }
      if (isUniqueViolation(err, "bookings_code_key")) continue;
      console.error("Rezervācija neizdevās", err);
      return { error: "Rezervāciju neizdevās saglabāt. Pamēģini vēlreiz pēc brīža.", values };
    }
  }

  if (!code) return { error: "Rezervāciju neizdevās saglabāt. Pamēģini vēlreiz.", values };

  // redirect() met izņēmumu, tāpēc to saucam ārpus try/catch.
  redirect(`/bookings/${code}`);
}
