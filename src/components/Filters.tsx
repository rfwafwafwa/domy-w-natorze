"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

type Props = {
  amenities: { key: string; label: string; icon: string | null }[];
  total: number;
};

const SORTS = [
  { value: "popular", label: "Najpopularniejsze" },
  { value: "cheapest", label: "Najtańsze" },
  { value: "expensive", label: "Najdroższe" },
  { value: "rating", label: "Najwyżej oceniane" },
  { value: "newest", label: "Ostatnio dodane" },
];

export function Filters({ amenities, total }: Props) {
  const router = useRouter();
  const params = useSearchParams();

  const [q, setQ] = useState(params.get("q") ?? "");
  const [locality, setLocality] = useState(params.get("locality") ?? "");
  const [minPrice, setMinPrice] = useState(params.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(params.get("maxPrice") ?? "");
  const [guests, setGuests] = useState(params.get("guests") ?? "");
  const [checkIn, setCheckIn] = useState(params.get("checkIn") ?? "");
  const [checkOut, setCheckOut] = useState(params.get("checkOut") ?? "");
  const [sort, setSort] = useState(params.get("sort") ?? "popular");
  const [selected, setSelected] = useState<string[]>(params.get("amenities")?.split(",").filter(Boolean) ?? []);

  const today = new Date().toISOString().slice(0, 10);

  function apply(next?: Partial<Record<string, string>>) {
    const sp = new URLSearchParams();
    const values: Record<string, string> = {
      q,
      locality,
      minPrice,
      maxPrice,
      guests,
      checkIn,
      checkOut,
      sort,
      amenities: selected.join(","),
      ...(next ?? {}),
    };
    const collection = params.get("collection");
    if (collection && !("collection" in (next ?? {}))) values.collection = collection;
    for (const [key, value] of Object.entries(values)) {
      if (value) sp.set(key, value);
    }
    router.push(`/domki?${sp.toString()}`);
  }

  function toggle(key: string) {
    setSelected((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));
  }

  function reset() {
    router.push("/domki");
  }

  return (
    <aside className="lg:sticky lg:top-24">
      <div className="card p-6">
        <div className="flex items-baseline justify-between">
          <h2 className="display text-xl text-forest-900">Filtry</h2>
          <span className="text-xs text-muted">{total} ofert</span>
        </div>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Szukaj</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field mt-1.5" placeholder="Mazury, cisza, domek…" />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Miejscowość / region</span>
            <input value={locality} onChange={(e) => setLocality(e.target.value)} className="field mt-1.5" placeholder="np. Wetlina" />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Cena od</span>
              <input value={minPrice} onChange={(e) => setMinPrice(e.target.value)} inputMode="numeric" className="field mt-1.5" placeholder="300" />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Cena do</span>
              <input value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} inputMode="numeric" className="field mt-1.5" placeholder="1200" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Przyjazd</span>
              <input type="date" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="field mt-1.5" />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Wyjazd</span>
              <input type="date" min={checkIn || today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="field mt-1.5" />
            </label>
          </div>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Liczba gości</span>
            <select value={guests} onChange={(e) => setGuests(e.target.value)} className="field mt-1.5">
              <option value="">Dowolna</option>
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} os.
                </option>
              ))}
            </select>
          </label>

          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Udogodnienia</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {amenities.map((a) => {
                const active = selected.includes(a.key);
                return (
                  <button
                    type="button"
                    key={a.key}
                    onClick={() => toggle(a.key)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-forest-700 bg-forest-800 text-sand-50"
                        : "border-sand-200 bg-white text-forest-800 hover:border-forest-600"
                    }`}
                  >
                    {a.icon ? `${a.icon} ` : ""}
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Sortowanie</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="field mt-1.5">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => apply()} className="btn-primary flex-1 !py-3 !text-xs">
              Zastosuj
            </button>
            <button type="button" onClick={reset} className="btn-outline !px-4 !py-3 !text-xs">
              Wyczyść
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
