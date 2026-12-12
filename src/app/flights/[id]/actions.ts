"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { MAX_SEATS_PER_BOOKING } from "@/lib/booking-rules";

export type BookingState = {
  error?: string;
  fieldErrors?: { name?: string; email?: string; phone?: string; seats?: string; passengers?: Record<string, string> };
  /** Vietas, kuras kāds cits paspēja rezervēt pirmais. */
  takenSeats?: string[];
  values?: { name: string; email: string; phone: string; passengers: Record<string, string> };
};

// Bez līdzīgām zīmēm (0/O, 1/I), lai kodu ir viegli nolasīt un ievadīt.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function bookingCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/** Biļetes numurs: aviokompānijas kods 777 + 10 cipari. */
function ticketNumber(): string {
  let n = "777";
  for (let i = 0; i < 10; i++) n += randomInt(10);
  return n;
}

type PgError = { code?: string; constraint_name?: string; detail?: string };

/** Kļūda, kuru drīkst parādīt lietotājam (nevis tehniska datubāzes kļūda). */
class BookingError extends Error {}

export async function bookSeats(flightId: number, _prev: BookingState, formData: FormData): Promise<BookingState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const seatNos = formData.getAll("seat_no").map(String);
  const passengerNames = formData.getAll("passenger_name").map((v) => String(v).trim());
  const passengers = Object.fromEntries(seatNos.map((s, i) => [s, passengerNames[i] ?? ""]));
  const values = { name, email, phone, passengers };

  // ── Pārbaude ──
  const fieldErrors: NonNullable<BookingState["fieldErrors"]> = {};
  if (seatNos.length === 0) fieldErrors.seats = "Izvēlies vismaz vienu sēdvietu kartē.";
  else if (seatNos.length > MAX_SEATS_PER_BOOKING) fieldErrors.seats = `Vienā rezervācijā var būt līdz ${MAX_SEATS_PER_BOOKING} vietām.`;
  else if (new Set(seatNos).size !== seatNos.length) fieldErrors.seats = "Viena vieta ir izvēlēta divreiz.";
  if (name.length < 2 || name.length > 100) fieldErrors.name = "Ievadi kontaktpersonas vārdu un uzvārdu.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "Ievadi e-pastu formātā vards@piemers.lv.";
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) fieldErrors.phone = "Tālrunis var saturēt tikai ciparus, atstarpes un +.";
  const badPassengers = Object.fromEntries(
    seatNos.filter((s) => (passengers[s] ?? "").length < 2).map((s) => [s, "Ievadi pasažiera vārdu un uzvārdu."]),
  );
  if (Object.keys(badPassengers).length) fieldErrors.passengers = badPassengers;
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  // ── Saglabāšana vienā transakcijā: lietotājs → rezervācija → biļetes → maksājums ──
  let code: string | null = null;
  for (let attempt = 0; attempt < 3 && !code; attempt++) {
    try {
      code = await sql.begin(async (tx) => {
        const [flight] = await tx<{ model_id: number; status: string; open: boolean }[]>`
          select a.model_id, f.status, (f.departs_at > now()) as open
            from flights f join aircraft a on a.id = f.aircraft_id
           where f.id = ${flightId}
        `;
        if (!flight) throw new BookingError("Šāds lidojums neeksistē.");
        if (flight.status === "cancelled") throw new BookingError("Šis lidojums ir atcelts, rezervēt nevar.");
        if (!flight.open) throw new BookingError("Šis lidojums jau ir izlidojis.");

        // Cenu ņemam no datubāzes (nevis no formas), atbilstoši katras vietas klasei.
        const seats = await tx<{ seat_no: string; class: string; price_eur: string }[]>`
          select s.seat_no, s.class, fa.price_eur
            from aircraft_seats s
            join fares fa on fa.flight_id = ${flightId} and fa.class = s.class
           where s.model_id = ${flight.model_id}
             and s.seat_no in ${tx(seatNos)}
        `;
        if (seats.length !== seatNos.length) throw new BookingError("Kāda no izvēlētajām vietām šajā lidmašīnā neeksistē.");
        const total = seats.reduce((sum, s) => sum + Number(s.price_eur), 0);

        const [user] = await tx<{ id: number }[]>`
          insert into users (email, name, phone)
          values (${email}, ${name}, ${phone || null})
          on conflict (email) do update
            set name = excluded.name, phone = coalesce(excluded.phone, users.phone)
          returning id
        `;

        const [booking] = await tx<{ id: number; code: string }[]>`
          insert into bookings (code, user_id, total_eur)
          values (${bookingCode()}, ${user.id}, ${total})
          returning id, code
        `;

        for (const s of seats) {
          await tx`
            insert into tickets (ticket_no, booking_id, flight_id, seat_no, class, passenger_name, price_eur)
            values (${ticketNumber()}, ${booking.id}, ${flightId}, ${s.seat_no}, ${s.class}, ${passengers[s.seat_no]}, ${s.price_eur})
          `;
        }

        await tx`insert into payments (booking_id, amount_eur) values (${booking.id}, ${total})`;
        return booking.code;
      });
    } catch (err) {
      if (err instanceof BookingError) return { error: err.message, values };
      const e = err as PgError;
      if (e.code === "23505" && e.constraint_name === "tickets_seat_taken") {
        // detail: Key (flight_id, seat_no)=(12, 4C) already exists.
        const seat = /=\(\d+, ([^)]+)\)/.exec(e.detail ?? "")?.[1];
        return {
          error: seat
            ? `Kāds tikko rezervēja vietu ${seat}. Izvēlies citu; pārējie dati paliek formā.`
            : "Kāda no vietām tikko tika rezervēta. Izvēlies citu.",
          takenSeats: seat ? [seat] : [],
          values,
        };
      }
      // Nejauši ģenerēts kods vai biļetes numurs jau aizņemts: mēģinām vēlreiz.
      if (e.code === "23505" && (e.constraint_name === "bookings_code_key" || e.constraint_name === "tickets_ticket_no_key")) continue;
      console.error("Rezervācija neizdevās", err);
      return { error: "Rezervāciju neizdevās saglabāt. Pamēģini vēlreiz pēc brīža.", values };
    }
  }

  if (!code) return { error: "Rezervāciju neizdevās saglabāt. Pamēģini vēlreiz.", values };
  redirect(`/bookings/${code}`); // met izņēmumu, tāpēc ārpus try/catch
}
