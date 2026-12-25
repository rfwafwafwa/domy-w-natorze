import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, payments } from "@/db/schema";
import { p24Configured, p24Verify } from "@/lib/przelewy24";
import { markPaymentPaid } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Powrót klienta z Przelewy24. Przekierowanie NIE jest źródłem prawdy –
 * status weryfikujemy dodatkowo w API operatora (webhook jest rozstrzygający).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const orderRef = url.searchParams.get("orderRef");

  if (!orderRef) {
    return Response.redirect(`${url.origin}/`, 302);
  }

  const rows = await db.select().from(payments).where(eq(payments.orderRef, orderRef)).limit(1);
  const payment = rows[0];
  if (!payment) return Response.redirect(`${url.origin}/`, 302);

  const bookingRows = await db.select({ code: bookings.code }).from(bookings).where(eq(bookings.id, payment.bookingId)).limit(1);
  const code = bookingRows[0]?.code;

  if (payment.status !== "paid" && p24Configured() && payment.providerTransactionId) {
    try {
      const verified = await p24Verify({
        sessionId: payment.sessionId ?? payment.orderRef,
        amount: payment.amount,
        orderId: Number(payment.providerTransactionId),
      });
      if (verified) {
        await markPaymentPaid({
          orderRef: payment.orderRef,
          providerTransactionId: payment.providerTransactionId,
          methodKey: payment.methodKey,
        });
      }
    } catch (error) {
      console.error("[p24 return] verify error", error);
    }
  }

  return Response.redirect(`${url.origin}/rezerwacja/${code ?? ""}`, 302);
}
