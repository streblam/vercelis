import "server-only";
import { sql } from "./db";
import { airportTz, type AirportCode } from "./airports";

export type FlightSummary = {
  id: number;
  flight_no: string;
  origin: string;
  destination: string;
  departs_at: Date;
  arrives_at: Date;
  price_eur: string;
  free_seats: number;
};

export type Seat = {
  id: number;
  seat_no: string;
  class: "economy" | "business";
  taken: boolean;
};

export type BookingDetails = {
  code: string;
  passenger_name: string;
  passenger_email: string;
  created_at: Date;
  seat_no: string;
  seat_class: "economy" | "business";
  flight_id: number;
  flight_no: string;
  origin: string;
  destination: string;
  departs_at: Date;
  arrives_at: Date;
  price_eur: string;
};

/** Nākotnes lidojumi; visi filtri nav obligāti. `date` ir YYYY-MM-DD izlidošanas lidostas laikā. */
export async function searchFlights(filters: {
  origin?: AirportCode;
  destination?: AirportCode;
  date?: string;
  limit?: number;
}): Promise<FlightSummary[]> {
  const { origin, destination, date, limit = 30 } = filters;
  const tz = airportTz(origin ?? "RIX");

  return sql<FlightSummary[]>`
    select f.id, f.flight_no, f.origin, f.destination, f.departs_at, f.arrives_at, f.price_eur,
           (select count(*)
              from seats s
             where s.flight_id = f.id
               and not exists (select 1 from bookings b where b.seat_id = s.id))::int as free_seats
      from flights f
     where f.departs_at > now()
       ${origin ? sql`and f.origin = ${origin}` : sql``}
       ${destination ? sql`and f.destination = ${destination}` : sql``}
       ${date ? sql`and (f.departs_at at time zone ${tz})::date = ${date}::date` : sql``}
     order by f.departs_at
     limit ${limit}
  `;
}

export async function getFlight(id: number): Promise<(FlightSummary & { departed: boolean }) | null> {
  const [flight] = await sql<(FlightSummary & { departed: boolean })[]>`
    select f.id, f.flight_no, f.origin, f.destination, f.departs_at, f.arrives_at, f.price_eur,
           (f.departs_at <= now()) as departed,
           (select count(*)
              from seats s
             where s.flight_id = f.id
               and not exists (select 1 from bookings b where b.seat_id = s.id))::int as free_seats
      from flights f
     where f.id = ${id}
  `;
  return flight ?? null;
}

/** Visas lidojuma sēdvietas, sakārtotas pa rindām (1A, 1B, … 20F). */
export async function getSeats(flightId: number): Promise<Seat[]> {
  const seats = await sql<Seat[]>`
    select s.id, s.seat_no, s.class, (b.id is not null) as taken
      from seats s
      left join bookings b on b.seat_id = s.id
     where s.flight_id = ${flightId}
  `;
  const row = (s: Seat) => parseInt(s.seat_no, 10);
  const letter = (s: Seat) => s.seat_no.replace(/^\d+/, "");
  return [...seats].sort((a, b) => row(a) - row(b) || letter(a).localeCompare(letter(b)));
}

export async function getBooking(code: string): Promise<BookingDetails | null> {
  const [booking] = await sql<BookingDetails[]>`
    select b.code, b.passenger_name, b.passenger_email, b.created_at,
           s.seat_no, s.class as seat_class,
           f.id as flight_id, f.flight_no, f.origin, f.destination,
           f.departs_at, f.arrives_at, f.price_eur
      from bookings b
      join seats s   on s.id = b.seat_id
      join flights f on f.id = s.flight_id
     where b.code = ${code.toUpperCase()}
  `;
  return booking ?? null;
}
