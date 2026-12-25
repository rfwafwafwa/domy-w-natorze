import { db } from "@/db";
import { telegramAdmins } from "@/db/schema";
import { baseUrl } from "@/lib/payments";
import { ensureSeeded } from "@/lib/seed";
import { isTelegramConfigured, tgApi } from "@/lib/telegram/api";
import { allAdminChatIds } from "@/lib/notify";
import { applyRowLevelSecurity } from "@/lib/security";
import { adminChatIds } from "@/lib/telegram/api";

export const dynamic = "force-dynamic";

/**
 * Rejestracja webhooka Telegrama + bootstrap danych.
 * Wywołaj raz po wdrożeniu: GET /api/telegram/setup?token=<ADMIN_TOKEN>
 */
async function handle(request: Request) {
  const adminToken = process.env.ADMIN_TOKEN;
  if (adminToken && new URL(request.url).searchParams.get("token") !== adminToken) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  await ensureSeeded();
  const rls = await applyRowLevelSecurity();

  // zatwierdzeni administratorzy z ENV trafiają do tabeli telegram_admins
  for (const id of await allAdminChatIds()) {
    await db.insert(telegramAdmins).values({ telegramUserId: id, name: "Administrator (ENV)", role: "admin" }).onConflictDoNothing();
  }

  if (!isTelegramConfigured()) {
    return Response.json({
      ok: true,
      telegram: "not_configured",
      hint: "Ustaw TELEGRAM_BOT_TOKEN oraz TELEGRAM_ADMIN_IDS w zmiennych środowiskowych.",
    });
  }

  const webhookUrl = `${baseUrl()}/api/telegram/webhook`;
  const result = await tgApi("setWebhook", {
    url: webhookUrl,
    ...(process.env.TELEGRAM_WEBHOOK_SECRET ? { secret_token: process.env.TELEGRAM_WEBHOOK_SECRET } : {}),
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });

  return Response.json({
    ok: result.ok,
    rls,
    webhookUrl,
    telegram: result.ok ? "webhook_set" : result.description,
    admins: (await allAdminChatIds()).length,
  });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
