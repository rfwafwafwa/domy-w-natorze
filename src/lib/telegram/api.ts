/* Klient Telegram Bot API – wyłącznie po stronie serwera. */

export function botToken(): string {
  return process.env.TELEGRAM_BOT_TOKEN ?? "";
}

export function isTelegramConfigured(): boolean {
  return botToken().length > 20;
}

export function adminChatIds(): string[] {
  const raw = process.env.TELEGRAM_ADMIN_IDS ?? process.env.TELEGRAM_CHAT_ID ?? "";
  return raw
    .split(/[,\s]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export type TgResult<T = unknown> = { ok: boolean; result?: T; description?: string };

export async function tgApi<T = unknown>(
  method: string,
  payload: Record<string, unknown>,
): Promise<TgResult<T>> {
  if (!isTelegramConfigured()) {
    return { ok: false, description: "TELEGRAM_BOT_TOKEN nie jest ustawiony" };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const data = (await res.json()) as TgResult<T>;
    if (!data.ok) console.error(`[telegram] ${method} failed`, data.description);
    return data;
  } catch (error) {
    console.error(`[telegram] ${method} error`, error);
    return { ok: false, description: String(error) };
  }
}

export type InlineKeyboard = { inline_keyboard: { text: string; callback_data?: string; url?: string }[][] };

export async function sendMessage(
  chatId: string | number,
  text: string,
  keyboard?: InlineKeyboard,
): Promise<TgResult> {
  return tgApi("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

export async function editMessageText(
  chatId: string | number,
  messageId: number,
  text: string,
  keyboard?: InlineKeyboard,
): Promise<TgResult> {
  return tgApi("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string): Promise<TgResult> {
  return tgApi("answerCallbackQuery", { callback_query_id: callbackQueryId, ...(text ? { text } : {}) });
}

export async function sendPhoto(
  chatId: string | number,
  photo: string,
  caption?: string,
  keyboard?: InlineKeyboard,
): Promise<TgResult> {
  return tgApi("sendPhoto", {
    chat_id: chatId,
    photo,
    ...(caption ? { caption, parse_mode: "HTML" } : {}),
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

/** Pobiera plik z Telegrama (zdjęcia wgrane przez admina) jako base64. */
export async function downloadTelegramFile(fileId: string): Promise<{ base64: string; contentType: string } | null> {
  const info = await tgApi<{ file_path?: string }>("getFile", { file_id: fileId });
  const filePath = info.result?.file_path;
  if (!filePath) return null;
  const res = await fetch(`https://api.telegram.org/file/bot${botToken()}/${filePath}`);
  if (!res.ok) return null;
  const buffer = Buffer.from(await res.arrayBuffer());
  const contentType = filePath.endsWith(".png") ? "image/png" : "image/jpeg";
  return { base64: buffer.toString("base64"), contentType };
}

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
