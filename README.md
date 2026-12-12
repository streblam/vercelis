# VL Air: aviobiļešu rezervācijas sistēma

Klases darbs: Next.js 16 (App Router) + Postgres (Supabase), izvietots Vercel.
"VL Air" ir izdomāta aviokompānija; maksājumi ir simulēti.

## Iespējas

- Lidojumu meklēšana pēc maršruta un datuma, laiki katras lidostas vietējā laikā
- Laika tabula (`/timetable`): kurās dienās un cikos lido katrs reiss
- Sēdvietu karte pēc lidmašīnas modeļa, līdz 6 biļetēm vienā rezervācijā
- Rezervācijas apstiprinājums ar kodu, meklēšana pēc koda, atcelšana ar e-pasta apstiprinājumu
- Vienu vietu nevar pārdot divreiz: to nodrošina datubāzes unikālais indekss

## Datubāze

Shēma: [`db/schema.sql`](db/schema.sql).

| Entītija | Tabula |
|---|---|
| Lietotājs | `users` (kontaktpersona pēc e-pasta, bez pieteikšanās) |
| Lidosta | `airports` |
| Lidmašīna | `aircraft_models`, `aircraft_seats`, `aircraft` |
| Reiss | `routes` |
| Laika tabula | `schedules` |
| Lidojums | `flights` |
| Cenas | `fares` |
| Rezervācija | `bookings` |
| Biļete | `tickets` (cena iesaldēta pirkšanas brīdī) |
| Maksājums | `payments` (simulēts) |

## Palaišana lokāli

```bash
npm install
vercel env pull .env.local   # datubāzes savienojums no Vercel projekta
npm run db:setup             # tabulas + demo dati (tikai tukšai DB) + lidojumi 30 dienas uz priekšu
npm run dev
```

`npm run db:setup` var palaist atkārtoti: tas neko nedublē un pagarina lidojumu sarakstu.

## Reālās lidostas (OurAirports): pašlaik izmantotie dati

Datubāzē pašlaik ir tīkls no Rīgas uz 27 galamērķiem ar reālām lidostām no
[OurAirports](https://ourairports.com/data/) (public domain): nosaukums, valsts un koordinātas.
No attāluma tiek aprēķināts lidojuma ilgums, lidmašīnas tips (ATR 72 / A220 / 737) un bāzes cena.
Galamērķi ir tipiski Rīgas lidostas galamērķi; izlidošanas laiki un dienas ir ģenerēti,
atpakaļreiss izlido ~50 min pēc ielidošanas galamērķa vietējā laikā.
Galamērķu saraksts: `DESTINATIONS` failā [`scripts/import-ourairports.mjs`](scripts/import-ourairports.mjs).

```bash
npm run import:airports                                # kopsavilkums, datubāze netiek mainīta
npm run import:airports -- --check                     # izmēģina transakcijā un atceļ
npm run import:airports -- --apply --delete-bookings   # aizvieto reisus datubāzē
```

Reģistrācija nav vajadzīga. OurAirports fails (~13 MB) tiek saglabāts `db/import/`; `--refresh` lejupielādē no jauna.

## Reālie lidojumu dati (AeroDataBox, nav obligāti)

Ja vajag arī reālus izlidošanas laikus, tīklu var aizstāt ar reāliem Rīgas lidostas reisiem: maršruti, izlidošanas laiki,
nedēļas dienas un lidmašīnu tipi. Aviokompānija lapā paliek "VL Air", un cenas tiek aprēķinātas,
jo reālu biļešu cenu bezmaksas avota nav.

1. Reģistrējies [API.market](https://api.market/store/aedbx/aerodatabox) un abonē AeroDataBox bezmaksas plānu.
2. Ieliec atslēgu `.env.local`: `AERODATABOX_API_KEY=...`
   (vai pievieno to Vercel projektam un palaid `vercel env pull .env.local`).
3. Ielādē datus un apskati kopsavilkumu (datubāze netiek mainīta):

   ```bash
   npm run import:flights
   ```

   7 dienas = 14 pieprasījumi ≈ 28 API vienības (bezmaksas plānā ir ~400).
   Dati tiek saglabāti `db/import/` (nav git repozitorijā), tāpēc atkārtoti var izmantot `--from-cache`.
4. Izmēģini ierakstīšanu bez izmaiņām: `npm run import:flights -- --from-cache --check`
5. Ieraksti datubāzē: `npm run import:flights -- --from-cache --apply`.
   Imports aizvieto visus reisus un lidojumus, tāpēc, ja datubāzē jau ir rezervācijas,
   tas jāapstiprina ar `--delete-bookings`.

Opcijas: `--airport RIX`, `--days 7` (1–14).
