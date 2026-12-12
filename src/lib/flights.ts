import "server-only";
import { sql } from "./db";
import { addDays } from "./format";
import { MAX_CONNECTION_MINUTES, MIN_CONNECTION_MINUTES } from "./booking-rules";

export type SeatClass = "economy" | "business";
export type FlightStatus = "scheduled" | "delayed" | "cancelled";

export type Airport = { code: string; name: string; city: string; country: string; tz: string };

export type FlightSummary = {
  id: number;
  flight_no: string;
  status: FlightStatus;
  departs_at: Date;
  arrives_at: Date;
  origin: string;
  origin_city: string;
  origin_tz: string;
  destination: string;
  destination_city: string;
  destination_tz: string;
  aircraft_model: string;
  aircraft_registration: string;
  price_from: string | null;
  free_seats: number;
};

export type FlightDetails = FlightSummary & {
  departed: boolean;
  layout: string;
  fares: { class: SeatClass; price_eur: string }[];
};

export type SeatInfo = {
  seat_no: string;
  row_no: number;
  letter: string;
  class: SeatClass;
  taken: boolean;
};

export type TimetableRow = {
  schedule_id: number;
  flight_no: string;
  origin: string;
  origin_city: string;
  destination: string;
  destination_city: string;
  departure_local: string; // "07:10"
  arrival_local: string; // "10:05"
  arrival_next_day: boolean;
  duration_minutes: number;
  days_of_week: number[];
  aircraft_model: string;
  base_price_eur: string;
  valid_from: Date;
  valid_to: Date;
};

export type TicketInfo = {
  ticket_no: string;
  flight_id: number;
  passenger_name: string;
  seat_no: string;
  class: SeatClass;
  price_eur: string;
  status: "active" | "cancelled";
};

export type BookingDetails = {
  code: string;
  status: "confirmed" | "cancelled";
  total_eur: string;
  created_at: Date;
  cancelled_at: Date | null;
  user_name: string;
  user_email: string;
  payment_status: "paid" | "refunded" | null;
  payment_method: string | null;
  /** Lidojumi izlidošanas secībā (savienojumam vairāki). */
  flights: (FlightSummary & { departed: boolean })[];
  tickets: TicketInfo[];
};

// Kopīgā daļa visiem lidojumu vaicājumiem: reiss, lidostas, lidmašīna, zemākā cena un brīvās vietas.
// Funkcija (nevis konstante), jo katram vaicājumam vajag savu fragmenta eksemplāru.
function flightSelect() {
  return sql`
    select f.id, r.flight_no, f.status, f.departs_at, f.arrives_at,
           r.origin,      o.city as origin_city,      o.tz as origin_tz,
           r.destination, d.city as destination_city, d.tz as destination_tz,
           m.name as aircraft_model, a.registration as aircraft_registration,
           (select min(x.price_eur) from fares x where x.flight_id = f.id) as price_from,
           ((select count(*) from aircraft_seats s where s.model_id = m.id)
            - (select count(*) from tickets t where t.flight_id = f.id and t.status = 'active'))::int as free_seats,
           (f.departs_at <= now()) as departed,
           m.layout
      from flights f
      join routes r          on r.id = f.route_id
      join airports o        on o.code = r.origin
      join airports d        on d.code = r.destination
      join aircraft a        on a.id = f.aircraft_id
      join aircraft_models m on m.id = a.model_id
  `;
}

export async function getAirports(): Promise<Airport[]> {
  return sql<Airport[]>`select code, name, city, country, tz from airports order by city`;
}

/** Nākotnes lidojumi; visi filtri nav obligāti. `date` ir YYYY-MM-DD izlidošanas lidostas vietējā laikā. */
export async function searchFlights(filters: {
  origin?: string;
  destination?: string;
  date?: string;
  sort?: "time" | "price";
  limit?: number;
}): Promise<FlightSummary[]> {
  const { origin, destination, date, sort = "time", limit = 200 } = filters;
  return sql<FlightSummary[]>`
    select * from (
      ${flightSelect()}
       where f.departs_at > now()
         ${origin ? sql`and r.origin = ${origin}` : sql``}
         ${destination ? sql`and r.destination = ${destination}` : sql``}
         ${date ? sql`and (f.departs_at at time zone o.tz)::date = ${date}::date` : sql``}
    ) x
     order by ${sort === "price" ? sql`(x.status = 'cancelled'), x.price_from nulls last, x.departs_at` : sql`x.departs_at`}
     limit ${limit}
  `;
}

export type CalendarDay = { date: string; min_price: string | null; flights: number };

/** Zemākā cena un lidojumu skaits katrai dienai (izlidošanas lidostas vietējā laikā). */
export async function getFareCalendar(filters: {
  origin?: string;
  destination?: string;
  start: string;
  days: number;
}): Promise<CalendarDay[]> {
  const { origin, destination, start, days } = filters;
  const end = addDays(start, days - 1);
  const rows = await sql<CalendarDay[]>`
    with fl as (
      select (f.departs_at at time zone o.tz)::date as day,
             (select min(x.price_eur) from fares x where x.flight_id = f.id) as price
        from flights f
        join routes r   on r.id = f.route_id
        join airports o on o.code = r.origin
       where f.departs_at > now()
         and f.status <> 'cancelled'
         ${origin ? sql`and r.origin = ${origin}` : sql``}
         ${destination ? sql`and r.destination = ${destination}` : sql``}
         and (f.departs_at at time zone o.tz)::date between ${start}::date and ${end}::date
      ${origin && destination ? sql`union all select c.day, c.price from (${connectionPairs(origin, destination, start, end)}) c` : sql``}
    )
    select to_char(d, 'YYYY-MM-DD') as date, min(fl.price) as min_price, count(fl.day)::int as flights
      from generate_series(${start}::date, ${end}::date, interval '1 day') as d
      left join fl on fl.day = d::date
     group by d
     order by d
  `;
  return [...rows];
}

// ── Savienojumi ar vienu pārsēšanos ─────────────────────────────────────────


/**
 * Savienojumi origin → X → destination, kur pirmais lidojums izlido norādītajās dienās (izlidošanas vietējā laikā).
 * Katram pirmajam lidojumam tikai agrākais iespējamais turpinājums.
 */
function connectionPairs(origin: string, destination: string, from: string, to: string) {
  return sql`
    select distinct on (f1.id)
           f1.id as first_id, f2.id as second_id,
           (f1.departs_at at time zone o.tz)::date as day,
           (select min(x.price_eur) from fares x where x.flight_id = f1.id)
             + (select min(x.price_eur) from fares x where x.flight_id = f2.id) as price
      from flights f1
      join routes r1  on r1.id = f1.route_id
      join airports o on o.code = r1.origin
      join routes r2  on r2.origin = r1.destination and r2.destination = ${destination}
      join flights f2 on f2.route_id = r2.id
     where r1.origin = ${origin}
       and r1.destination <> ${destination}
       and f1.departs_at > now()
       and f1.status <> 'cancelled'
       and f2.status <> 'cancelled'
       and (f1.departs_at at time zone o.tz)::date between ${from}::date and ${to}::date
       and f2.departs_at between f1.arrives_at + make_interval(mins => ${MIN_CONNECTION_MINUTES})
                             and f1.arrives_at + make_interval(mins => ${MAX_CONNECTION_MINUTES})
     order by f1.id, f2.departs_at
  `;
}

export type Connection = {
  /** URL daļa: "123-456" */
  id: string;
  legs: [FlightSummary, FlightSummary];
  via_city: string;
  via: string;
  layover_minutes: number;
  duration_minutes: number;
  price_from: number | null;
  free_seats: number;
};

/** Savienojumi ar vienu pārsēšanos konkrētā dienā, kārtoti pēc ielidošanas laika. */
export async function searchConnections(filters: {
  origin: string;
  destination: string;
  date: string;
  limit?: number;
}): Promise<Connection[]> {
  const { origin, destination, date, limit = 12 } = filters;
  const pairs = await sql<{ first_id: number; second_id: number }[]>`
    select first_id, second_id from (${connectionPairs(origin, destination, date, date)}) c
  `;
  if (pairs.length === 0) return [];
  const ids = pairs.flatMap((p) => [p.first_id, p.second_id]);
  const flights = new Map(
    (await sql<FlightSummary[]>`${flightSelect()} where f.id in ${sql(ids)}`).map((f) => [f.id, f]),
  );
  return pairs
    .map(({ first_id, second_id }) => toConnection(flights.get(first_id)!, flights.get(second_id)!))
    .sort((a, b) => a.legs[1].arrives_at.getTime() - b.legs[1].arrives_at.getTime())
    .slice(0, limit);
}

function toConnection(a: FlightSummary, b: FlightSummary): Connection {
  const minutes = (x: Date, y: Date) => Math.round((y.getTime() - x.getTime()) / 60_000);
  return {
    id: `${a.id}-${b.id}`,
    legs: [a, b],
    via: a.destination,
    via_city: a.destination_city,
    layover_minutes: minutes(a.arrives_at, b.departs_at),
    duration_minutes: minutes(a.departs_at, b.arrives_at),
    price_from: a.price_from && b.price_from ? Number(a.price_from) + Number(b.price_from) : null,
    free_seats: Math.min(a.free_seats, b.free_seats),
  };
}

export type Destination = {
  code: string;
  city: string;
  country: string;
  duration_minutes: number;
  flights_per_week: number;
  min_price: string | null;
};

/** Galamērķi no lidostas ar zemāko nākotnes cenu un reisu skaitu nedēļā. */
export async function getDestinations(origin: string): Promise<Destination[]> {
  const rows = await sql<Destination[]>`
    select r.destination as code, d.city, d.country,
           (extract(epoch from r.duration) / 60)::int as duration_minutes,
           coalesce((select sum(cardinality(s.days_of_week)) from schedules s where s.route_id = r.id), 0)::int as flights_per_week,
           (select min(x.price_eur)
              from flights f join fares x on x.flight_id = f.id
             where f.route_id = r.id and f.departs_at > now() and f.status <> 'cancelled') as min_price
      from routes r
      join airports d on d.code = r.destination
     where r.origin = ${origin}
     order by d.city
  `;
  return [...rows];
}

/** Kurp var aizlidot no katras lidostas (meklēšanas formai). */
export async function getConnections(): Promise<Record<string, string[]>> {
  const rows = await sql<{ origin: string; destinations: string[] }[]>`
    select origin, array_agg(destination order by destination) as destinations
      from routes
     where exists (select 1 from schedules s where s.route_id = routes.id)
     group by origin
  `;
  return Object.fromEntries(rows.map((r) => [r.origin.trim(), r.destinations.map((d) => d.trim())]));
}

export async function getFlight(id: number): Promise<FlightDetails | null> {
  const [flight] = await sql<Omit<FlightDetails, "fares">[]>`${flightSelect()} where f.id = ${id}`;
  if (!flight) return null;
  const fares = await sql<FlightDetails["fares"]>`
    select class, price_eur from fares where flight_id = ${id} order by price_eur
  `;
  return { ...flight, fares: [...fares] };
}

/**
 * Maršruts no viena vai vairākiem lidojumiem (savienojums ar pārsēšanos).
 * null, ja kāds lidojums neeksistē vai lidojumi neveido derīgu savienojumu.
 */
export async function getItinerary(ids: number[]): Promise<FlightDetails[] | null> {
  const legs: FlightDetails[] = [];
  for (const id of ids) {
    const f = await getFlight(id);
    if (!f) return null;
    legs.push(f);
  }
  for (let i = 1; i < legs.length; i++) {
    const gap = (legs[i].departs_at.getTime() - legs[i - 1].arrives_at.getTime()) / 60_000;
    if (legs[i].origin !== legs[i - 1].destination || gap < MIN_CONNECTION_MINUTES || gap > MAX_CONNECTION_MINUTES) return null;
  }
  return legs;
}

/** Lidmašīnas sēdvietas ar atzīmi, vai tās jau ir aizņemtas ar aktīvu biļeti. */
export async function getSeatMap(flightId: number): Promise<SeatInfo[]> {
  const seats = await sql<SeatInfo[]>`
    select s.seat_no, s.row_no, s.letter, s.class,
           exists (select 1 from tickets t
                    where t.flight_id = f.id and t.seat_no = s.seat_no and t.status = 'active') as taken
      from flights f
      join aircraft a       on a.id = f.aircraft_id
      join aircraft_seats s on s.model_id = a.model_id
     where f.id = ${flightId}
     order by s.row_no, s.letter
  `;
  return [...seats];
}

export async function getTimetable(): Promise<TimetableRow[]> {
  const rows = await sql<TimetableRow[]>`
    select s.id as schedule_id, r.flight_no,
           r.origin, o.city as origin_city, r.destination, d.city as destination_city,
           to_char(s.departure_time, 'HH24:MI') as departure_local,
           to_char(arr, 'HH24:MI') as arrival_local,
           (arr::date > current_date) as arrival_next_day,
           (extract(epoch from r.duration) / 60)::int as duration_minutes,
           s.days_of_week, m.name as aircraft_model, r.base_price_eur,
           s.valid_from, s.valid_to
      from schedules s
      join routes r          on r.id = s.route_id
      join airports o        on o.code = r.origin
      join airports d        on d.code = r.destination
      join aircraft a        on a.id = s.aircraft_id
      join aircraft_models m on m.id = a.model_id
     cross join lateral (
       select (((current_date + s.departure_time) at time zone o.tz) + r.duration) at time zone d.tz as arr
     ) t
     order by r.flight_no, s.departure_time
  `;
  return [...rows];
}

export async function getBooking(code: string): Promise<BookingDetails | null> {
  const [b] = await sql<Omit<BookingDetails, "flights" | "tickets">[]>`
    select b.code, b.status, b.total_eur, b.created_at, b.cancelled_at,
           u.name as user_name, u.email as user_email,
           p.status as payment_status, p.method as payment_method
      from bookings b
      join users u on u.id = b.user_id
      left join lateral (
        select status, method from payments where booking_id = b.id order by created_at desc limit 1
      ) p on true
     where b.code = ${code.toUpperCase()}
  `;
  if (!b) return null;

  const tickets = await sql<TicketInfo[]>`
    select t.ticket_no, t.flight_id, t.passenger_name, t.seat_no, t.class, t.price_eur, t.status
      from tickets t
      join bookings bk on bk.id = t.booking_id
     where bk.code = ${b.code}
     order by t.id
  `;
  const flightIds = [...new Set(tickets.map((t) => t.flight_id))];
  const flights = await sql<(FlightSummary & { departed: boolean })[]>`
    ${flightSelect()} where f.id in ${sql(flightIds)} order by f.departs_at
  `;
  return { ...b, flights: [...flights], tickets: [...tickets] };
}

export type SyncStatus = {
  source: "aerodatabox" | "ourairports";
  status: "running" | "success" | "error";
  message: string | null;
  seconds_ago: number;
  last_success_seconds_ago: number | null;
  last_success_source: "aerodatabox" | "ourairports" | null;
};

/** Pēdējā datu sinhronizācija (lapas apakšai). */
export async function getSyncStatus(): Promise<SyncStatus | null> {
  const [row] = await sql<SyncStatus[]>`
    select r.source, r.status, r.message,
           extract(epoch from now() - coalesce(r.finished_at, r.started_at))::int as seconds_ago,
           extract(epoch from now() - s.finished_at)::int as last_success_seconds_ago,
           s.source as last_success_source
      from (select * from sync_runs order by started_at desc limit 1) r
      left join lateral (
        select finished_at, source from sync_runs where status = 'success' order by finished_at desc limit 1
      ) s on true
  `;
  return row ?? null;
}
