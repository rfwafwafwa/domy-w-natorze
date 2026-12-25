"use client";

import { useState } from "react";

type Method = { key: string; label: string; icon: string | null; isOnline: boolean };

export function BookingActions({
  code,
  methods,
  outstanding,
  canCancel,
  status,
  paymentsReady,
  propertyName,
}: {
  code: string;
  methods: Method[];
  outstanding: number;
  canCancel: boolean;
  status: string;
  paymentsReady: boolean;
  propertyName: string;
}) {
  const [methodKey, setMethodKey] = useState(methods[0]?.key ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  async function pay() {
    if (!methodKey) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, methodKey }),
      });
      const json = (await res.json()) as { ok: boolean; redirectUrl?: string; error?: string };
      if (!json.ok || !json.redirectUrl) throw new Error(json.error ?? "Nie udało się rozpocząć płatności.");
      window.location.href = json.redirectUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd płatności.");
      setBusy(false);
    }
  }

  async function cancel() {
    if (!confirm("Czy na pewno chcesz anulować rezerwację? Zwrot zależy od polityki obiektu.")) return;
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) throw new Error(json.error ?? "Nie udało się anulować rezerwacji.");
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd anulowania.");
      setCancelling(false);
    }
  }

  if (outstanding <= 0 || status === "cancelled" || status === "expired") {
    return canCancel ? (
      <div className="mt-6">
        {error ? <p className="mb-3 rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <button type="button" onClick={cancel} disabled={cancelling} className="btn-outline">
          {cancelling ? "Anuluję…" : "Anuluj rezerwację"}
        </button>
      </div>
    ) : null;
  }

  if (!paymentsReady) {
    return (
      <div className="mt-8">
        <p className="eyebrow">Płatność online</p>
        <p className="mt-3 rounded-2xl bg-wood-500/10 p-5 text-sm leading-relaxed text-forest-900">
          Płatność online jest chwilowo niedostępna. Skontaktuj się z nami: <strong>kontakt@domywnaturze.pl</strong>{" "}
          lub <strong>+48 600 000 000</strong> — potwierdzimy rezerwację domku {propertyName} i prześlemy link do
          płatności.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <p className="eyebrow">Zapłać online za pobyt w domku {propertyName}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {methods.map((method) => (
          <label
            key={method.key}
            className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-sm transition-colors ${
              methodKey === method.key ? "border-forest-700 bg-forest-800/5" : "border-sand-200 hover:border-forest-600/60"
            }`}
          >
            <input
              type="radio"
              name="payMethod"
              checked={methodKey === method.key}
              onChange={() => setMethodKey(method.key)}
              className="accent-[#17352a]"
            />
            <span className="font-medium text-forest-900">
              {method.icon} {method.label}
            </span>
          </label>
        ))}
      </div>

      {error ? <p className="mt-4 rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={pay} disabled={busy} className="btn-primary">
          {busy ? "Przetwarzam…" : "Zapłać teraz"}
        </button>
      </div>

      {canCancel ? (
        <button
          type="button"
          onClick={cancel}
          disabled={cancelling}
          className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-muted underline-offset-4 hover:text-forest-800 hover:underline"
        >
          {cancelling ? "Anuluję…" : "Anuluj rezerwację"}
        </button>
      ) : null}
    </div>
  );
}
