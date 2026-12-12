-- Testa dati: izdomāta aviokompānija "VL", lidojumi no Rīgas un atpakaļ
-- nākamajām 14 dienām. Atkārtota palaišana neko nedublē (on conflict do nothing).

insert into flights (flight_no, origin, destination, departs_at, arrives_at, price_eur)
select
  r.flight_no,
  r.origin,
  r.destination,
  ((current_date + d) + r.dep_time) at time zone 'Europe/Riga',
  ((current_date + d) + r.dep_time + r.duration) at time zone 'Europe/Riga',
  r.price + (d % 4) * 10                          -- cena nedaudz mainās pa dienām
from (values
  ('VL101', 'RIX', 'LHR', time '07:10', interval '2 hours 55 minutes',  89.00),
  ('VL102', 'LHR', 'RIX', time '12:30', interval '2 hours 50 minutes',  95.00),
  ('VL201', 'RIX', 'CDG', time '08:00', interval '2 hours 50 minutes',  79.00),
  ('VL202', 'CDG', 'RIX', time '13:20', interval '2 hours 45 minutes',  85.00),
  ('VL301', 'RIX', 'BER', time '06:45', interval '1 hour 45 minutes',   59.00),
  ('VL302', 'BER', 'RIX', time '10:05', interval '1 hour 40 minutes',   65.00),
  ('VL401', 'RIX', 'HEL', time '09:15', interval '1 hour 5 minutes',    49.00),
  ('VL402', 'HEL', 'RIX', time '11:00', interval '1 hour 5 minutes',    49.00),
  ('VL501', 'RIX', 'BCN', time '15:40', interval '4 hours 10 minutes', 129.00),
  ('VL502', 'BCN', 'RIX', time '21:00', interval '4 hours 5 minutes',  135.00)
) as r (flight_no, origin, destination, dep_time, duration, price)
cross join generate_series(1, 14) as d
on conflict (flight_no, departs_at) do nothing;

-- Katram lidojumam 20 rindas × 6 vietas (A–F); pirmās 3 rindas ir biznesa klase.
insert into seats (flight_id, seat_no, class)
select
  f.id,
  r || l,
  case when r <= 3 then 'business' else 'economy' end
from flights f
cross join generate_series(1, 20) as r
cross join unnest(array['A', 'B', 'C', 'D', 'E', 'F']) as l
on conflict (flight_id, seat_no) do nothing;
