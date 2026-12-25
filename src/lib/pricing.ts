import { isoWeekday, isValidISODate, nightsBetween, nightsList, parseISO } from "@/lib/dates";
import type { PlatformSettings } from "@/lib/settings";

export type PricingProperty = {
  pricePerNight: number;
  weekendPrice: number | null;
  minNights: number;
  cleaningFee: number;
  petFee: number;
  petsAllowed: boolean;
  maxGuests: number;
};

export type PricingRule = {
  name: string;
  type: string;
  dateFrom: string | null;
  dateTo: string | null;
  weekdayFrom: number | null;
  weekdayTo: number | null;
  pricePerNight: number | null;
  multiplier: number | null;
  discountPercent: number | null;
  minNights: number | null;
  priority: number;
  isActive: boolean;
};

export type NightBreakdown = {
  date: string;
  price: number;
  label: string;
};

export type Quote = {
  nights: number;
  guests: number;
  breakdown: NightBreakdown[];
  accommodation: number;
  cleaningFee: number;
  petFee: number;
  discount: number;
  total: number;
  /** kwota do zapłaty przy rezerwacji = pełna wartość pobytu */
  dueNow: number;
  holdExpiresAt: string;
  minNights: number;
  meetsMinNights: boolean;
  errors: string[];
};

function inRange(date: string, from: string | null, to: string | null): boolean {
  if (from && parseISO(date) < parseISO(from)) return false;
  if (to && parseISO(date) > parseISO(to)) return false;
  return true;
}

/** Cena jednej nocy z uwzględnieniem reguł sezonowych / weekendowych / świątecznych. */
export function nightPrice(
  date: string,
  property: PricingProperty,
  rules: PricingRule[],
  override?: number | null,
): NightBreakdown {
  if (override && override > 0) {
    return { date, price: override, label: "Cena indywidualna" };
  }
  const weekday = isoWeekday(date);
  let best: { price: number; label: string; priority: number } | null = null;

  for (const rule of rules) {
    if (!rule.isActive) continue;
    if (!inRange(date, rule.dateFrom, rule.dateTo)) continue;
    if (rule.type === "discount" || rule.type === "min_nights") continue;

    if (rule.type === "weekend") {
      const from = rule.weekdayFrom ?? 5;
      const to = rule.weekdayTo ?? 6;
      if (weekday < from || weekday > to) continue;
    }
    if (rule.weekdayFrom && rule.weekdayTo && rule.type !== "weekend") {
      if (weekday < rule.weekdayFrom || weekday > rule.weekdayTo) continue;
    }

    let price: number | null = null;
    if (rule.pricePerNight) price = rule.pricePerNight;
    else if (rule.multiplier) price = Math.round(property.pricePerNight * rule.multiplier);
    if (price === null) continue;

    if (!best || rule.priority > best.priority) {
      best = { price, label: rule.name, priority: rule.priority };
    }
  }

  if (best) return { date, price: best.price, label: best.label };

  if (property.weekendPrice && (weekday === 5 || weekday === 6)) {
    return { date, price: property.weekendPrice, label: "Cena weekendowa" };
  }

  return { date, price: property.pricePerNight, label: "Cena podstawowa" };
}

export function quoteBooking(params: {
  property: PricingProperty;
  rules: PricingRule[];
  priceOverrides?: Record<string, number | null>;
  checkIn: string;
  checkOut: string;
  guests: number;
  settings: PlatformSettings;
  now?: Date;
}): Quote {
  const { property, rules, priceOverrides = {}, checkIn, checkOut, guests, settings } = params;
  const now = params.now ?? new Date();
  const errors: string[] = [];

  if (!isValidISODate(checkIn) || !isValidISODate(checkOut)) {
    errors.push("Wybierz poprawną datę przyjazdu i wyjazdu.");
    return emptyQuote(errors, settings);
  }

  const nights = nightsBetween(checkIn, checkOut);
  if (nights <= 0) {
    errors.push("Data wyjazdu musi być późniejsza niż data przyjazdu.");
  }

  let minNights = Math.max(1, property.minNights || settings.booking.defaultMinNights);
  for (const rule of rules) {
    if (!rule.isActive || rule.type !== "min_nights") continue;
    if (!inRange(checkIn, rule.dateFrom, rule.dateTo)) continue;
    if (rule.minNights && rule.minNights > minNights) minNights = rule.minNights;
  }

  const meetsMinNights = nights >= minNights;
  if (nights > 0 && !meetsMinNights) {
    errors.push(`Minimalny pobyt w tym terminie to ${minNights} ${minNights === 1 ? "noc" : "nocy"}.`);
  }

  if (guests > property.maxGuests) {
    errors.push(`Ten domek mieści maksymalnie ${property.maxGuests} osób.`);
  }
  if (guests < 1) errors.push("Podaj liczbę gości.");

  const nights_ = nightsList(checkIn, checkOut);
  const breakdown = nights_.map((date) =>
    nightPrice(date, property, rules, priceOverrides[date] ?? null),
  );

  const accommodation = breakdown.reduce((sum, n) => sum + n.price, 0);

  // Rabaty procentowe z reguł typu 'discount' (wybieramy najwyższy pasujący)
  let discountPercent = 0;
  for (const rule of rules) {
    if (!rule.isActive || rule.type !== "discount" || !rule.discountPercent) continue;
    if (!inRange(checkIn, rule.dateFrom, rule.dateTo) && (rule.dateFrom || rule.dateTo)) continue;
    if (rule.discountPercent > discountPercent) discountPercent = rule.discountPercent;
  }
  const discount = Math.round((accommodation * discountPercent) / 100);

  const cleaningFee = property.cleaningFee || 0;
  const petFee = 0; // dopłata za zwierzę doliczana tylko gdy gość zgłosi – patrz poniżej
  const total = Math.max(0, accommodation - discount + cleaningFee + petFee);

  if (total < settings.payments.minBookingAmount) {
    errors.push(
      `Minimalna wartość rezerwacji to ${(settings.payments.minBookingAmount / 100).toFixed(0)} zł.`,
    );
  }

  const today = new Date(now.getTime());
  const todayStr = today.toISOString().slice(0, 10);

  const holdExpiresAt = new Date(now.getTime() + settings.payments.holdMinutes * 60_000).toISOString();

  if (isValidISODate(checkIn) && parseISO(checkIn) < parseISO(todayStr)) {
    errors.push("Data przyjazdu nie może być w przeszłości.");
  }

  return {
    nights,
    guests,
    breakdown,
    accommodation,
    cleaningFee,
    petFee,
    discount,
    total,
    dueNow: total,
    holdExpiresAt,
    minNights,
    meetsMinNights,
    errors,
  };
}

function emptyQuote(errors: string[], settings: PlatformSettings): Quote {
  return {
    nights: 0,
    guests: 0,
    breakdown: [],
    accommodation: 0,
    cleaningFee: 0,
    petFee: 0,
    discount: 0,
    total: 0,
    dueNow: 0,
    holdExpiresAt: new Date(Date.now() + settings.payments.holdMinutes * 60_000).toISOString(),
    minNights: 1,
    meetsMinNights: false,
    errors,
  };
}
