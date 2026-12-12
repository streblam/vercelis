-- Aviobiļešu rezervāciju sistēmas shēma.
-- Skriptu var palaist atkārtoti: esošās tabulas un dati netiek pārrakstīti.
--
--   airports ─┐
--             ├─ routes (reiss) ── schedules (laika tabula) ──┐
--   aircraft_models ── aircraft_seats                          │
--          └── aircraft (lidmašīna) ───────────────────────── flights (konkrēts lidojums) ── fares (cenas)
--                                                               │
--   users (lietotājs) ── bookings (pasūtījums) ── tickets (biļete: pasažieris + vieta + cena)
--                                    └─────────── payments (maksājums)

-- ── Pāreja no pirmās versijas ──────────────────────────────────────────────
-- Pirmajā versijā bija tikai flights / seats / bookings. Tās netiek dzēstas,
-- bet pārceltas shēmā "legacy", lai jaunās tabulas var izmantot tos pašus nosaukumus.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'bookings' and column_name = 'seat_id'
  ) then
    create schema if not exists legacy;
    alter table public.bookings set schema legacy;
    alter table public.seats    set schema legacy;
    alter table public.flights  set schema legacy;
  end if;
end $$;

-- ── Lidostas ───────────────────────────────────────────────────────────────
create table if not exists airports (
  code     char(3) primary key,              -- IATA kods, piem. RIX
  name     text not null,                    -- Rīgas starptautiskā lidosta
  city     text not null,
  country  text not null,
  tz       text not null                     -- laika josla, piem. Europe/Riga
);

-- ── Lidmašīnas ─────────────────────────────────────────────────────────────
create table if not exists aircraft_models (
  id             serial primary key,
  name           text not null unique,       -- Airbus A220-300
  layout         text not null,              -- sēdvietu burti rindā, "-" ir eja: "ABC-DEF"
  rows           int  not null check (rows > 0),
  business_rows  int  not null default 0 check (business_rows >= 0),
  check (business_rows <= rows),
  check (layout ~ '^[A-K]+(-[A-K]+)*$')
);

-- Katra modeļa sēdvietas (ģenerē seed.sql no layout un rows).
create table if not exists aircraft_seats (
  model_id  int  not null references aircraft_models (id) on delete cascade,
  seat_no   text not null,                   -- 12A
  row_no    int  not null,
  letter    char(1) not null,
  class     text not null check (class in ('economy', 'business')),
  primary key (model_id, seat_no)
);

create table if not exists aircraft (
  id            serial primary key,
  registration  text not null unique,        -- YL-VLA
  model_id      int  not null references aircraft_models (id)
);

-- ── Reisi un laika tabula ──────────────────────────────────────────────────
-- Reiss: pastāvīgs maršruts ar numuru, piem. VL101 Rīga → Londona.
create table if not exists routes (
  id              serial primary key,
  flight_no       text    not null unique,
  origin          char(3) not null references airports (code),
  destination     char(3) not null references airports (code),
  duration        interval not null check (duration > interval '0'),
  base_price_eur  numeric(8, 2) not null check (base_price_eur >= 0),
  check (origin <> destination)
);

-- Ja reiss importēts no reāliem datiem: kura reāla reisa numurs un aviokompānija bija pamatā
-- (tikai atsaucei; lapā netiek rādīts).
alter table routes add column if not exists source_ref text;

-- Laika tabula: kurās nedēļas dienās un cikos reiss lido, un ar kuru lidmašīnu.
create table if not exists schedules (
  id              serial primary key,
  route_id        int  not null references routes (id) on delete cascade,
  departure_time  time not null,             -- izlidošanas lidostas vietējā laikā
  days_of_week    int[] not null             -- 1 = pirmdiena … 7 = svētdiena
                  check (days_of_week <@ array[1,2,3,4,5,6,7] and cardinality(days_of_week) > 0),
  aircraft_id     int  not null references aircraft (id),
  valid_from      date not null,
  valid_to        date not null,
  check (valid_to >= valid_from)
);

-- ── Konkrēti lidojumi un cenas ─────────────────────────────────────────────
create table if not exists flights (
  id           serial primary key,
  route_id     int not null references routes (id),
  schedule_id  int references schedules (id) on delete set null,
  aircraft_id  int not null references aircraft (id),
  departs_at   timestamptz not null,
  arrives_at   timestamptz not null,
  status       text not null default 'scheduled'
               check (status in ('scheduled', 'delayed', 'cancelled')),
  unique (route_id, departs_at),
  check (arrives_at > departs_at)
);

create index if not exists flights_departs_idx on flights (departs_at);

create table if not exists fares (
  flight_id  int  not null references flights (id) on delete cascade,
  class      text not null check (class in ('economy', 'business')),
  price_eur  numeric(8, 2) not null check (price_eur >= 0),
  primary key (flight_id, class)
);

-- ── Lietotāji, rezervācijas, biļetes, maksājumi ────────────────────────────
-- Bez pieteikšanās: lietotājs ir kontaktpersona, ko atpazīst pēc e-pasta.
create table if not exists users (
  id          serial primary key,
  email       text not null unique check (email = lower(email) and email like '%_@_%'),
  name        text not null check (length(trim(name)) > 0),
  phone       text,
  created_at  timestamptz not null default now()
);

-- Rezervācija (pasūtījums): viens lietotājs, viens vai vairāki pasažieri.
create table if not exists bookings (
  id          serial primary key,
  code        text not null unique,          -- K7Q2XD
  user_id     int  not null references users (id),
  status      text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  total_eur   numeric(10, 2) not null check (total_eur >= 0),
  created_at  timestamptz not null default now(),
  cancelled_at timestamptz
);

-- Biļete: viens pasažieris, viena vieta, viens lidojums.
-- Cena tiek "iesaldēta" pirkšanas brīdī: ja lidojuma cena vēlāk mainās, biļetes cena paliek.
create table if not exists tickets (
  id              serial primary key,
  ticket_no       text not null unique,      -- 13 cipari, piem. 7770012345678
  booking_id      int  not null references bookings (id) on delete cascade,
  flight_id       int  not null references flights (id),
  seat_no         text not null,
  class           text not null check (class in ('economy', 'business')),
  passenger_name  text not null check (length(trim(passenger_name)) > 0),
  price_eur       numeric(8, 2) not null check (price_eur >= 0),
  status          text not null default 'active' check (status in ('active', 'cancelled')),
  created_at      timestamptz not null default now()
);

-- Vienu vietu vienā lidojumā drīkst būt tikai vienai aktīvai biļetei.
-- Atceltā biļete vietu atbrīvo (tāpēc indekss ir tikai status = 'active' rindām).
create unique index if not exists tickets_seat_taken
  on tickets (flight_id, seat_no) where status = 'active';

create index if not exists tickets_booking_idx on tickets (booking_id);

-- Maksājums: klases darbā simulēts (method = 'demo'), īsta karte netiek prasīta.
create table if not exists payments (
  id          serial primary key,
  booking_id  int  not null references bookings (id) on delete cascade,
  amount_eur  numeric(10, 2) not null check (amount_eur >= 0),
  method      text not null default 'demo',
  status      text not null default 'paid' check (status in ('paid', 'refunded')),
  created_at  timestamptz not null default now()
);

-- ── Sinhronizācija ─────────────────────────────────────────────────────────
-- Katra datu sinhronizācija (poga lapas apakšā vai `npm run sync`) tiek pierakstīta.
create table if not exists sync_runs (
  id           serial primary key,
  source       text not null check (source in ('aerodatabox', 'ourairports')),
  status       text not null default 'running' check (status in ('running', 'success', 'error')),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  message      text,
  stats        jsonb
);

create index if not exists sync_runs_started_idx on sync_runs (started_at desc);

-- ── Drošība ────────────────────────────────────────────────────────────────
-- Supabase tabulas atver arī savam publiskajam API (anon atslēga). RLS bez politikām
-- to aizver; Next.js serveris pieslēdzas kā datubāzes īpašnieks, uz kuru RLS neattiecas.
alter table airports        enable row level security;
alter table aircraft_models enable row level security;
alter table aircraft_seats  enable row level security;
alter table aircraft        enable row level security;
alter table routes          enable row level security;
alter table schedules       enable row level security;
alter table flights         enable row level security;
alter table fares           enable row level security;
alter table users           enable row level security;
alter table bookings        enable row level security;
alter table tickets         enable row level security;
alter table payments        enable row level security;
alter table sync_runs       enable row level security;
