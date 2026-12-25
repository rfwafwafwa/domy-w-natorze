import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, properties, reviews } from "@/db/schema";
import { formatDatePL } from "@/lib/dates";
import { notifyAdmins } from "@/lib/notify";

export const dynamic = "force-dynamic";

/** Dodanie opinii – trafia do moderacji (powiadomienie Telegram). */
export async function POST(request: Request) {
  let body: { propertyId?: string; bookingCode?: string; authorName?: string; rating?: number; content?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Nieprawidłowe dane." }, { status: 400 });
  }

  const rating = Number(body.rating ?? 0);
  if (!body.propertyId || !body.authorName || !body.content || rating < 1 || rating > 5) {
    return Response.json({ ok: false, error: "Uzupełnij wszystkie pola opinii." }, { status: 400 });
  }

  let bookingId: string | null = null;
  if (body.bookingCode) {
    const bookingRows = await db
      .select({ id: bookings.id, propertyId: bookings.propertyId })
      .from(bookings)
      .where(eq(bookings.code, body.bookingCode.trim().toUpperCase()))
      .limit(1);
    const booking = bookingRows[0];
    if (booking && booking.propertyId === body.propertyId) bookingId = booking.id;
  }

  const inserted = await db
    .insert(reviews)
    .values({
      propertyId: body.propertyId,
      bookingId,
      authorName: body.authorName.trim().slice(0, 120),
      rating,
      content: body.content.trim().slice(0, 2000),
      status: "pending",
    })
    .returning();

  const propertyRows = await db
    .select({ name: properties.name })
    .from(properties)
    .where(eq(properties.id, body.propertyId))
    .limit(1);

  await notifyAdmins({
    type: "review_created",
    title: "⭐ NOWA OPINIA",
    body: [
      `Domek: <b>${propertyRows[0]?.name ?? "–"}</b>`,
      `Autor: ${body.authorName}`,
      `Ocena: ${"⭐".repeat(rating)} (${rating}/5)`,
      `Treść: ${body.content.slice(0, 400)}`,
      bookingId ? `Rezerwacja powiązana: tak` : `Rezerwacja powiązana: nie`,
      `Data: ${formatDatePL(new Date().toISOString().slice(0, 10))}`,
      "",
      "Zaakceptuj lub odrzuć w menu ⭐ Opinie",
    ].join("\n"),
    payload: { reviewId: inserted[0]?.id, propertyId: body.propertyId },
  });

  return Response.json({ ok: true, status: "pending" });
}
