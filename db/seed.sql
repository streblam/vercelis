-- Testa dati izdomātai aviokompānijai "VL Air".
-- Atkārtota palaišana neko nedublē un ģenerē lidojumus nākamajām 30 dienām no šodienas,
-- tāpēc to var palaist arī vēlāk, lai "pagarinātu" lidojumu sarakstu.

-- Lidostas
insert into airports (code, name, city, country, tz) values
  ('RIX', 'Rīgas starptautiskā lidosta', 'Rīga',      'Latvija',       'Europe/Riga'),
  ('LHR', 'Londonas Hītrova',            'Londona',   'Lielbritānija', 'Europe/London'),
  ('CDG', 'Parīzes Šarla de Golla',      'Parīze',    'Francija',      'Europe/Paris'),
  ('BER', 'Berlīnes Brandenburga',       'Berlīne',   'Vācija',        'Europe/Berlin'),
  ('HEL', 'Helsinku-Vantas',             'Helsinki',  'Somija',        'Europe/Helsinki'),
  ('BCN', 'Barselonas El Prat',          'Barselona', 'Spānija',       'Europe/Madrid')
on conflict (code) do nothing;

-- Lidmašīnu modeļi un to sēdvietu izkārtojums
insert into aircraft_models (name, layout, rows, business_rows) values
  ('Airbus A220-300', 'AC-DEF',  25, 3),
  ('Boeing 737-800',  'ABC-DEF', 30, 4),
  ('ATR 72-600',      'AC-DF',   18, 0)
on conflict (name) do nothing;

insert into aircraft_seats (model_id, seat_no, row_no, letter, class)
select m.id, r || l, r, l, case when r <= m.business_rows then 'business' else 'economy' end
  from aircraft_models m
 cross join generate_series(1, m.rows) as r
 cross join regexp_split_to_table(replace(m.layout, '-', ''), '') as l
on conflict (model_id, seat_no) do nothing;

-- Lidmašīnas
insert into aircraft (registration, model_id)
select v.registration, m.id
  from (values
    ('YL-VLA', 'Airbus A220-300'),
    ('YL-VLB', 'Airbus A220-300'),
    ('YL-VLC', 'Boeing 737-800'),
    ('YL-VLD', 'ATR 72-600')
  ) as v (registration, model)
  join aircraft_models m on m.name = v.model
on conflict (registration) do nothing;

-- Reisi
insert into routes (flight_no, origin, destination, duration, base_price_eur) values
  ('VL101', 'RIX', 'LHR', interval '2 hours 55 minutes',  89),
  ('VL102', 'LHR', 'RIX', interval '2 hours 50 minutes',  95),
  ('VL201', 'RIX', 'CDG', interval '2 hours 50 minutes',  79),
  ('VL202', 'CDG', 'RIX', interval '2 hours 45 minutes',  85),
  ('VL301', 'RIX', 'BER', interval '1 hour 45 minutes',   59),
  ('VL302', 'BER', 'RIX', interval '1 hour 40 minutes',   65),
  ('VL401', 'RIX', 'HEL', interval '1 hour 5 minutes',    49),
  ('VL402', 'HEL', 'RIX', interval '1 hour 5 minutes',    49),
  ('VL501', 'RIX', 'BCN', interval '4 hours 10 minutes', 129),
  ('VL502', 'BCN', 'RIX', interval '4 hours 5 minutes',  135)
on conflict (flight_no) do nothing;

-- Laika tabula (laiki izlidošanas lidostas vietējā laikā). Tikai tad, ja tā vēl ir tukša.
insert into schedules (route_id, departure_time, days_of_week, aircraft_id, valid_from, valid_to)
select r.id, v.dep_time::time, v.days::int[], a.id, current_date, current_date + 180
  from (values
    ('VL101', '07:10', '{1,2,3,4,5,6,7}', 'YL-VLA'),
    ('VL102', '11:30', '{1,2,3,4,5,6,7}', 'YL-VLA'),
    ('VL201', '08:00', '{1,2,3,4,5}',     'YL-VLB'),
    ('VL202', '13:20', '{1,2,3,4,5}',     'YL-VLB'),
    ('VL301', '06:45', '{1,2,3,4,5,6,7}', 'YL-VLB'),
    ('VL302', '09:05', '{1,2,3,4,5,6,7}', 'YL-VLB'),
    ('VL401', '09:15', '{1,2,3,4,5,6,7}', 'YL-VLD'),
    ('VL401', '18:30', '{1,2,3,4,5}',     'YL-VLD'),
    ('VL402', '11:00', '{1,2,3,4,5,6,7}', 'YL-VLD'),
    ('VL402', '20:15', '{1,2,3,4,5}',     'YL-VLD'),
    ('VL501', '15:40', '{2,4,6}',         'YL-VLC'),
    ('VL502', '20:00', '{2,4,6}',         'YL-VLC')
  ) as v (flight_no, dep_time, days, registration)
  join routes r   on r.flight_no = v.flight_no
  join aircraft a on a.registration = v.registration
 where not exists (select 1 from schedules);

-- Konkrēti lidojumi pēc laika tabulas nākamajām 30 dienām
insert into flights (route_id, schedule_id, aircraft_id, departs_at, arrives_at)
select r.id, s.id, s.aircraft_id,
       (d::date + s.departure_time) at time zone o.tz,
       (d::date + s.departure_time) at time zone o.tz + r.duration
  from schedules s
  join routes r   on r.id = s.route_id
  join airports o on o.code = r.origin
 cross join generate_series(greatest(current_date, s.valid_from),
                            least(current_date + 30, s.valid_to),
                            interval '1 day') as d
 where extract(isodow from d)::int = any (s.days_of_week)
on conflict (route_id, departs_at) do nothing;

-- Cenas: ekonomiskā klase mainās pa nedēļas dienām (piektdiena un svētdiena dārgākas),
-- biznesa klase ir 2,5 reizes dārgāka (tikai lidmašīnām, kurām tāda ir).
insert into fares (flight_id, class, price_eur)
select f.id, 'economy',
       r.base_price_eur + case extract(isodow from f.departs_at at time zone o.tz)
                            when 5 then 30 when 7 then 20 when 2 then -10 else 0 end
  from flights f
  join routes r   on r.id = f.route_id
  join airports o on o.code = r.origin
on conflict (flight_id, class) do nothing;

insert into fares (flight_id, class, price_eur)
select f.id, 'business', round(e.price_eur * 2.5 / 5) * 5
  from flights f
  join fares e on e.flight_id = f.id and e.class = 'economy'
  join aircraft a on a.id = f.aircraft_id
  join aircraft_models m on m.id = a.model_id
 where m.business_rows > 0
on conflict (flight_id, class) do nothing;

-- Viens atcelts lidojums, lai var redzēt, kā tas izskatās (pēc 3 dienām VL301).
update flights f
   set status = 'cancelled'
  from routes r
 where r.id = f.route_id
   and r.flight_no = 'VL301'
   and (f.departs_at at time zone 'Europe/Riga')::date = current_date + 3
   and f.status = 'scheduled'
   and not exists (select 1 from tickets t where t.flight_id = f.id);
