// SQL, kas no laika tabulas (schedules) ģenerē sēdvietas, konkrētus lidojumus un cenas.
// JS modulis (nevis .sql fails), lai to var izmantot gan Next.js serveris (sinhronizācijas poga),
// gan Node skripti (npm run db:setup, npm run sync) bez failu nolasīšanas no diska.
// Atkārtota palaišana neko nedublē un pagarina lidojumu sarakstu līdz 60 dienām no šodienas.

export const HORIZON_DAYS = 60;

export const GENERATE_SQL = /* sql */ `
-- Ģenerē sēdvietas, konkrētus lidojumus un cenas no laika tabulas (schedules).
-- Darbojas gan ar demonstrācijas tīklu, gan ar importētiem reālajiem datiem.
-- Atkārtota palaišana neko nedublē un pagarina lidojumu sarakstu līdz 60 dienām no šodienas.

-- Katra lidmašīnas modeļa sēdvietas pēc izkārtojuma (layout) un rindu skaita
insert into aircraft_seats (model_id, seat_no, row_no, letter, class)
select m.id, r || l, r, l, case when r <= m.business_rows then 'business' else 'economy' end
  from aircraft_models m
 cross join generate_series(1, m.rows) as r
 cross join regexp_split_to_table(replace(m.layout, '-', ''), '') as l
on conflict (model_id, seat_no) do nothing;

-- Konkrēti lidojumi pēc laika tabulas nākamajām 60 dienām
insert into flights (route_id, schedule_id, aircraft_id, departs_at, arrives_at)
select r.id, s.id, s.aircraft_id,
       (d::date + s.departure_time) at time zone o.tz,
       (d::date + s.departure_time) at time zone o.tz + r.duration
  from schedules s
  join routes r   on r.id = s.route_id
  join airports o on o.code = r.origin
 cross join generate_series(greatest(current_date, s.valid_from),
                            least(current_date + 60, s.valid_to),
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
`;
