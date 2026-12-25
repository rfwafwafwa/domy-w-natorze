import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pricingRules, properties } from "@/db/schema";
import { getPriceOverrides } from "@/lib/properties";
import { quoteBooking, type PricingRule } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Wycena rezerwacji: ceny sezonowe, weekendowe, rabaty, pełna kwota do zapłaty. */
export async function POST(request: Request) {
  let body: { propertyId?: string; checkIn?: string; checkOut?: string; guests?: number };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Nieprawidłowe dane." }, { status: 400 });
  }

  if (!body.propertyId || !body.checkIn || !body.checkOut) {
    return Response.json({ ok: false, error: "Brak wymaganych danych." }, { status: 400 });
  }

  const rows = await db.select().from(properties).where(eq(properties.id, body.propertyId)).limit(1);
  const property = rows[0];
  if (!property) return Response.json({ ok: false, error: "Nie znaleziono domku." }, { status: 404 });

  const [rules, settings, overrides] = await Promise.all([
    db.select().from(pricingRules).where(eq(pricingRules.propertyId, property.id)),
    getSettings(),
    getPriceOverrides(property.id, body.checkIn, body.checkOut),
  ]);

  const quote = quoteBooking({
    property,
    rules: rules as PricingRule[],
    priceOverrides: overrides,
    checkIn: body.checkIn,
    checkOut: body.checkOut,
    guests: Number(body.guests ?? 2),
    settings,
  });

  return Response.json({
    ok: quote.errors.length === 0,
    quote,
    payments: {
      minBookingAmount: settings.payments.minBookingAmount,
      holdMinutes: settings.payments.holdMinutes,
    },
  });
}
