import { formatDatePL } from "@/lib/dates";
import { formatPLN } from "@/lib/format";
import { createBooking } from "@/lib/bookings";
import { notifyAdmins } from "@/lib/notify";
import { listPaymentMethods, startPayment } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { properties } from "@/db/schema";

export const dynamic = "force-dynamic";

type Body = {
  propertyId?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  guestNote?: string;
  paymentMethodKey?: string;
};

export async function POST(request: Request) {
  let body: Body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Nieprawidłowe dane." }, { status: 400 });
  }

  if (!body.propertyId || !body.checkIn || !body.checkOut || !body.paymentMethodKey) {
    return Response.json({ ok: false, error: "Uzupełnij wszystkie pola formularza." }, { status: 400 });
  }

  const methods = await listPaymentMethods(true);
  if (!methods.some((m) => m.key === body.paymentMethodKey)) {
    return Response.json({ ok: false, error: "Wybrana metoda płatności jest niedostępna." }, { status: 400 });
  }

  const settings = await getSettings();
  const result = await createBooking({
    propertyId: body.propertyId,
    checkIn: body.checkIn,
    checkOut: body.checkOut,
    guests: Number(body.guests ?? 2),
    guestName: body.guestName ?? "",
    guestEmail: body.guestEmail ?? "",
    guestPhone: body.guestPhone ?? "",
    guestNote: body.guestNote,
    paymentMethodKey: body.paymentMethodKey,
  }, settings);

  if (!result.ok) {
    return Response.json({ ok: false, error: result.error, code: result.code }, { status: result.code === "CONFLICT" ? 409 : 400 });
  }

  const booking = result.booking;
  const method = methods.find((m) => m.key === body.paymentMethodKey);
  const propertyRows = await db
    .select({ name: properties.name })
    .from(properties)
    .where(eq(properties.id, booking.propertyId))
    .limit(1);

  await notifyAdmins({
    type: "booking_created",
    title: "🔔 NOWA REZERWACJA!",
    body: [
      `Numer rezerwacji: <b>#${booking.code}</b>`,
      `Domek: <b>${propertyRows[0]?.name ?? "–"}</b>`,
      `Termin: ${formatDatePL(booking.checkIn)} – ${formatDatePL(booking.checkOut)} (${booking.nights} nocy)`,
      `Goście: ${booking.guests}`,
      `Wartość: <b>${formatPLN(booking.totalAmount)}</b>`,
      `Metoda płatności: <b>${method?.label ?? body.paymentMethodKey}</b>`,
      `Status płatności: <b>OCZEKUJE</b>`,
      `Klient: ${booking.guestName}, tel. ${booking.guestPhone}`,
      `Blokada terminu wygasa: ${booking.holdExpiresAt ? new Date(booking.holdExpiresAt).toLocaleString("pl-PL") : "—"}`,
      `Klient dostanie link do płatności na e-mail. Zarządzaj w menu 📅 Rezerwacje.`,
    ].join("\n"),
    payload: { bookingCode: booking.code },
  });

  // Automatyczne przejście do płatności
  const payment = await startPayment({
    bookingCode: booking.code,
    methodKey: body.paymentMethodKey,
  });

  if (!payment.ok) {
    return Response.json({
      ok: true,
      code: booking.code,
      redirectUrl: `/rezerwacja/${booking.code}`,
      paymentError: payment.error,
    });
  }

  return Response.json({
    ok: true,
    code: booking.code,
    redirectUrl: payment.redirectUrl,
    amount: payment.payment.amount,
  });
}
