"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPLN } from "@/lib/format";

type QuoteResponse = {
  ok: boolean;
  quote?: {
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
};

export function BookingWidget({
  propertyId,
  slug,
  propertyName,
  pricePerNight,
  maxGuests,
  minNights,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
}: {
  propertyId: string;
  slug: string;
  propertyName: string;
  pricePerNight: number;
  maxGuests: number;
  minNights: number;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
}) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [checkIn, setCheckIn] = useState(initialCheckIn ?? "");
  const [checkOut, setCheckOut] = useState(initialCheckOut ?? "");
  const [guests, setGuests] = useState(String(initialGuests ?? 2));
  const [data, setData] = useState<QuoteResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!checkIn || !checkOut || checkIn >= checkOut) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch("/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ propertyId, checkIn, checkOut, guests: Number(guests) }),
    })
      .then((res) => res.json())
      .then((json: QuoteResponse) => {
        if (!cancelled) setData(json);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId, checkIn, checkOut, guests]);

  const quote = data?.quote;
  const errors = quote?.errors ?? [];
  const ready = Boolean(checkIn && checkOut && checkIn < checkOut && errors.length === 0);

  return (
    <div className="card p-6 lg:sticky lg:top-24">
      <div className="flex items-baseline justify-between">
        <span className="display text-2xl text-forest-900">{formatPLN(pricePerNight)}</span>
        <span className="text-xs uppercase tracking-[0.14em] text-muted">za noc</span>
      </div>

      <p className="mt-2 text-sm text-muted">
        Rezerwujesz: <span className="font-semibold text-forest-900">{propertyName}</span>
      </p>

      <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-2xl border border-sand-200">
        <label className="border-r border-sand-200 p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Przyjazd</span>
          <input type="date" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="w-full bg-transparent pt-1 text-sm outline-none" />
        </label>
        <label className="p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Wyjazd</span>
          <input type="date" min={checkIn || today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="w-full bg-transparent pt-1 text-sm outline-none" />
        </label>
        <label className="col-span-2 border-t border-sand-200 p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Goście</span>
          <select value={guests} onChange={(e) => setGuests(e.target.value)} className="w-full bg-transparent pt-1 text-sm outline-none">
            {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "osoba" : "os."}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading ? <p className="mt-4 text-sm text-muted">Liczę cenę…</p> : null}

      {errors.length > 0 && !loading ? (
        <ul className="mt-4 space-y-1 rounded-2xl bg-wood-500/10 p-4 text-sm text-forest-900">
          {errors.map((error) => (
            <li key={error}>• {error}</li>
          ))}
        </ul>
      ) : null}

      {quote && errors.length === 0 ? (
        <div className="mt-5 space-y-2 text-sm">
          <div className="flex justify-between text-forest-900/80">
            <span>
              {formatPLN(quote.accommodation)} × {quote.nights} {quote.nights === 1 ? "noc" : "nocy"}
            </span>
            <span>{formatPLN(quote.accommodation)}</span>
          </div>
          {quote.cleaningFee > 0 ? (
            <div className="flex justify-between text-forest-900/80">
              <span>Opłata za sprzątanie</span>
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
            <span>Razem do zapłaty</span>
            <span>{formatPLN(quote.total)}</span>
          </div>
          <p className="text-xs text-muted">Całą kwotę opłacasz online przy rezerwacji.</p>
        </div>
      ) : null}

      <button
        type="button"
        disabled={!ready}
        onClick={() =>
          router.push(
            `/domki/${slug}/rezerwacja?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`,
          )
        }
        className="btn-primary mt-6 w-full"
      >
        Rezerwuj
      </button>
      <p className="mt-3 text-center text-xs text-muted">
        Minimalny pobyt: {minNights} {minNights === 1 ? "noc" : "nocy"} · bezpłatne anulowanie do 14 dni przed przyjazdem
      </p>
    </div>
  );
}
