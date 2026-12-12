"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { MAX_CONNECTION_MINUTES, MAX_SEATS_PER_BOOKING, MIN_CONNECTION_MINUTES } from "@/lib/booking-rules";

export type BookingState = {
  error?: string;
  /** passengers: kļūda pēc pasažiera kārtas numura (0, 1, …). */
  fieldErrors?: { name?: string; email?: string; phone?: string; seats?: string; passengers?: Record<number, string> };
  /** Vietas, kuras kāds cits paspēja rezervēt pirmais. */
  takenSeats?: { flightId: number; seat: string }[];
  values?: { name: string; email: string; phone: string; passengers: string[] };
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

/**
 * Rezervē vietas vienā vai vairākos lidojumos (savienojums ar pārsēšanos) vienā transakcijā.
 * Formā: passenger_name × N un katram lidojumam seat_<flightId> × N tādā pašā secībā
 * (1. pasažierim pirmā vieta katrā lidojumā utt.).
 */
export async function bookSeats(flightIds: number[], _prev: BookingState, formData: FormData): Promise<BookingState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const passengers = formData.getAll("passenger_name").map((v) => String(v).trim());
  const seatsByFlight = new Map(flightIds.map((id) => [id, formData.getAll(`seat_${id}`).map(String)]));
  const values = { name, email, phone, passengers };
  const n = passengers.length;

  // ── Pārbaude ──
  const fieldErrors: NonNullable<BookingState["fieldErrors"]> = {};
  if (flightIds.length === 0 || flightIds.length > 2) fieldErrors.seats = "Nederīgs maršruts.";
  else if (n === 0) fieldErrors.seats = "Izvēlies vismaz vienu sēdvietu kartē.";
  else if (n > MAX_SEATS_PER_BOOKING) fieldErrors.seats = `Vienā rezervācijā var būt līdz ${MAX_SEATS_PER_BOOKING} pasažieriem.`;
  else if ([...seatsByFlight.values()].some((seats) => seats.length !== n))
    fieldErrors.seats = "Katrā lidojumā jāizvēlas tikpat vietu, cik ir pasažieru.";
  else if ([...seatsByFlight.values()].some((seats) => new Set(seats).size !== seats.length))
    fieldErrors.seats = "Viena vieta ir izvēlēta divreiz.";
  if (name.length < 2 || name.length > 100) fieldErrors.name = "Ievadi kontaktpersonas vārdu un uzvārdu.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "Ievadi e-pastu formātā vards@piemers.lv.";
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) fieldErrors.phone = "Tālrunis var saturēt tikai ciparus, atstarpes un +.";
  const badPassengers = Object.fromEntries(
    passengers.map((p, i) => [i, p]).filter(([, p]) => String(p).length < 2 || String(p).length > 100).map(([i]) => [i, "Ievadi pasažiera vārdu un uzvārdu."]),
  );
  if (Object.keys(badPassengers).length) fieldErrors.passengers = badPassengers;
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  // ── Saglabāšana vienā transakcijā: lietotājs → rezervācija → biļetes (katrā lidojumā) → maksājums ──
  let code: string | null = null;
  for (let attempt = 0; attempt < 3 && !code; attempt++) {
    try {
      code = await sql.begin(async (tx) => {
        const flights = await tx<{ id: number; model_id: number; status: string; open: boolean; departs_at: Date; arrives_at: Date; origin: string; destination: string }[]>`
          select f.id, a.model_id, f.status, (f.departs_at > now()) as open, f.departs_at, f.arrives_at, r.origin, r.destination
            from flights f
            join aircraft a on a.id = f.aircraft_id
            join routes r   on r.id = f.route_id
           where f.id in ${tx(flightIds)}
           order by f.departs_at
        `;
        if (flights.length !== flightIds.length) throw new BookingError("Šāds lidojums neeksistē.");
        for (const [i, f] of flights.entries()) {
          if (f.status === "cancelled") throw new BookingError("Lidojums ir atcelts, rezervēt nevar.");
          if (!f.open) throw new BookingError("Lidojums jau ir izlidojis.");
          const prev = flights[i - 1];
          if (prev) {
            const gap = (f.departs_at.getTime() - prev.arrives_at.getTime()) / 60_000;
            if (f.origin !== prev.destination || gap < MIN_CONNECTION_MINUTES || gap > MAX_CONNECTION_MINUTES)
              throw new BookingError("Šie lidojumi neveido derīgu savienojumu.");
          }
        }

        // Cenu ņemam no datubāzes (nevis no formas), atbilstoši katras vietas klasei.
        const tickets: { flightId: number; seat_no: string; class: string; price_eur: string; passenger: string }[] = [];
        for (const f of flights) {
          const wanted = seatsByFlight.get(f.id)!;
          const seats = await tx<{ seat_no: string; class: string; price_eur: string }[]>`
            select s.seat_no, s.class, fa.price_eur
              from aircraft_seats s
              join fares fa on fa.flight_id = ${f.id} and fa.class = s.class
             where s.model_id = ${f.model_id}
               and s.seat_no in ${tx(wanted)}
          `;
          if (seats.length !== wanted.length) throw new BookingError("Kāda no izvēlētajām vietām šajā lidmašīnā neeksistē.");
          const bySeat = new Map(seats.map((s) => [s.seat_no, s]));
          wanted.forEach((seatNo, i) => tickets.push({ flightId: f.id, ...bySeat.get(seatNo)!, passenger: passengers[i] }));
        }
        const total = tickets.reduce((sum, t) => sum + Number(t.price_eur), 0);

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

        for (const t of tickets) {
          await tx`
            insert into tickets (ticket_no, booking_id, flight_id, seat_no, class, passenger_name, price_eur)
            values (${ticketNumber()}, ${booking.id}, ${t.flightId}, ${t.seat_no}, ${t.class}, ${t.passenger}, ${t.price_eur})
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
        const m = /=\((\d+), ([^)]+)\)/.exec(e.detail ?? "");
        return {
          error: m
            ? `Kāds tikko rezervēja vietu ${m[2]}${flightIds.length > 1 ? " vienā no lidojumiem" : ""}. Izvēlies citu; pārējie dati paliek formā.`
            : "Kāda no vietām tikko tika rezervēta. Izvēlies citu.",
          takenSeats: m ? [{ flightId: Number(m[1]), seat: m[2] }] : [],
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
