import { startPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

/** Ponowienie płatności lub dopłata pozostałej kwoty. */
export async function POST(request: Request) {
  let body: { code?: string; methodKey?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Nieprawidłowe dane." }, { status: 400 });
  }
  if (!body.code || !body.methodKey) {
    return Response.json({ ok: false, error: "Brak danych." }, { status: 400 });
  }

  const result = await startPayment({
    bookingCode: body.code,
    methodKey: body.methodKey,
  });

  if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 400 });
  return Response.json({ ok: true, redirectUrl: result.redirectUrl, amount: result.payment.amount });
}
