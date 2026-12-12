-- Demonstrācijas tīkls izdomātai aviokompānijai "VL Air".
-- Tiek ielikts TIKAI tukšā datubāzē (kamēr tabulā routes nav neviena reisa), tāpēc pēc
-- reālo datu importa (npm run import:flights) šis fails neko nemaina.
-- Lidojumus un cenas no laika tabulas ģenerē db/generate.sql.

-- Lidostas
insert into airports (code, name, city, country, tz)
select * from (values
  ('RIX', 'Rīgas starptautiskā lidosta', 'Rīga',      'Latvija',       'Europe/Riga'),
  ('LHR', 'Londonas Hītrova',            'Londona',   'Lielbritānija', 'Europe/London'),
  ('CDG', 'Parīzes Šarla de Golla',      'Parīze',    'Francija',      'Europe/Paris'),
  ('BER', 'Berlīnes Brandenburga',       'Berlīne',   'Vācija',        'Europe/Berlin'),
  ('HEL', 'Helsinku-Vantas',             'Helsinki',  'Somija',        'Europe/Helsinki'),
  ('BCN', 'Barselonas El Prat',          'Barselona', 'Spānija',       'Europe/Madrid')
) as v (code, name, city, country, tz)
 where not exists (select 1 from routes)
on conflict (code) do nothing;

-- Lidmašīnu modeļi un to sēdvietu izkārtojums
insert into aircraft_models (name, layout, rows, business_rows)
select * from (values
  ('Airbus A220-300', 'AC-DEF',  25, 3),
  ('Boeing 737-800',  'ABC-DEF', 30, 4),
  ('ATR 72-600',      'AC-DF',   18, 0)
) as v (name, layout, rows, business_rows)
 where not exists (select 1 from routes)
on conflict (name) do nothing;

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
 where not exists (select 1 from routes)
on conflict (registration) do nothing;

-- Reisi
insert into routes (flight_no, origin, destination, duration, base_price_eur)
select * from (values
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
) as v (flight_no, origin, destination, duration, base_price_eur)
 where not exists (select 1 from routes)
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

