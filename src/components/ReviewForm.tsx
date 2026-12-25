"use client";

import { useState } from "react";

export function ReviewForm({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [bookingCode, setBookingCode] = useState("");
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ propertyId, authorName, bookingCode: bookingCode || undefined, rating, content }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!json.ok) throw new Error(json.error ?? "Błąd");
      setState("sent");
      setMessage("Dziękujemy! Opinia trafiła do moderacji i pojawi się po zatwierdzeniu.");
      setAuthorName("");
      setContent("");
      setBookingCode("");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Nie udało się wysłać opinii.");
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-outline mt-8">
        Dodaj opinię
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card mt-8 space-y-4 p-6">
      <h3 className="text-xl text-forest-900">Twoja opinia</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Imię / nick</span>
          <input required value={authorName} onChange={(e) => setAuthorName(e.target.value)} className="field mt-1.5" />
        </label>
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Numer rezerwacji (opcjonalnie)</span>
          <input value={bookingCode} onChange={(e) => setBookingCode(e.target.value)} placeholder="DW-1001" className="field mt-1.5" />
        </label>
      </div>
      <label className="block">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Ocena</span>
        <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="field mt-1.5">
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {"★".repeat(n)} ({n}/5)
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Treść opinii</span>
        <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} className="field mt-1.5" />
      </label>
      {message ? <p className={`text-sm ${state === "error" ? "text-red-600" : "text-forest-700"}`}>{message}</p> : null}
      <div className="flex gap-3">
        <button type="submit" disabled={state === "sending"} className="btn-primary !py-3 !text-xs">
          {state === "sending" ? "Wysyłam…" : "Wyślij opinię"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-outline !py-3 !text-xs">
          Zamknij
        </button>
      </div>
    </form>
  );
}
