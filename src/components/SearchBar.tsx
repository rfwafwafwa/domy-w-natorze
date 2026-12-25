"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchBar({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [location, setLocation] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("2");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (location) params.set("q", location);
    if (checkIn) params.set("checkIn", checkIn);
    if (checkOut) params.set("checkOut", checkOut);
    if (guests) params.set("guests", guests);
    router.push(`/domki?${params.toString()}`);
  }

  return (
    <form
      onSubmit={submit}
      className={`grid gap-3 rounded-3xl bg-white/95 p-4 shadow-[0_30px_70px_-40px_rgba(10,21,18,0.8)] backdrop-blur md:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] ${
        compact ? "md:rounded-2xl" : ""
      }`}
    >
      <label className="flex flex-col gap-1 text-left">
        <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Lokalizacja</span>
        <input
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Bieszczady, Mazury, Zakopane…"
          className="field !border-transparent !bg-sand-50 !py-2.5"
        />
      </label>
      <label className="flex flex-col gap-1 text-left">
        <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Przyjazd</span>
        <input
          type="date"
          min={today}
          value={checkIn}
          onChange={(e) => setCheckIn(e.target.value)}
          className="field !border-transparent !bg-sand-50 !py-2.5"
        />
      </label>
      <label className="flex flex-col gap-1 text-left">
        <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Wyjazd</span>
        <input
          type="date"
          min={checkIn || today}
          value={checkOut}
          onChange={(e) => setCheckOut(e.target.value)}
          className="field !border-transparent !bg-sand-50 !py-2.5"
        />
      </label>
      <label className="flex flex-col gap-1 text-left">
        <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Osoby</span>
        <select
          value={guests}
          onChange={(e) => setGuests(e.target.value)}
          className="field !border-transparent !bg-sand-50 !py-2.5"
        >
          {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? "osoba" : "os."}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="btn-primary h-full min-h-[52px] md:min-w-[130px]">
        Szukaj
      </button>
    </form>
  );
}
