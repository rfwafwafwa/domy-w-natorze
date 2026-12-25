import crypto from "node:crypto";

/**
 * Przelewy24 – integracja REST.
 * Dokumentacja: https://developers.przelewy24.pl/
 * Wymagane zmienne środowiskowe: P24_MERCHANT_ID (posId), P24_API_KEY, P24_CRC, P24_SANDBOX
 */

export const p24Config = () => ({
  posId: Number(process.env.P24_MERCHANT_ID ?? 0),
  apiKey: process.env.P24_API_KEY ?? "",
  crc: process.env.P24_CRC ?? "",
  sandbox: process.env.P24_SANDBOX !== "false",
  host: process.env.P24_SANDBOX !== "false" ? "https://sandbox.przelewy24.pl" : "https://secure.przelewy24.pl",
});

export function p24Configured(): boolean {
  const cfg = p24Config();
  return cfg.posId > 0 && cfg.apiKey.length > 0 && cfg.crc.length > 0;
}

function sha384(value: string): string {
  return crypto.createHash("sha384").update(value).digest("hex");
}

function authHeader(): string {
  const cfg = p24Config();
  return `Basic ${Buffer.from(`${cfg.posId}:${cfg.apiKey}`).toString("base64")}`;
}

export type P24RegisterInput = {
  sessionId: string;
  amount: number; // grosze
  description: string;
  email: string;
  urlReturn: string;
  urlStatus: string;
  /** ID metody Przelewy24 (np. 25 = BLIK, 490 = karty) */
  methodId?: number | null;
  timeLimit?: number;
  country?: string;
  language?: string;
};

export async function p24Register(input: P24RegisterInput): Promise<{ token: string; redirectUrl: string }> {
  const cfg = p24Config();
  const sign = sha384(
    JSON.stringify({
      sessionId: input.sessionId,
      merchantId: cfg.posId,
      amount: input.amount,
      currency: "PLN",
      crc: cfg.crc,
    }),
  );

  const body: Record<string, unknown> = {
    merchantId: cfg.posId,
    posId: cfg.posId,
    sessionId: input.sessionId,
    amount: input.amount,
    currency: "PLN",
    description: input.description.slice(0, 250),
    email: input.email,
    country: input.country ?? "PL",
    language: input.language ?? "pl",
    urlReturn: input.urlReturn,
    urlStatus: input.urlStatus,
    timeLimit: input.timeLimit ?? 30,
    encoding: "UTF-8",
    sign,
  };
  if (input.methodId) body.channel = input.methodId;

  const res = await fetch(`${cfg.host}/api/v1/transaction/register`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader() },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { data?: { token?: string }; error?: unknown };
  if (!res.ok || !data?.data?.token) {
    throw new Error(`Przelewy24 register failed: ${JSON.stringify(data)}`);
  }
  return { token: data.data.token, redirectUrl: `${cfg.host}/trnRequest/${data.data.token}` };
}

export async function p24Verify(params: {
  sessionId: string;
  amount: number;
  orderId: number;
  currency?: string;
}): Promise<boolean> {
  const cfg = p24Config();
  const sign = sha384(
    JSON.stringify({
      sessionId: params.sessionId,
      orderId: params.orderId,
      amount: params.amount,
      currency: params.currency ?? "PLN",
      crc: cfg.crc,
    }),
  );
  const res = await fetch(`${cfg.host}/api/v1/transaction/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader() },
    body: JSON.stringify({
      merchantId: cfg.posId,
      posId: cfg.posId,
      sessionId: params.sessionId,
      amount: params.amount,
      currency: params.currency ?? "PLN",
      orderId: params.orderId,
      sign,
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { data?: { status?: string } };
  return data?.data?.status === "success";
}

/** Weryfikacja podpisu przychodzącego webhooka (notification). */
export function p24VerifyNotificationSign(payload: Record<string, string>): boolean {
  const cfg = p24Config();
  if (!cfg.crc) return false;
  const expected = sha384(
    JSON.stringify({
      merchantId: Number(payload.merchantId),
      posId: Number(payload.posId),
      sessionId: payload.sessionId,
      amount: Number(payload.amount),
      originAmount: Number(payload.originAmount),
      currency: payload.currency,
      orderId: Number(payload.orderId),
      methodId: Number(payload.methodId),
      statement: payload.statement,
      crc: cfg.crc,
    }),
  );
  const received = payload.sign ?? "";
  if (received.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

export async function p24Refund(params: {
  orderId: number;
  sessionId: string;
  amount: number;
}): Promise<boolean> {
  const cfg = p24Config();
  const requestId = crypto.randomUUID();
  const refunds = [{ orderId: params.orderId, sessionId: params.sessionId, amount: params.amount }];
  const sign = sha384(JSON.stringify({ requestId, refunds, crc: cfg.crc }));
  const res = await fetch(`${cfg.host}/api/v1/transaction/refund`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader() },
    body: JSON.stringify({ requestId, refunds, sign }),
  });
  return res.ok;
}
