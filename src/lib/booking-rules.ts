// Kopīgi rezervācijas noteikumi (izmanto gan forma, gan server action).
export const MAX_SEATS_PER_BOOKING = 6;

/** Pārsēšanās laiks savienojumā: vismaz 45 min, ne vairāk kā 12 h. */
export const MIN_CONNECTION_MINUTES = 45;
export const MAX_CONNECTION_MINUTES = 720;
/** Ilgāka pārsēšanās tiek rādīta ar brīdinājumu. */
export const LONG_LAYOVER_MINUTES = 360;
