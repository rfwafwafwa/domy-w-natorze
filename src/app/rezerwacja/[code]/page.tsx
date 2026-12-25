import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingActions } from "@/components/BookingActions";
import { StatusRefresher } from "@/components/StatusRefresher";
import { getBookingByCode } from "@/lib/bookings";
import { formatDatePL } from "@/lib/dates";
import { formatPLN } from "@/lib/format";
import { listPaymentMethods, paymentsAvailable } from "@/lib/payments";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Moja rezerwacja",
  robots: { index: false, follow: false },
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Oczekuje na płatność",
  confirmed: "Potwierdzona",
  cancelled: "Anulowana",
  expired: "Wygasła (nieopłacona)",
  completed: "Zakończona",
};

const PAYMENT_LABEL: Record<string, string> = {
  unpaid: "Nieopłacona",
  paid: "Opłacona w całości",
  refunded: "Zwrócona",
  partially_refunded: "Częściowo zwrócona",
};

export default async function ReservationPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const row = await getBookingByCode(code.toUpperCase());
  if (!row) notFound();

  const { booking, propertyName, propertySlug, locationName, checkInTime, checkOutTime } = row;
  const [methods, settings] = await Promise.all([listPaymentMethods(true), getSettings()]);
  const outstanding = Math.max(0, booking.totalAmount - booking.paidAmount);
  const isPaid = booking.paymentStatus === "paid";

  return (
    <div className="shell max-w-4xl py-12 md:py-16">
      <div className="card overflow-hidden">
        <div className="bg-forest-950 px-8 py-8 text-sand-100">
          <p className="eyebrow !text-sand-300">Rezerwacja</p>
          <h1 className="mt-2 text-3xl text-sand-50 md:text-4xl">#{booking.code}</h1>
          <p className="mt-3 text-sm text-sand-200/85">
            {propertyName} · {locationName}
          </p>
          <span
            className={`mt-5 inline-flex rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] ${
              booking.status === "confirmed"
                ? "bg-forest-500/25 text-sand-50"
                : booking.status === "pending"
                  ? "bg-wood-500/30 text-sand-50"
                  : "bg-white/10 text-sand-200"
            }`}
          >
            {STATUS_LABEL[booking.status] ?? booking.status}
          </span>
        </div>

        <div className="grid gap-8 p-8 md:grid-cols-2">
          <div>
            <p className="eyebrow">Pobyt</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Przyjazd</dt>
                <dd className="text-right font-medium text-forest-900">
                  {formatDatePL(booking.checkIn, true)}
                  <span className="block text-xs font-normal text-muted">od {checkInTime}</span>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Wyjazd</dt>
                <dd className="text-right font-medium text-forest-900">
                  {formatDatePL(booking.checkOut, true)}
                  <span className="block text-xs font-normal text-muted">do {checkOutTime}</span>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Goście</dt>
                <dd className="font-medium text-forest-900">{booking.guests}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Noce</dt>
                <dd className="font-medium text-forest-900">{booking.nights}</dd>
              </div>
              {booking.status === "confirmed" ? (
                <div className="mt-3 rounded-2xl bg-sand-50 p-4 text-xs leading-relaxed text-forest-900/80">
                  <strong className="block text-forest-900">Adres obiektu</strong>
                  Zostanie udostępniony właścicielowi w panelu; kontakt do obiektu otrzymasz e-mailem przed przyjazdem.
                </div>
              ) : null}
            </dl>
          </div>

          <div>
            <p className="eyebrow">Płatności</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Wartość rezerwacji</dt>
                <dd className="font-semibold text-forest-900">{formatPLN(booking.totalAmount)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Opłacono</dt>
                <dd className="font-medium text-forest-900">{formatPLN(booking.paidAmount)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Pozostało</dt>
                <dd className="font-semibold text-forest-900">{formatPLN(outstanding)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Status</dt>
                <dd className="font-medium text-forest-900">{PAYMENT_LABEL[booking.paymentStatus] ?? booking.paymentStatus}</dd>
              </div>
              {booking.status === "pending" && booking.holdExpiresAt ? (
                <div className="mt-3 rounded-2xl bg-wood-500/10 p-4 text-xs leading-relaxed text-forest-900">
                  Termin jest zablokowany do{" "}
                  <strong>{new Date(booking.holdExpiresAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</strong>.
                  Po tym czasie rezerwacja wygaśnie automatycznie.
                </div>
              ) : null}
            </dl>
          </div>
        </div>

        <div className="border-t border-sand-200 px-8 pb-8">
          {isPaid ? (
            <div className="mt-6 rounded-2xl bg-forest-800/5 p-5 text-sm leading-relaxed text-forest-900">
              <strong className="block text-base">Dziękujemy! Płatność otrzymana.</strong>
              Rezerwacja jest potwierdzona. Potwierdzenie znajdziesz w swojej skrzynce e-mail. Do zobaczenia na miejscu!
            </div>
          ) : (
            <>
              <BookingActions
                code={booking.code}
                methods={methods.map((m) => ({ key: m.key, label: m.label, icon: m.icon, isOnline: m.isOnline }))}
                outstanding={outstanding}
                canCancel={["pending", "confirmed"].includes(booking.status)}
                status={booking.status}
                paymentsReady={paymentsAvailable()}
                propertyName={propertyName}
              />
              <StatusRefresher />
              <p className="mt-6 text-xs leading-relaxed text-muted">
                Zwroty realizujemy zgodnie z polityką obiektu: {settings.payments.refundPolicy}
              </p>
            </>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`/domki/${propertySlug}`} className="btn-outline">
              Zobacz domek
            </Link>
            <Link href="/domki" className="btn-outline">
              Przeglądaj inne domki
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
