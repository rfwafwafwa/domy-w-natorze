import { addDays, isValidISODate, todayISO } from "@/lib/dates";
import { getBlockedDays, getPriceOverrides } from "@/lib/properties";

export const dynamic = "force-dynamic";

/** Kalendarz dostępności domku (zajęte terminy + nadpisania cen). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const propertyId = url.searchParams.get("propertyId");
  if (!propertyId) return Response.json({ ok: false, error: "Brak propertyId." }, { status: 400 });

  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const start = from && isValidISODate(from) ? from : todayISO();
  const end = to && isValidISODate(to) ? to : addDays(start, 180);

  const [blocked, overrides] = await Promise.all([
    getBlockedDays(propertyId, start, end),
    getPriceOverrides(propertyId, start, end),
  ]);

  return Response.json({
    ok: true,
    from: start,
    to: end,
    blocked: blocked.filter((d) => d.status === "blocked" || d.status === "booked").map((d) => d.date),
    overrides,
  });
}
