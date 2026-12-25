import { eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications, telegramAdmins } from "@/db/schema";
import { adminChatIds, isTelegramConfigured, sendMessage, type InlineKeyboard } from "@/lib/telegram/api";

/** Zbiera wszystkie zatwierdzone identyfikatory czatów administratorów. */
export async function allAdminChatIds(): Promise<string[]> {
  const ids = new Set(adminChatIds());
  try {
    const rows = await db
      .select({ telegramUserId: telegramAdmins.telegramUserId })
      .from(telegramAdmins)
      .where(eq(telegramAdmins.isActive, true));
    for (const row of rows) ids.add(row.telegramUserId);
  } catch {
    /* baza może być jeszcze niegotowa */
  }
  return [...ids];
}

export async function isTelegramAdmin(telegramUserId: string, ownerId?: string | null): Promise<boolean> {
  if (adminChatIds().includes(String(telegramUserId))) return true;
  try {
    const rows = await db.select().from(telegramAdmins).where(eq(telegramAdmins.telegramUserId, String(telegramUserId))).limit(1);
    const row = rows[0];
    if (!row || !row.isActive) return false;
    if (ownerId && row.role === "owner" && row.ownerId !== ownerId) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Zapisuje powiadomienie w bazie i wysyła je na Telegram administratora.
 * Nigdy nie przekazujemy tu danych wrażliwych (kody BLIK, dane kart).
 * Opcjonalnie dołącza przyciski akcji (np. potwierdzenie otrzymania wpłaty).
 */
export async function notifyAdmins(params: {
  type: string;
  title: string;
  body: string;
  payload?: Record<string, unknown>;
  keyboard?: InlineKeyboard;
}): Promise<void> {
  const text = `<b>${params.title}</b>\n\n${params.body}`;
  let status = "pending";
  let error: string | null = null;

  try {
    const inserted = await db
      .insert(notifications)
      .values({
        type: params.type,
        title: params.title,
        body: params.body,
        payload: params.payload ?? {},
        channel: "telegram",
      })
      .returning({ id: notifications.id });

    const chats = await allAdminChatIds();
    if (!isTelegramConfigured() || chats.length === 0) {
      error = isTelegramConfigured() ? "brak zatwierdzonych chatów administratora" : "brak TELEGRAM_BOT_TOKEN";
      await db.update(notifications).set({ status: "failed", error }).where(eq(notifications.id, inserted[0]!.id));
      return;
    }

    let allOk = true;
    for (const chatId of chats) {
      const result = await sendMessage(chatId, text, params.keyboard);
      if (!result.ok) allOk = false;
    }
    status = allOk ? "sent" : "failed";
    await db
      .update(notifications)
      .set({ status, error: allOk ? null : "część wiadomości nie została dostarczona", sentAt: new Date() })
      .where(eq(notifications.id, inserted[0]!.id));
  } catch (err) {
    console.error("[notify] failed", err);
  }
}
