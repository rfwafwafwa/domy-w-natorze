import { processPrzelewy24Notification } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Webhook Przelewy24 (urlStatus). Płatność potwierdzamy wyłącznie po
 * weryfikacji podpisu ORAZ dodatkowym zapytaniu verify do API operatora.
 * Endpoint jest idempotentny – powtórne dostarczenie nie księguje płatności dwa razy.
 */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  let payload: Record<string, string> = {};

  try {
    if (contentType.includes("application/json")) {
      payload = (await request.json()) as Record<string, string>;
    } else {
      const form = await request.formData();
      payload = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
    }
  } catch {
    return Response.json({ status: false, error: "invalid payload" }, { status: 400 });
  }

  try {
    const ok = await processPrzelewy24Notification(payload);
    if (!ok) return Response.json({ status: false, error: "verification failed" }, { status: 400 });
    return Response.json({ status: true });
  } catch (error) {
    console.error("[p24 webhook] error", error);
    return Response.json({ status: false }, { status: 500 });
  }
}

export async function GET() {
  return Response.json({ ok: true, endpoint: "przelewy24-webhook" });
}
