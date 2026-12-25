import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { availability, bookings, pricingRules, properties } from "@/db/schema";
import { diffDays, isValidISODate, nightsBetween, todayISO } from "@/lib/dates";
import { quoteBooking, type PricingRule } from "@/lib/pricing";
import { getSettings, type PlatformSettings } from "@/lib/settings";

/* -------------------------------------------------------------------------- */
/*  INFRASTRUKTURA BAZY: ograniczenie wykluczające + sekwencja numerów        */
/* -------------------------------------------------------------------------- */

let infrastructureReady = false;

/**
 * Tworzy w PostgreSQL ograniczenie EXCLUDE, które fizycznie uniemożliwia
 * podwójną rezerwację tego samego domku w tym samym terminie.
 */
export async function ensureBookingInfrastructure(): Promise<void> {
  if (infrastructureReady) return;
  const client = await pool.connect();
  try {
    await client.query("create extension if not exists btree_gist");
    await client.query("create sequence if not exists booking_code_seq start 1000");
    const check = await client.query<{ exists: boolean }>(
      `select exists(
         select 1 from pg_constraint where conname = 'bookings_no_overlap'
       ) as exists`,
    );
    if (!check.rows[0]?.exists) {
      await client.query(`
        alter table bookings
        add constraint bookings_no_overlap
        exclude using gist (
          property_id with =,
          daterange(check_in, check_out, '[)') with &&
        ) where (status in ('pending', 'confirmed'))
      `);
    }
    infrastructureReady = true;
  } catch (error) {
    console.error("[bookings] ensureBookingInfrastructure failed", error);
  } finally {
    client.release();
  }
}

/* -------------------------------------------------------------------------- */
/*  WYGAŚNIĘCIE NIEPOTWIERDZONYCH BLOKAD                                      */
/* -------------------------------------------------------------------------- */

export async function expireStaleHolds(): Promise<number> {
  const result = await db
    .update(bookings)
    .set({ status: "expired", updatedAt: new Date() })
    .where(and(eq(bookings.status, "pending"), lt(bookings.holdExpiresAt, new Date())))
    .returning({ id: bookings.id });
  return result.length;
}

/* -------------------------------------------------------------------------- */
/*  TWORZENIE REZERWACJI                                                      */
/* -------------------------------------------------------------------------- */

export type CreateBookingInput = {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestNote?: string;
  paymentMethodKey: string;
  source?: string;
};

export type CreateBookingResult =
  | { ok: true; booking: typeof bookings.$inferSelect }
  | { ok: false; error: string; code: "VALIDATION" | "CONFLICT" | "NOT_FOUND" };

export async function createBooking(
  input: CreateBookingInput,
  settingsOverride?: PlatformSettings,
): Promise<CreateBookingResult> {
  await ensureBookingInfrastructure();
  await expireStaleHolds();

  const settings = settingsOverride ?? (await getSettings());

  if (!isValidISODate(input.checkIn) || !isValidISODate(input.checkOut)) {
    return { ok: false, error: "Nieprawidłowy termin pobytu.", code: "VALIDATION" };
  }
  if (!input.guestName?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.guestEmail ?? "")) {
    return { ok: false, error: "Podaj imię i nazwisko oraz poprawny adres e-mail.", code: "VALIDATION" };
  }
  if (!/^[+\d][\d\s-]{7,}$/.test(input.guestPhone ?? "")) {
    return { ok: false, error: "Podaj poprawny numer telefonu.", code: "VALIDATION" };
  }

  try {
    const booking = await db.transaction(async (tx) => {
      // 1. Blokada wiersza domku – serializuje równoległe próby rezerwacji
      const lockedRows = await tx
        .select()
        .from(properties)
        .where(eq(properties.id, input.propertyId))
        .for("update")
        .limit(1);
      const property = lockedRows[0];
      if (!property || property.status !== "published") {
        throw new BookingError("NOT_FOUND", "Domek jest niedostępny.");
      }

      // 2. Kolizje z istniejącymi rezerwacjami
      const conflicts = await tx
        .select({ code: bookings.code })
        .from(bookings)
        .where(
          and(
            eq(bookings.propertyId, property.id),
            inArray(bookings.status, ["pending", "confirmed"]),
            sql`${bookings.checkIn} < ${input.checkOut}::date`,
            sql`${bookings.checkOut} > ${input.checkIn}::date`,
          ),
        )
        .limit(1);
      if (conflicts.length > 0) {
        throw new BookingError("CONFLICT", "Ten termin jest już zajęty. Wybierz inny.");
      }

      // 3. Ręczne blokady w kalendarzu
      const blocked = await tx
        .select({ date: availability.date })
        .from(availability)
        .where(
          and(
            eq(availability.propertyId, property.id),
            eq(availability.status, "blocked"),
            sql`${availability.date} >= ${input.checkIn}::date`,
            sql`${availability.date} < ${input.checkOut}::date`,
          ),
        )
        .limit(1);
      if (blocked.length > 0) {
        throw new BookingError("CONFLICT", "Właściciel zablokował ten termin w kalendarzu.");
      }

      // 4. Wycena
      const rules = await tx.select().from(pricingRules).where(eq(pricingRules.propertyId, property.id));
      const overridesRows = await tx
        .select({ date: availability.date, priceOverride: availability.priceOverride })
        .from(availability)
        .where(
          and(
            eq(availability.propertyId, property.id),
            sql`${availability.date} >= ${input.checkIn}::date`,
            sql`${availability.date} < ${input.checkOut}::date`,
          ),
        );
      const priceOverrides: Record<string, number | null> = {};
      for (const row of overridesRows) priceOverrides[row.date] = row.priceOverride;

      const quote = quoteBooking({
        property,
        rules: rules as PricingRule[],
        priceOverrides,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        guests: input.guests,
        settings,
      });

      if (quote.errors.length > 0) {
        throw new BookingError("VALIDATION", quote.errors[0]);
      }

      // 5. Blokada czasowa terminu na czas płatności
      const holdExpiresAt = new Date(Date.now() + settings.payments.holdMinutes * 60_000);

      // 6. Numer rezerwacji
      const seqResult = await tx.execute(sql`select nextval('booking_code_seq')::int as val`);
      const seq = Number((seqResult.rows?.[0] as { val: number } | undefined)?.val ?? Date.now() % 100000);
      const code = `DW-${seq}`;

      const inserted = await tx
        .insert(bookings)
        .values({
          code,
          propertyId: property.id,
          guestName: input.guestName.trim(),
          guestEmail: input.guestEmail.trim().toLowerCase(),
          guestPhone: input.guestPhone.trim(),
          guestNote: input.guestNote?.trim() || null,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nights: nightsBetween(input.checkIn, input.checkOut),
          guests: input.guests,
          totalAmount: quote.total,
          depositAmount: quote.total,
          paidAmount: 0,
          commissionRate: property.commissionRate,
          status: "pending",
          paymentStatus: "unpaid",
          paymentMethodKey: input.paymentMethodKey,
          holdExpiresAt,
          balanceDueAt: null,
          source: input.source ?? "web",
        })
        .returning();

      const booking = inserted[0];
      if (!booking) throw new BookingError("VALIDATION", "Nie udało się utworzyć rezerwacji.");
      return booking;
    });

    return { ok: true, booking };
  } catch (error) {
    if (error instanceof BookingError) {
      return { ok: false, error: error.message, code: error.code };
    }
    const message = error instanceof Error ? error.message : String(error);
    // Naruszenie ograniczenia EXCLUDE (23P01) = wyścig dwóch rezerwacji
    if (message.includes("bookings_no_overlap") || message.includes("23P01") || message.includes("exclusion")) {
      return { ok: false, error: "Ten termin został właśnie zarezerwowany. Wybierz inny.", code: "CONFLICT" };
    }
    console.error("[bookings] createBooking failed", error);
    return { ok: false, error: "Nie udało się złożyć rezerwacji. Spróbuj ponownie.", code: "VALIDATION" };
  }
}

class BookingError extends Error {
  code: "VALIDATION" | "CONFLICT" | "NOT_FOUND";
  constructor(code: "VALIDATION" | "CONFLICT" | "NOT_FOUND", message: string) {
    super(message);
    this.code = code;
  }
}

/* -------------------------------------------------------------------------- */
/*  ODCZYT / ANULOWANIE                                                       */
/* -------------------------------------------------------------------------- */

export async function getBookingByCode(code: string) {
  const rows = await db
    .select({
      booking: bookings,
      propertyName: properties.name,
      propertySlug: properties.slug,
      locationName: properties.locationName,
      checkInTime: properties.checkInTime,
      checkOutTime: properties.checkOutTime,
    })
    .from(bookings)
    .innerJoin(properties, eq(properties.id, bookings.propertyId))
    .where(eq(bookings.code, code))
    .limit(1);
  return rows[0] ?? null;
}

/** Zwrot zgodnie z polityką obiektu (procent wpłaconej kwoty). */
export function refundPercentFor(booking: { checkIn: string }, settings: PlatformSettings): number {
  const days = diffDays(todayISO(), booking.checkIn);
  if (days >= 14) return 100;
  if (days >= 7) return 50;
  void settings;
  return 0;
}

export async function cancelBooking(code: string, reason: string, byAdmin = false) {
  const booking = await db.select().from(bookings).where(eq(bookings.code, code)).limit(1);
  const row = booking[0];
  if (!row) return { ok: false as const, error: "Nie znaleziono rezerwacji." };
  if (row.status === "cancelled") return { ok: false as const, error: "Rezerwacja jest już anulowana." };

  const settings = await getSettings();
  const percent = byAdmin ? 100 : refundPercentFor(row, settings);
  const refundAmount = Math.round((row.paidAmount * percent) / 100);

  const updated = await db
    .update(bookings)
    .set({
      status: "cancelled",
      cancelledAt: new Date(),
      cancelReason: reason,
      paymentStatus:
        row.paidAmount === 0 ? row.paymentStatus : refundAmount >= row.paidAmount ? "refunded" : "partially_refunded",
      updatedAt: new Date(),
    })
    .where(eq(bookings.id, row.id))
    .returning();

  return { ok: true as const, booking: updated[0], refundAmount, refundPercent: percent };
}

export async function expireUnpaidBooking(bookingId: string) {
  await db
    .update(bookings)
    .set({ status: "expired", updatedAt: new Date() })
    .where(and(eq(bookings.id, bookingId), eq(bookings.status, "pending")));
}
