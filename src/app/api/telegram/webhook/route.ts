import { after } from "next/server";
import { handleTelegramUpdate } from "@/lib/telegram/handler";

export const dynamic = "force-dynamic";

/**
 * Webhook Telegrama. Odpowiadamy natychmiast, a przetwarzanie aktualizacji
 * odbywa się w tle (after), żeby Telegram nie ponawiał dostarczenia.
 */
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) return new Response("forbidden", { status: 403 });
  }

  let update: unknown;
  try {
    update = await request.json();
  } catch {
    return Response.json({ ok: true });
  }

  after(async () => {
    try {
      await handleTelegramUpdate(update as never);
    } catch (error) {
      console.error("[telegram] background error", error);
    }
  });

  return Response.json({ ok: true });
}

export async function GET() {
  return Response.json({ ok: true, endpoint: "telegram-webhook" });
}
