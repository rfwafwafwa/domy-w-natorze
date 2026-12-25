import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/Gallery";
import { BookingWidget } from "@/components/BookingWidget";
import { ReviewForm } from "@/components/ReviewForm";
import { getBlockedDays, getPropertyBySlug } from "@/lib/properties";
import { addDays, formatDatePL, parseISO, todayISO } from "@/lib/dates";
import { formatPLN, truncate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPropertyBySlug(slug);
  if (!data) return { title: "Nie znaleziono domku" };
  const { property, images } = data;
  const title = `${property.name} — ${property.locationName}`;
  const description = truncate(property.shortDescription ?? property.description, 158);
  return {
    title,
    description,
    alternates: { canonical: `/domki/${property.slug}` },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/domki/${property.slug}`,
      images: images[0] ? [{ url: images[0].src, width: 1200, height: 900, alt: property.name }] : undefined,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

const WEEKDAYS = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];

function monthGrid(year: number, month: number, blocked: Set<string>, minDate: string) {
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const startWeekday = (first.getUTCDay() + 6) % 7;
  const cells: ({ day: number; iso: string } | null)[] = Array.from({ length: startWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ day, iso });
  }
  return cells.map((cell) => {
    if (!cell) return null;
    const isPast = cell.iso < minDate;
    const isBlocked = blocked.has(cell.iso);
    return { ...cell, isPast, isBlocked };
  });
}

export default async function PropertyPage({ params }: { params: Promise<{ slug: string }> }) {
  await ensureSeeded();
  const { slug } = await params;
  const data = await getPropertyBySlug(slug);
  if (!data || data.property.status === "draft") notFound();

  const { property, images, amenities, reviews } = data;
  const settings = await getSettings();
  const today = todayISO();
  const blockedDays = await getBlockedDays(property.id, today, addDays(today, 120));
  const blockedSet = new Set(blockedDays.map((d) => d.date));

  const now = parseISO(today);
  const months = [
    { year: now.getUTCFullYear(), month: now.getUTCMonth() },
    ...(now.getUTCMonth() === 11
      ? [{ year: now.getUTCFullYear() + 1, month: 0 }]
      : [{ year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }]),
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: property.name,
    description: property.description,
    image: images.map((img) => img.src),
    priceRange: `${formatPLN(property.pricePerNight)} – ${formatPLN(property.weekendPrice ?? property.pricePerNight)} / noc`,
    address: {
      "@type": "PostalAddress",
      addressLocality: property.locationName,
      addressRegion: property.voivodeship ?? undefined,
      addressCountry: "PL",
    },
    geo:
      property.lat && property.lng
        ? { "@type": "GeoCoordinates", latitude: property.lat, longitude: property.lng }
        : undefined,
    aggregateRating:
      property.ratingCount > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: property.ratingAvg,
            reviewCount: property.ratingCount,
          }
        : undefined,
    amenityFeature: amenities.map((a) => ({ "@type": "LocationFeatureSpecification", name: a.label, value: true })),
    checkinTime: property.checkInTime,
    checkoutTime: property.checkOutTime,
    petsAllowed: property.petsAllowed,
    makesOffer: {
      "@type": "Offer",
      price: (property.pricePerNight / 100).toFixed(2),
      priceCurrency: "PLN",
      availability: "https://schema.org/InStock",
      url: `/domki/${property.slug}`,
    },
  };

  const shareUrl = `/domki/${property.slug}`;
  const osmEmbed =
    property.lat && property.lng
      ? `https://www.openstreetmap.org/export/embed.html?bbox=${property.lng - 0.06}%2C${property.lat - 0.04}%2C${property.lng + 0.06}%2C${property.lat + 0.04}&layer=mapnik&marker=${property.lat}%2C${property.lng}`
      : null;

  return (
    <div className="shell py-8 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <nav className="text-xs text-muted">
        <Link href="/" className="hover:text-forest-800">Strona główna</Link>
        <span className="mx-2">/</span>
        <Link href="/domki" className="hover:text-forest-800">Domki</Link>
        <span className="mx-2">/</span>
        <span className="text-forest-800">{property.name}</span>
      </nav>

      <header className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="eyebrow">
            {property.region ?? "Polska"}
            {property.voivodeship ? ` · ${property.voivodeship}` : ""}
          </p>
          <h1 className="mt-2 text-3xl leading-tight text-forest-900 md:text-5xl">{property.name}</h1>
          <p className="mt-3 text-sm text-muted">
            {property.locationName} · {property.maxGuests} gości · {property.bedrooms} sypialnie · {property.bathrooms} łazienki
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {property.ratingCount > 0 ? (
            <span className="flex items-center gap-1.5 rounded-full border border-sand-200 bg-white px-4 py-2 font-semibold text-forest-900">
              <span className="text-wood-500">★</span>
              {property.ratingAvg.toFixed(1)}
              <span className="font-normal text-muted">({property.ratingCount} opinii)</span>
            </span>
          ) : null}
          <a
            className="rounded-full border border-sand-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-forest-800"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noreferrer"
          >
            Udostępnij
          </a>
        </div>
      </header>

      <div className="mt-7">
        <Gallery images={images} title={property.name} />
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_380px]">
        <div className="space-y-12">
          <section>
            <h2 className="text-2xl text-forest-900">O tym miejscu</h2>
            <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-forest-900/80">
              {property.description}
            </p>
          </section>

          <section>
            <h2 className="text-2xl text-forest-900">Udogodnienia</h2>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {amenities.map((amenity) => (
                <div key={amenity.key} className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white px-4 py-3">
                  <span className="text-lg">{amenity.icon ?? "•"}</span>
                  <span className="text-sm text-forest-900">{amenity.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-6 sm:grid-cols-2">
            <div className="card p-6">
              <h2 className="text-xl text-forest-900">Zasady pobytu</h2>
              <ul className="mt-4 space-y-2 text-sm text-forest-900/80">
                <li>Zameldowanie od {property.checkInTime}</li>
                <li>Wymeldowanie do {property.checkOutTime}</li>
                <li>Minimalny pobyt: {property.minNights} {property.minNights === 1 ? "noc" : "nocy"}</li>
                <li>{property.petsAllowed ? "Zwierzęta akceptowane" : "Zwierzęta nie są akceptowane"}</li>
                {property.petFee > 0 ? <li>Opłata za zwierzę: {formatPLN(property.petFee)} / pobyt</li> : null}
                {property.cleaningFee > 0 ? <li>Opłata za sprzątanie: {formatPLN(property.cleaningFee)}</li> : null}
              </ul>
              {property.rules ? (
                <p className="mt-4 border-t border-sand-200 pt-4 text-sm leading-relaxed text-muted">{property.rules}</p>
              ) : null}
            </div>

            <div className="card p-6">
              <h2 className="text-xl text-forest-900">Lokalizacja</h2>
              <p className="mt-3 text-sm text-forest-900/80">
                {property.locationName}
                {property.voivodeship ? `, woj. ${property.voivodeship}` : ""}
              </p>
              <p className="mt-1 text-xs text-muted">
                Dokładny adres otrzymasz w potwierdzeniu rezerwacji — publika go nie widzi.
              </p>
              {osmEmbed ? (
                <iframe
                  title="Mapa lokalizacji"
                  src={osmEmbed}
                  className="mt-4 h-48 w-full rounded-2xl border border-sand-200"
                  loading="lazy"
                />
              ) : null}
            </div>
          </section>

          <section>
            <h2 className="text-2xl text-forest-900">Kalendarz dostępności</h2>
            <p className="mt-2 text-sm text-muted">
              Terminy już zajęte lub zablokowane oznaczono kolorem. Aktualizujemy kalendarz na żywo.
            </p>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {months.map(({ year, month }) => (
                <div key={`${year}-${month}`} className="card p-5">
                  <p className="display text-lg text-forest-900">
                    {new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "UTC" }).format(
                      new Date(Date.UTC(year, month, 1)),
                    )}
                  </p>
                  <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
                    {WEEKDAYS.map((day) => (
                      <span key={day} className="py-1 font-semibold uppercase tracking-wide">
                        {day}
                      </span>
                    ))}
                    {monthGrid(year, month, blockedSet, today).map((cell, index) =>
                      cell ? (
                        <span
                          key={cell.iso}
                          className={`grid aspect-square place-items-center rounded-lg text-xs ${
                            cell.isBlocked
                              ? "bg-forest-800/10 text-forest-900/35 line-through"
                              : cell.isPast
                                ? "text-muted/40"
                                : "bg-sand-100 text-forest-900"
                          }`}
                        >
                          {cell.day}
                        </span>
                      ) : (
                        <span key={`empty-${index}`} />
                      ),
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-2xl text-forest-900">Opinie gości</h2>
              {property.ratingCount > 0 ? (
                <span className="text-sm text-muted">
                  Średnia {property.ratingAvg.toFixed(1)} / 5 · {property.ratingCount} opinii
                </span>
              ) : null}
            </div>

            <div className="mt-6 space-y-4">
              {reviews.length === 0 ? (
                <p className="text-sm text-muted">Ten domek nie ma jeszcze opinii. Bądź pierwszy!</p>
              ) : (
                reviews.map((review) => (
                  <article key={review.id} className="card p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-forest-900">{review.authorName}</p>
                      <p className="text-sm text-wood-500">{"★".repeat(review.rating)}</p>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-forest-900/80">{review.content}</p>
                    <p className="mt-3 text-xs text-muted">{formatDatePL(review.createdAt.toISOString().slice(0, 10))}</p>
                  </article>
                ))
              )}
            </div>

            <ReviewForm propertyId={property.id} />
          </section>
        </div>

        <div>
          <BookingWidget
            propertyId={property.id}
            slug={property.slug}
            propertyName={property.name}
            pricePerNight={property.pricePerNight}
            maxGuests={property.maxGuests}
            minNights={Math.max(property.minNights, settings.booking.defaultMinNights)}
          />
        </div>
      </div>
    </div>
  );
}
