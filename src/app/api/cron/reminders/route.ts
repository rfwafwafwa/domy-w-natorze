import { sql } from "drizzle-orm";
import { db } from "@/db";
import { expireStaleHolds } from "@/lib/bookings";
import { addDays, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

/**
 * Automatyzacja cykliczna (cron / zewnętrzny scheduler):
 *  - zwalnianie wygasłych blokad nieopłaconych rezerwacji (termin wraca do kalendarza).
 * Zabezpieczone nagłówkiem `x-cron-secret` (jeśli CRON_SECRET jest ustawiony).
 */
async function run() {
  const expired = await expireStaleHolds();

  // Rezerwacje, którym wygasła blokada, są już oznaczone jako 'expired' –
  // poniższe zapytanie służy tylko do raportowania.
  const pendingRows = await db.execute<{ c: number }>(
    sql`select count(*)::int as c from bookings where status = 'pending' and hold_expires_at > now()`,
  );

  return {
    expiredHolds: expired,
    activeHolds: Number(pendingRows.rows[0]?.c ?? 0),
    checkedUntil: addDays(todayISO(), 1),
    ranAt: new Date().toISOString(),
  };
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("x-cron-secret") !== secret && new URL(request.url).searchParams.get("secret") !== secret) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  return Response.json({ ok: true, ...(await run()) });
}

export async function POST(request: Request) {
  return GET(request);
}
