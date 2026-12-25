"use client";

import { useEffect, useState } from "react";
import { formatPLN } from "@/lib/format";
import { formatDatePL } from "@/lib/dates";

type Method = { key: string; label: string; description: string | null; icon: string | null; isOnline: boolean };

type Quote = {
  nights: number;
  accommodation: number;
  cleaningFee: number;
  discount: number;
  total: number;
  dueNow: number;
  minNights: number;
  errors: string[];
  breakdown: { date: string; price: number; label: string }[];
};

export function BookingForm({
  propertyId,
  propertyName,
  locationName,
  imageSrc,
  guestsLabel,
  maxGuests,
  methods,
  paymentsReady,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
}: {
  propertyId: string;
  propertyName: string;
  locationName: string;
  imageSrc: string | null;
  guestsLabel: string;
  maxGuests: number;
  methods: Method[];
  paymentsReady: boolean;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [checkIn, setCheckIn] = useState(initialCheckIn ?? "");
  const [checkOut, setCheckOut] = useState(initialCheckOut ?? "");
  const [guests, setGuests] = useState(initialGuests ?? 2);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestNote, setGuestNote] = useState("");
  const [methodKey, setMethodKey] = useState(methods[0]?.key ?? "");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!checkIn || !checkOut || checkIn >= checkOut) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch("/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ propertyId, checkIn, checkOut, guests }),
    })
      .then((res) => res.json())
      .then((json: { ok: boolean; quote?: Quote; error?: string }) => {
        if (cancelled) return;
        if (json.quote) setQuote(json.quote);
        if (!json.ok && json.quote?.errors?.length) setError(json.quote.errors[0] ?? null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId, checkIn, checkOut, guests]);

  const errors = quote?.errors ?? [];
  const canSubmit = Boolean(
    paymentsReady &&
      checkIn &&
      checkOut &&
      checkIn < checkOut &&
      !loading &&
      errors.length === 0 &&
      guestName &&
      guestEmail &&
      guestPhone &&
      methodKey,
  );

  const dueNow = quote?.dueNow ?? 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          propertyId,
          checkIn,
          checkOut,
          guests,
          guestName,
          guestEmail,
          guestPhone,
          guestNote,
          paymentMethodKey: methodKey,
        }),
      });
      const json = (await res.json()) as { ok: boolean; redirectUrl?: string; error?: string };
      if (!json.ok || !json.redirectUrl) {
        setError(json.error ?? "Nie udało się złożyć rezerwacji.");
        setSubmitting(false);
        return;
      }
      window.location.href = json.redirectUrl;
    } catch {
      setError("Błąd połączenia. Spróbuj ponownie.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-8">
        <section className="card flex flex-col gap-5 overflow-hidden p-5 sm:flex-row sm:items-center">
          <div className="h-40 w-full overflow-hidden rounded-2xl bg-sand-100 sm:h-24 sm:w-36">
            {imageSrc ? (
              <img src={imageSrc} alt={propertyName} className="h-full w-full object-cover" />
            ) : null}
          </div>
          <div>
            <p className="eyebrow">Rezerwujesz domek</p>
            <h2 className="mt-1 text-2xl leading-tight text-forest-900">{propertyName}</h2>
            <p className="mt-1 text-sm text-muted">
              {locationName} · {guestsLabel} · maks. {maxGuests} gości
            </p>
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-2xl text-forest-900">1. Termin i goście</h2>
          <p className="mt-1 text-sm text-muted">Domek: {propertyName}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Przyjazd</span>
              <input type="date" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="field mt-1.5" required />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Wyjazd</span>
              <input type="date" min={checkIn || today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="field mt-1.5" required />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Goście</span>
              <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="field mt-1.5">
                {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "osoba" : "os."}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {quote && !loading && errors.length === 0 ? (
            <div className="mt-5 space-y-1 rounded-2xl bg-sand-50 p-4 text-sm text-forest-900/80">
              {quote.breakdown.slice(0, 8).map((night) => (
                <div key={night.date} className="flex justify-between">
                  <span>
                    {formatDatePL(night.date)} · {night.label}
                  </span>
                  <span>{formatPLN(night.price)}</span>
                </div>
              ))}
              {quote.breakdown.length > 8 ? <p className="text-xs text-muted">…oraz {quote.breakdown.length - 8} kolejnych nocy</p> : null}
            </div>
          ) : null}
        </section>

        <section className="card p-6">
          <h2 className="text-2xl text-forest-900">2. Dane gościa</h2>
          <p className="mt-1 text-sm text-muted">Dane przekazujemy wyłącznie w celu obsługi pobytu w domku {propertyName}.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Imię i nazwisko</span>
              <input value={guestName} onChange={(e) => setGuestName(e.target.value)} className="field mt-1.5" required />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">E-mail</span>
              <input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="field mt-1.5" required />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Telefon</span>
              <input value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="field mt-1.5" placeholder="+48 600 000 000" required />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Uwagi (opcjonalnie)</span>
              <input value={guestNote} onChange={(e) => setGuestNote(e.target.value)} className="field mt-1.5" placeholder="Późne przyjazd, pies…" />
            </label>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Administratorem Twoich danych jest Domy w Naturze sp. z o.o. Dane przetwarzamy w celu obsługi rezerwacji
            (art. 6 ust. 1 lit. b RODO). Szczegóły w Polityce prywatności.
          </p>
        </section>

        <section className="card p-6">
          <h2 className="text-2xl text-forest-900">3. Płatność</h2>
          <p className="mt-1 text-sm text-muted">Metoda płatności za pobyt w domku {propertyName}.</p>
          <div className="mt-6 space-y-3">
            {methods.length === 0 ? (
              <p className="text-sm text-muted">Brak aktywnych metod płatności. Skontaktuj się z nami.</p>
            ) : null}
            {!paymentsReady ? (
              <p className="rounded-2xl bg-wood-500/10 p-4 text-sm leading-relaxed text-forest-900">
                Płatność online jest chwilowo niedostępna. Napisz do nas: kontakt@domywnaturze.pl lub +48 600 000 000
                — potwierdzimy rezerwację domku {propertyName} i wyślemy link do płatności.
              </p>
            ) : null}
            {methods.map((method) => (
              <label
                key={method.key}
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                  methodKey === method.key ? "border-forest-700 bg-forest-800/5" : "border-sand-200 hover:border-forest-600/60"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value={method.key}
                  checked={methodKey === method.key}
                  onChange={() => setMethodKey(method.key)}
                  className="mt-1 accent-[#17352a]"
                />
                <span>
                  <span className="block text-sm font-semibold text-forest-900">
                    {method.icon} {method.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">{method.description}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">
            🔒 Płatności obsługuje Przelewy24. Całą kwotę pobytu opłacasz online przy rezerwacji.
            Nie zapisujemy kodów BLIK ani danych kart.
          </p>
        </section>
      </div>

      <aside className="card h-fit p-6 lg:sticky lg:top-24">
        <p className="eyebrow">Podsumowanie rezerwacji</p>
        {imageSrc ? (
          <div className="mt-3 h-32 w-full overflow-hidden rounded-2xl bg-sand-100">
            <img src={imageSrc} alt={propertyName} className="h-full w-full object-cover" />
          </div>
        ) : null}
        <h3 className="mt-3 text-xl text-forest-900">{propertyName}</h3>
        <p className="mt-1 text-sm text-muted">{locationName}</p>

        {!quote ? (
          <p className="mt-4 text-sm text-muted">Wybierz daty, aby zobaczyć cenę.</p>
        ) : (
          <div className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between text-forest-900/80">
              <span>
                {quote.nights} {quote.nights === 1 ? "noc" : "nocy"} · {guests} os.
              </span>
              <span>{formatPLN(quote.accommodation)}</span>
            </div>
            {quote.cleaningFee > 0 ? (
              <div className="flex justify-between text-forest-900/80">
                <span>Sprzątanie</span>
                <span>{formatPLN(quote.cleaningFee)}</span>
              </div>
            ) : null}
            {quote.discount > 0 ? (
              <div className="flex justify-between text-forest-600">
                <span>Rabat</span>
                <span>-{formatPLN(quote.discount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-sand-200 pt-3 text-base font-semibold text-forest-900">
              <span>Razem</span>
              <span>{formatPLN(quote.total)}</span>
            </div>
            <div className="flex justify-between text-forest-900/80">
              <span>Do zapłaty online</span>
              <span className="font-semibold text-forest-900">{formatPLN(dueNow)}</span>
            </div>
          </div>
        )}

        {errors.length > 0 ? (
          <ul className="mt-4 space-y-1 rounded-2xl bg-wood-500/10 p-4 text-sm text-forest-900">
            {errors.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        ) : null}

        {error ? <p className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}

        <button type="submit" disabled={!canSubmit || submitting} className="btn-primary mt-6 w-full">
          {submitting ? "Przetwarzam…" : "Zarezerwuj i zapłać"}
        </button>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
          Klikając „Zarezerwuj i zapłać” akceptujesz regulamin i politykę anulacji. Termin blokujemy na czas płatności.
        </p>
      </aside>
    </form>
  );
}
