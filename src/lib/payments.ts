import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, paymentEvents, paymentMethods, payments, properties } from "@/db/schema";
import { formatPLN } from "@/lib/format";
import { notifyAdmins } from "@/lib/notify";
import { formatDatePL } from "@/lib/dates";
import { p24Configured, p24Refund, p24Register, p24Verify, p24VerifyNotificationSign } from "@/lib/przelewy24";
import { getSettings } from "@/lib/settings";

export type PaymentMethodRow = typeof paymentMethods.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;

export const PAYMENT_METHOD_SEED: {
  key: string;
  label: string;
  description: string;
  icon: string;
  providerMethodId: number | null;
  isOnline: boolean;
  sortOrder: number;
}[] = [
  { key: "blik", label: "BLIK", description: "Zapłać kodem BLIK w swojej aplikacji banku.", icon: "📱", providerMethodId: 25, isOnline: true, sortOrder: 1 },
  { key: "fast_transfer", label: "Szybki przelew online", description: "Przelew z banku (Blue Media / Pay-by-link).", icon: "🏦", providerMethodId: 0, isOnline: true, sortOrder: 2 },
  { key: "card", label: "Karta płatnicza", description: "Visa, Mastercard, Apple Pay, Google Pay.", icon: "💳", providerMethodId: 490, isOnline: true, sortOrder: 3 },
];

/** Metody wycofane z oferty – usuwane z bazy przy pierwszym odczycie. */
const RETIRED_PAYMENT_METHODS = ["traditional_transfer"];

export async function ensurePaymentMethods(): Promise<void> {
  const existing = await db.select({ key: paymentMethods.key }).from(paymentMethods);
  const have = new Set(existing.map((e) => e.key));
  const missing = PAYMENT_METHOD_SEED.filter((m) => !have.has(m.key));
  if (missing.length > 0) {
    await db.insert(paymentMethods).values(missing).onConflictDoNothing();
  }
  for (const key of RETIRED_PAYMENT_METHODS) {
    if (have.has(key)) {
      await db.delete(paymentMethods).where(eq(paymentMethods.key, key));
    }
  }
}

export async function listPaymentMethods(onlyEnabled = true): Promise<PaymentMethodRow[]> {
  await ensurePaymentMethods();
  const rows = await db.select().from(paymentMethods).orderBy(paymentMethods.sortOrder);
  return onlyEnabled ? rows.filter((r) => r.isEnabled) : rows;
}

export async function setPaymentMethodEnabled(key: string, enabled: boolean): Promise<PaymentMethodRow | null> {
  const rows = await db
    .update(paymentMethods)
    .set({ isEnabled: enabled, updatedAt: new Date() })
    .where(eq(paymentMethods.key, key))
    .returning();
  return rows[0] ?? null;
}

export function baseUrl(): string {
  const fromEnv = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? process.env.VERCEL_URL;
  if (fromEnv) return fromEnv.startsWith("http") ? fromEnv : `https://${fromEnv}`;
  return "http://localhost:3000";
}

/** Czy bramka płatności jest gotowa do przyjmowania płatności. */
export function paymentsAvailable(): boolean {
  return p24Configured();
}

/* -------------------------------------------------------------------------- */
/*  ROZPOCZĘCIE PŁATNOŚCI                                                     */
/* -------------------------------------------------------------------------- */

export type StartPaymentResult =
  | { ok: true; redirectUrl: string; payment: PaymentRow }
  | { ok: false; error: string };

/** Rozpoczyna płatność online za całą wartość rezerwacji (wybraną metodą). */
export async function startPayment(input: {
  bookingCode: string;
  methodKey: string;
}): Promise<StartPaymentResult> {
  await ensurePaymentMethods();
  const settings = await getSettings();

  const bookingRows = await db
    .select({ booking: bookings, propertyName: properties.name, slug: properties.slug })
    .from(bookings)
    .innerJoin(properties, eq(properties.id, bookings.propertyId))
    .where(eq(bookings.code, input.bookingCode))
    .limit(1);
  const found = bookingRows[0];
  if (!found) return { ok: false, error: "Nie znaleziono rezerwacji." };
  const booking = found.booking;

  if (!["pending", "confirmed"].includes(booking.status)) {
    return { ok: false, error: "Ta rezerwacja nie może być już opłacona." };
  }

  const methodRows = await db.select().from(paymentMethods).where(eq(paymentMethods.key, input.methodKey)).limit(1);
  const method = methodRows[0];
  if (!method || !method.isEnabled) {
    return { ok: false, error: "Wybrana metoda płatności jest chwilowo niedostępna." };
  }

  const amount = Math.max(0, booking.totalAmount - booking.paidAmount);
  if (amount <= 0) return { ok: false, error: "Rezerwacja jest już w pełni opłacona." };

  if (!paymentsAvailable()) {
    await notifyAdmins({
      type: "payment_config_missing",
      title: "⚠️ BRAMKA PŁATNOŚCI NIESKONFIGUROWANA",
      body: [
        `Klient chce opłacić rezerwację <b>#${booking.code}</b> (${formatPLN(amount)}),`,
        `ale brakuje kluczy Przelewy24.`,
        "",
        "Uzupełnij w zmiennych środowiskowych: <code>P24_MERCHANT_ID</code>, <code>P24_API_KEY</code>, <code>P24_CRC</code>.",
      ].join("\n"),
      payload: { bookingCode: booking.code },
    });
    return {
      ok: false,
      error:
        "Płatność online jest chwilowo niedostępna. Skontaktuj się z nami: kontakt@domywnaturze.pl lub +48 600 000 000.",
    };
  }

  const orderRef = `${booking.code}-F-${Date.now().toString(36)}`;
  const description = `${found.propertyName} – rezerwacja ${booking.code} (${formatDatePL(booking.checkIn)}–${formatDatePL(booking.checkOut)})`;

  const inserted = await db
    .insert(payments)
    .values({
      bookingId: booking.id,
      provider: "przelewy24",
      orderRef,
      kind: "full",
      methodKey: method.key,
      amount,
      currency: "PLN",
      status: "pending",
      description,
    })
    .returning();
  const payment = inserted[0]!;

  try {
    // Kod BLIK / dane karty klient wpisuje wyłącznie na stronie operatora.
    const session = await p24Register({
      sessionId: orderRef,
      amount,
      description,
      email: booking.guestEmail,
      urlReturn: `${baseUrl()}/api/payments/return?orderRef=${encodeURIComponent(orderRef)}`,
      urlStatus: `${baseUrl()}/api/payments/webhook/przelewy24`,
      methodId: method.providerMethodId,
      timeLimit: settings.payments.holdMinutes,
    });

    await db
      .update(payments)
      .set({ sessionId: orderRef, providerTransactionId: session.token })
      .where(eq(payments.id, payment.id));

    // Powiadomienie na Telegram: wybrana metoda i kwota (bez danych wrażliwych).
    await notifyAdmins({
      type: "payment_started",
      title: "💳 PŁATNOŚĆ ROZPOCZĘTA",
      body: [
        `Domek: <b>${found.propertyName}</b>`,
        `Rezerwacja: <b>#${booking.code}</b>`,
        `Kwota: <b>${formatPLN(amount)}</b>`,
        `Metoda: <b>${method.label}</b>`,
        `Termin: ${formatDatePL(booking.checkIn)} – ${formatDatePL(booking.checkOut)}`,
        `Status: <b>OCZEKUJE NA POTWIERDZENIE OPERATORA</b>`,
        "",
        `Klient: ${booking.guestName}, tel. ${booking.guestPhone}`,
        "<i>Kod BLIK i dane karty klient wpisuje wyłącznie na stronie operatora – nigdy u nas.</i>",
        "",
        "Gdy wpłata wpłynie na konto (np. potwierdzenie z banku), oznacz ją jako otrzymaną.",
      ].join("\n"),
      payload: { bookingCode: booking.code, orderRef, methodKey: method.key },
      keyboard: {
        inline_keyboard: [
          [{ text: "✅ Płatność otrzymana", callback_data: `pay:mark:${orderRef}` }],
          [{ text: "❌ Płatność nieudana", callback_data: `pay:fail:${orderRef}` }],
        ],
      },
    });

    return { ok: true, redirectUrl: session.redirectUrl, payment };
  } catch (error) {
    console.error("[payments] p24 register failed", error);
    await db
      .update(payments)
      .set({ status: "failed", rawPayload: { error: String(error) } })
      .where(eq(payments.id, payment.id));
    return { ok: false, error: "Nie udało się połączyć z operatorem płatności. Spróbuj ponownie za chwilę." };
  }
}

/* -------------------------------------------------------------------------- */
/*  POTWIERDZENIE PŁATNOŚCI (idempotentne)                                    */
/* -------------------------------------------------------------------------- */

export async function markPaymentPaid(params: {
  orderRef: string;
  providerTransactionId?: string | null;
  feeAmount?: number;
  methodKey?: string | null;
  rawPayload?: unknown;
}): Promise<{ ok: boolean; duplicate?: boolean; payment?: PaymentRow; bookingCode?: string }> {
  const result = await db.transaction(async (tx) => {
    const rows = await tx.select().from(payments).where(eq(payments.orderRef, params.orderRef)).for("update").limit(1);
    const payment = rows[0];
    if (!payment) return { ok: false as const };
    if (payment.status === "paid") return { ok: true as const, duplicate: true, payment };

    const updatedPayment = await tx
      .update(payments)
      .set({
        status: "paid",
        paidAt: new Date(),
        providerTransactionId: params.providerTransactionId ?? payment.providerTransactionId,
        feeAmount: params.feeAmount ?? payment.feeAmount,
        methodKey: params.methodKey ?? payment.methodKey,
        rawPayload: (params.rawPayload ?? payment.rawPayload) as never,
      })
      .where(eq(payments.id, payment.id))
      .returning();

    const bookingRows = await tx.select().from(bookings).where(eq(bookings.id, payment.bookingId)).for("update").limit(1);
    const booking = bookingRows[0];
    if (!booking) return { ok: false as const };

    const paidAmount = booking.paidAmount + payment.amount;
    const paymentStatus = paidAmount >= booking.totalAmount ? "paid" : paidAmount > 0 ? "deposit_paid" : "unpaid";
    await tx
      .update(bookings)
      .set({
        paidAmount,
        paymentStatus,
        status: booking.status === "pending" ? "confirmed" : booking.status,
        paymentMethodKey: params.methodKey ?? booking.paymentMethodKey,
        holdExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));

    await tx.insert(paymentEvents).values({
      paymentId: payment.id,
      eventId: `paid:${payment.orderRef}`,
      type: "payment.paid",
      signatureValid: true,
      payload: (params.rawPayload ?? {}) as never,
    });

    return { ok: true as const, payment: updatedPayment[0]!, bookingCode: booking.code, booking, paidAmount, paymentStatus };
  });

  if (!result.ok) return { ok: false };
  if (result.duplicate) return { ok: true, duplicate: true, payment: result.payment };

  const booking = result.booking!;
  const propertyRows = await db
    .select({ name: properties.name })
    .from(properties)
    .where(eq(properties.id, booking.propertyId))
    .limit(1);
  const methodRows = await db
    .select({ label: paymentMethods.label })
    .from(paymentMethods)
    .where(eq(paymentMethods.key, result.payment!.methodKey ?? ""));
  const methodLabel = methodRows[0]?.label ?? result.payment?.methodKey ?? "–";
  const isFull = result.paymentStatus === "paid";

  await notifyAdmins({
    type: "payment_paid",
    title: "💳 NOWA PŁATNOŚĆ – OPŁACONA",
    body: [
      `Domek: <b>${propertyRows[0]?.name ?? "–"}</b>`,
      `Rezerwacja: <b>#${booking.code}</b>`,
      `Kwota: <b>${formatPLN(result.payment!.amount)}</b> (płatność za pobyt)`,
      `Metoda: <b>${methodLabel}</b>`,
      `Termin: ${formatDatePL(booking.checkIn)} – ${formatDatePL(booking.checkOut)}`,
      `Status płatności rezerwacji: <b>${isFull ? "OPŁACONO W CAŁOŚCI" : "CZĘŚCIOWO OPŁACONA"}</b>`,
      result.paymentStatus === "paid"
        ? ""
        : `Pozostało do zapłaty: <b>${formatPLN(Math.max(0, booking.totalAmount - result.paidAmount!))}</b>`,
      `Prowizja operatora: ${formatPLN(result.payment!.feeAmount)}`,
    ]
      .filter(Boolean)
      .join("\n"),
    payload: { bookingCode: booking.code, orderRef: params.orderRef, amount: result.payment!.amount },
  });

  return { ok: true, payment: result.payment, bookingCode: result.bookingCode };
}

export async function markPaymentFailed(orderRef: string, rawPayload?: unknown): Promise<void> {
  const rows = await db.select().from(payments).where(eq(payments.orderRef, orderRef)).limit(1);
  const payment = rows[0];
  if (!payment || payment.status === "paid") return;
  await db
    .update(payments)
    .set({ status: "failed", rawPayload: (rawPayload ?? {}) as never })
    .where(eq(payments.id, payment.id));
  await notifyAdmins({
    type: "payment_failed",
    title: "⚠️ PŁATNOŚĆ NIEUDANA",
    body: `Zamówienie: <code>${orderRef}</code>\nKwota: <b>${formatPLN(payment.amount)}</b>\nKlient może ponowić płatność z linku rezerwacji.`,
    payload: { orderRef },
  });
}

/* -------------------------------------------------------------------------- */
/*  WEBHOOKI                                                                  */
/* -------------------------------------------------------------------------- */

export async function processPrzelewy24Notification(payload: Record<string, string>): Promise<boolean> {
  const eventId = `p24:${payload.sessionId}:${payload.orderId}:${payload.amount}`;
  const already = await db.select({ id: paymentEvents.id }).from(paymentEvents).where(eq(paymentEvents.eventId, eventId)).limit(1);
  if (already.length > 0) return true;

  const signOk = p24VerifyNotificationSign(payload);
  await db
    .insert(paymentEvents)
    .values({ eventId, type: "p24.notification", signatureValid: signOk, payload: payload as never })
    .onConflictDoNothing();

  if (!signOk) return false;

  // Dodatkowa weryfikacja w API operatora – nie ufamy samemu webhookowi.
  let verified = false;
  try {
    verified = await p24Verify({
      sessionId: payload.sessionId,
      amount: Number(payload.amount),
      orderId: Number(payload.orderId),
      currency: payload.currency,
    });
  } catch (error) {
    console.error("[payments] p24 verify error", error);
  }
  if (!verified) return false;

  await markPaymentPaid({
    orderRef: payload.sessionId,
    providerTransactionId: String(payload.orderId),
    methodKey: mapP24Method(payload.methodId),
    rawPayload: { ...payload, sign: "***" },
  });
  return true;
}

function mapP24Method(methodId: string | undefined): string | null {
  const id = Number(methodId ?? 0);
  if (id === 25) return "blik";
  if (id === 490) return "card";
  if (id > 0) return "fast_transfer";
  return null;
}

/* -------------------------------------------------------------------------- */
/*  ZWROTY                                                                    */
/* -------------------------------------------------------------------------- */

export async function refundPayment(paymentId: string, amount?: number): Promise<{ ok: boolean; error?: string }> {
  const rows = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  const payment = rows[0];
  if (!payment) return { ok: false, error: "Nie znaleziono płatności." };
  if (payment.status !== "paid") return { ok: false, error: "Zwrot możliwy tylko dla opłaconej płatności." };

  const refundAmount = amount ?? payment.amount;
  let providerOk = true;
  if (payment.provider === "przelewy24" && p24Configured()) {
    providerOk = await p24Refund({
      orderId: Number(payment.providerTransactionId ?? 0),
      sessionId: payment.sessionId ?? payment.orderRef,
      amount: refundAmount,
    });
  }
  if (!providerOk) return { ok: false, error: "Operator odrzucił zwrot." };

  await db
    .update(payments)
    .set({
      status: "refunded",
      refundedAt: new Date(),
      rawPayload: sql`coalesce(${payments.rawPayload}, '{}'::jsonb) || ${JSON.stringify({ refundAmount })}::jsonb` as never,
    })
    .where(eq(payments.id, payment.id));

  const bookingRows = await db.select().from(bookings).where(eq(bookings.id, payment.bookingId)).limit(1);
  const booking = bookingRows[0];
  if (booking) {
    const paidAmount = Math.max(0, booking.paidAmount - refundAmount);
    await db
      .update(bookings)
      .set({
        paidAmount,
        paymentStatus: paidAmount === 0 ? "refunded" : "partially_refunded",
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id));
  }

  await notifyAdmins({
    type: "payment_refunded",
    title: "↩️ ZWROT PŁATNOŚCI",
    body: `Zamówienie: <code>${payment.orderRef}</code>\nKwota zwrotu: <b>${formatPLN(refundAmount)}</b>`,
    payload: { orderRef: payment.orderRef },
  });
  return { ok: true };
}

export async function listPayments(filter?: { status?: string[]; limit?: number }) {
  const conditions = [];
  if (filter?.status?.length) conditions.push(inArray(payments.status, filter.status));
  const query = db
    .select({
      payment: payments,
      bookingCode: bookings.code,
      guestName: bookings.guestName,
      propertyName: properties.name,
    })
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .innerJoin(properties, eq(properties.id, bookings.propertyId))
    .orderBy(desc(payments.createdAt))
    .limit(filter?.limit ?? 20);
  if (conditions.length) return query.where(and(...conditions));
  return query;
}
