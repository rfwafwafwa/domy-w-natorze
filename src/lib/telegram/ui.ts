import { db } from "@/db";
import { telegramSessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { editMessageText, sendMessage, type InlineKeyboard } from "@/lib/telegram/api";

export type Button = { text: string; callback_data?: string; url?: string };
export type Keyboard = { inline_keyboard: Button[][] };

export function kb(rows: Button[][]): Keyboard {
  return { inline_keyboard: rows };
}

export function btn(text: string, data: string): Button {
  return { text, callback_data: data };
}

export async function reply(chatId: string, text: string, keyboard?: Keyboard) {
  return sendMessage(chatId, text, keyboard as InlineKeyboard | undefined);
}

export async function editReply(chatId: string, messageId: number, text: string, keyboard?: Keyboard) {
  const res = await editMessageText(chatId, messageId, text, keyboard as InlineKeyboard | undefined);
  if (!res.ok) return reply(chatId, text, keyboard);
  return res;
}

export type Session = {
  chatId: string;
  telegramUserId: string | null;
  state: string;
  data: Record<string, unknown>;
};

export async function getSession(chatId: string, telegramUserId?: string): Promise<Session> {
  const rows = await db.select().from(telegramSessions).where(eq(telegramSessions.chatId, chatId)).limit(1);
  const row = rows[0];
  if (!row) {
    await db
      .insert(telegramSessions)
      .values({ chatId, telegramUserId: telegramUserId ?? null, state: "idle", data: {} })
      .onConflictDoNothing();
    return { chatId, telegramUserId: telegramUserId ?? null, state: "idle", data: {} };
  }
  return {
    chatId: row.chatId,
    telegramUserId: row.telegramUserId,
    state: row.state,
    data: (row.data as Record<string, unknown>) ?? {},
  };
}

export async function setSession(
  chatId: string,
  state: string,
  data: Record<string, unknown> = {},
  telegramUserId?: string,
): Promise<void> {
  await db
    .insert(telegramSessions)
    .values({ chatId, telegramUserId: telegramUserId ?? null, state, data })
    .onConflictDoUpdate({
      target: telegramSessions.chatId,
      set: { state, data, updatedAt: new Date() },
    });
}

export async function patchSessionData(chatId: string, patch: Record<string, unknown>) {
  const session = await getSession(chatId);
  const data = { ...session.data, ...patch };
  await setSession(chatId, session.state, data);
  return data;
}

export async function resetSession(chatId: string) {
  await setSession(chatId, "idle", {});
}

export function parseMoneyToGrosze(input: string): number | null {
  const cleaned = input.replace(/\s/g, "").replace(",", ".").replace(/zł|pln/gi, "");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

export function parseIntSafe(input: string): number | null {
  const match = input.replace(",", ".").match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? Math.round(value) : null;
}
