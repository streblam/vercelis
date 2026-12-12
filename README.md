# VL Air: aviobiļešu rezervācijas sistēma

Klases darbs: Next.js 16 (App Router) + Postgres (Supabase), izvietots Vercel.
"VL Air" ir izdomāta aviokompānija; maksājumi ir simulēti.

## Iespējas

- Lidojumu meklēšana pēc maršruta un datuma ar cenu kalendāru (zemākā cena katrā dienā, lētākā diena iezīmēta)
- Tiešie reisi no Rīgas un starp tuvākajām pilsētām, kā arī savienojumi ar vienu pārsēšanos
  (45 min–12 h; ilgāka par 6 h tiek rādīta ar brīdinājumu), rezervējami vienā rezervācijā ar vietu izvēli katrā lidojumā
- Galamērķu saraksts ar zemāko cenu un izlidojumu tablo sākumlapā; laiki katras lidostas vietējā laikā
- Laika tabula (`/timetable`): reisi pa galamērķiem, meklēšana pēc pilsētas, koda vai reisa numura
- Datu sinhronizācija ar pogu lapas apakšā (vai `npm run sync`): rezervācijas netiek dzēstas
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
| Sinhronizācija | `sync_runs` (katra datu atjaunināšana un tās rezultāts) |

## Palaišana lokāli

```bash
npm install
vercel env pull .env.local   # datubāzes savienojums no Vercel projekta
npm run db:setup             # tabulas + demo dati (tikai tukšai DB) + lidojumi 60 dienas uz priekšu
npm run dev
```

`npm run db:setup` var palaist atkārtoti: tas neko nedublē un pagarina lidojumu sarakstu.

## Datu sinhronizācija

Poga **"Sinhronizēt datus"** lapas apakšā (vai `npm run sync` terminālī) ielādē datus no avota un atjaunina
reisus, laika tabulu, lidojumus (60 dienas uz priekšu) un cenas. Kods: [`src/lib/sync/`](src/lib/sync/).

- **Rezervācijas netiek dzēstas.** Maršruts tiek atpazīts pēc lidostu pāra, tāpēc reisa numurs nemainās;
  lidojumi, kuros ir biļetes, paliek, pat ja reiss vairs nelido.
- Viss notiek vienā transakcijā: kļūdas gadījumā datubāze netiek mainīta.
- Katra sinhronizācija tiek pierakstīta tabulā `sync_runs`; starp sinhronizācijām ir 60 s pauze.
- Avots tiek izvēlēts automātiski: **AeroDataBox**, ja ir iestatīts `AERODATABOX_API_KEY`, citādi **OurAirports**.

```bash
npm run sync                           # automātiski izvēlētais avots
npm run sync -- --source ourairports   # konkrēts avots
npm run sync -- --check                # izmēģina transakcijā un atceļ
npm run sync -- --cache                # izmanto iepriekš lejupielādētos datus no db/import/
```

### OurAirports (noklusējums, atslēga nav vajadzīga)

Reālas lidostas no [OurAirports](https://ourairports.com/data/) (public domain): nosaukums, valsts un koordinātas.
No attāluma tiek aprēķināts lidojuma ilgums, lidmašīnas tips (ATR 72 / A220 / 737) un bāzes cena.
Galamērķi ir tipiski Rīgas lidostas galamērķi (`DESTINATIONS` failā
[`src/lib/sync/ourairports.mjs`](src/lib/sync/ourairports.mjs)). Izlidošanas laiki no Rīgas ir izvēlēti tā,
lai Rīgā sanāktu pārsēšanās starp pēc iespējas vairāk pilsētām. Papildus katra pilsēta ir savienota ar
līdz 4 tuvākajām (300–2500 km) ar 2–3 tiešajiem reisiem nedēļā.

### AeroDataBox (reāls lidojumu saraksts, vajag atslēgu)

1. Reģistrējies [API.market](https://api.market/store/aedbx/aerodatabox) un abonē AeroDataBox bezmaksas plānu.
2. Ieliec atslēgu `.env.local` un Vercel projekta vides mainīgajos: `AERODATABOX_API_KEY=...`
   (nav obligāti: `AERODATABOX_PROVIDER=rapidapi`, `AERODATABOX_DAYS=7`).
3. Nospied "Sinhronizēt datus" vai palaid `npm run sync`. 7 dienas = 14 pieprasījumi ≈ 28 API vienības.

Reālo aviokompāniju nosaukumi un reisu numuri lapā netiek rādīti (tikai `routes.source_ref`), un dati netiek
glabāti git repozitorijā (`db/import/` ir `.gitignore`), jo AeroDataBox noteikumi neļauj tos izplatīt.
