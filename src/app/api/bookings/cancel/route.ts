import { cancelBooking } from "@/lib/bookings";
import { notifyAdmins } from "@/lib/notify";
import { formatPLN } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Anulowanie rezerwacji przez gościa (zwrot wg polityki obiektu). */
export async function POST(request: Request) {
  let body: { code?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Nieprawidłowe dane." }, { status: 400 });
  }
  if (!body.code) return Response.json({ ok: false, error: "Brak numeru rezerwacji." }, { status: 400 });

  const result = await cancelBooking(body.code, "Anulowana przez gościa", false);
  if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 400 });

  await notifyAdmins({
    type: "booking_cancelled",
    title: "❌ REZERWACJA ANULOWANA",
    body: [
      `Rezerwacja: <b>#${body.code}</b>`,
      `Powód: anulowanie przez gościa`,
      `Zwrot: <b>${formatPLN(result.refundAmount)}</b> (${result.refundPercent}% wpłaty)`,
      `Termin został zwolniony w kalendarzu.`,
    ].join("\n"),
    payload: { bookingCode: body.code },
  });

  return Response.json({ ok: true, refundAmount: result.refundAmount, refundPercent: result.refundPercent });
}
