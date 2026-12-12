"use server";

import { redirect } from "next/navigation";
import { sql } from "@/lib/db";

export type CancelState = { error?: string };

/**
 * Atceļ rezervāciju. Pieteikšanās nav, tāpēc īpašnieku pārbaudām pēc e-pasta:
 * jāievada tas pats e-pasts, ar kuru rezervācija tika veikta.
 * Atceltās biļetes atbrīvo vietas (unikālais indekss attiecas tikai uz aktīvām biļetēm).
 */
export async function cancelBooking(code: string, _prev: CancelState, formData: FormData): Promise<CancelState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Ievadi e-pastu, ar kuru veici rezervāciju." };

  const result = await sql.begin(async (tx) => {
    const [booking] = await tx<{ id: number; status: string; email: string; departed: boolean }[]>`
      select b.id, b.status, u.email,
             exists (select 1 from tickets t join flights f on f.id = t.flight_id
                      where t.booking_id = b.id and f.departs_at <= now()) as departed
        from bookings b
        join users u on u.id = b.user_id
       where b.code = ${code}
         for update of b
    `;
    if (!booking) return "Rezervācija netika atrasta.";
    if (booking.email !== email) return "E-pasts nesakrīt ar rezervācijā norādīto.";
    if (booking.status === "cancelled") return "Šī rezervācija jau ir atcelta.";
    if (booking.departed) return "Lidojums jau ir izlidojis, rezervāciju vairs nevar atcelt.";

    await tx`update bookings set status = 'cancelled', cancelled_at = now() where id = ${booking.id}`;
    await tx`update tickets  set status = 'cancelled' where booking_id = ${booking.id}`;
    await tx`update payments set status = 'refunded'  where booking_id = ${booking.id}`;
    return null;
  });

  if (result) return { error: result };
  redirect(`/bookings/${code}`);
}
