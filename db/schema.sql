-- Aviobiļešu rezervāciju sistēmas shēma.
-- Skriptu var palaist atkārtoti: esošās tabulas netiek pārrakstītas.

create table if not exists flights (
  id           serial primary key,
  flight_no    text        not null,               -- piem. VL101
  origin       char(3)     not null,               -- IATA kods, piem. RIX
  destination  char(3)     not null,
  departs_at   timestamptz not null,
  arrives_at   timestamptz not null,
  price_eur    numeric(8, 2) not null check (price_eur >= 0),
  unique (flight_no, departs_at),
  check (origin <> destination),
  check (arrives_at > departs_at)
);

-- Lidojumu meklēšanai pēc maršruta un datuma.
create index if not exists flights_route_idx
  on flights (origin, destination, departs_at);

create table if not exists seats (
  id         serial primary key,
  flight_id  int  not null references flights (id) on delete cascade,
  seat_no    text not null,                          -- piem. 12A
  class      text not null default 'economy'
             check (class in ('economy', 'business')),
  unique (flight_id, seat_no)
);

create table if not exists bookings (
  id               serial primary key,
  code             text not null unique,             -- rezervācijas kods, piem. K7Q2XD
  -- unique: vienu sēdvietu nevar rezervēt divreiz,
  -- pat ja divi pieprasījumi pienāk vienlaikus.
  seat_id          int  not null unique references seats (id) on delete cascade,
  passenger_name   text not null check (length(trim(passenger_name)) > 0),
  passenger_email  text not null check (passenger_email like '%_@_%'),
  created_at       timestamptz not null default now()
);

-- Supabase šīs tabulas automātiski atver arī savam publiskajam API (ar anon atslēgu).
-- Ieslēdzam RLS bez politikām, lai caur to API neviens nevar lasīt vai mainīt datus.
-- Mūsu Next.js serveris pieslēdzas kā datubāzes īpašnieks, un uz to RLS neattiecas.
alter table flights  enable row level security;
alter table seats    enable row level security;
alter table bookings enable row level security;
