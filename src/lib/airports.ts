// Lidostas, uz kurām lido mūsu izdomātā aviokompānija.
// Laika josla vajadzīga, lai izlidošanas un ielidošanas laiku rādītu vietējā laikā.
export const AIRPORTS = {
  RIX: { city: "Rīga", tz: "Europe/Riga" },
  LHR: { city: "Londona", tz: "Europe/London" },
  CDG: { city: "Parīze", tz: "Europe/Paris" },
  BER: { city: "Berlīne", tz: "Europe/Berlin" },
  HEL: { city: "Helsinki", tz: "Europe/Helsinki" },
  BCN: { city: "Barselona", tz: "Europe/Madrid" },
} as const;

export type AirportCode = keyof typeof AIRPORTS;

export const AIRPORT_CODES = Object.keys(AIRPORTS) as AirportCode[];

export function isAirportCode(value: unknown): value is AirportCode {
  return typeof value === "string" && value in AIRPORTS;
}

export function airportTz(code: string): string {
  return isAirportCode(code) ? AIRPORTS[code].tz : "Europe/Riga";
}

export function airportCity(code: string): string {
  return isAirportCode(code) ? AIRPORTS[code].city : code;
}
