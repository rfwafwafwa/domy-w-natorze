import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

export type PlatformSettings = {
  brand: {
    name: string;
    tagline: string;
    email: string;
    phone: string;
    companyName: string;
    companyAddress: string;
    analyticsId: string;
  };
  payments: {
    provider: "przelewy24";
    currency: string;
    /** minimalna kwota rezerwacji (grosze) */
    minBookingAmount: number;
    /** czas blokady terminu na czas płatności (minuty) */
    holdMinutes: number;
    remindersEnabled: boolean;
    refundPolicy: string;
    /** domyślna prowizja platformy (%) */
    defaultCommissionRate: number;
  };
  booking: {
    /** maksymalna liczba miesięcy w przód w kalendarzu */
    maxAdvanceDays: number;
    /** minimalna liczba nocy domyślna (jeśli obiekt nie ma własnej) */
    defaultMinNights: number;
  };
};

export const DEFAULT_SETTINGS: PlatformSettings = {
  brand: {
    name: "Domy w Naturze",
    tagline: "Znajdź swoje miejsce blisko natury",
    email: "kontakt@domywnaturze.pl",
    phone: "+48 600 000 000",
    companyName: "Domy w Naturze sp. z o.o.",
    companyAddress: "ul. Leśna 12, 00-001 Warszawa",
    analyticsId: "",
  },
  payments: {
    provider: "przelewy24",
    currency: "PLN",
    minBookingAmount: 30000,
    holdMinutes: 30,
    remindersEnabled: true,
    refundPolicy:
      "Pełną kwotę pobytu opłacasz online przy rezerwacji. Anulowanie bezpłatne do 14 dni przed przyjazdem (zwrot 100% wpłaconej kwoty). Od 14 do 7 dni przed przyjazdem zwracamy 50% wpłaty. Później wpłata nie podlega zwrotowi.",
    defaultCommissionRate: 12,
  },
  booking: {
    maxAdvanceDays: 400,
    defaultMinNights: 2,
  },
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function deepMerge<T>(base: T, patch: DeepPartial<T> | undefined): T {
  if (!patch) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (value === undefined) continue;
    const current = out[key];
    if (isPlainObject(value) && isPlainObject(current)) {
      out[key] = deepMerge(current, value as never);
    } else {
      out[key] = value;
    }
  }
  return out as T;
}

export async function getSettings(): Promise<PlatformSettings> {
  try {
    const rows = await db.select().from(settings).where(eq(settings.key, "platform")).limit(1);
    const stored = rows[0]?.value as DeepPartial<PlatformSettings> | undefined;
    return deepMerge(DEFAULT_SETTINGS, stored);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function updateSettings(patch: DeepPartial<PlatformSettings>): Promise<PlatformSettings> {
  const current = await getSettings();
  const merged = deepMerge(current, patch);
  await db
    .insert(settings)
    .values({ key: "platform", value: merged })
    .onConflictDoUpdate({ target: settings.key, set: { value: merged, updatedAt: new Date() } });
  return merged;
}
