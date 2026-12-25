import Link from "next/link";
import type { PropertyCard as PropertyCardType } from "@/lib/properties";
import { formatPLN } from "@/lib/format";

const AMENITY_ICONS: Record<string, string> = {
  jacuzzi: "Jacuzzi",
  sauna: "Sauna",
  balia: "Balia",
  kominek: "Kominek",
  widok_gory: "Widok na góry",
  widok_las: "Widok na las",
  jezioro: "Blisko jeziora",
  taras: "Taras",
  grill: "Grill",
  parking: "Parking",
  wifi: "Wi-Fi",
  klimatyzacja: "Klimatyzacja",
  zwierzeta: "Zwierzęta",
};

export function PropertyCard({ property, priority = false }: { property: PropertyCardType; priority?: boolean }) {
  const highlights = property.amenityKeys.filter((k) => AMENITY_ICONS[k]).slice(0, 3);

  return (
    <article className="group card transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-28px_rgba(16,33,27,0.45)]">
      <Link href={`/domki/${property.slug}`} className="block">
        <div className="relative aspect-[4/3] overflow-hidden bg-sand-200">
          {property.image ? (
            <img
              src={property.image}
              alt={property.name}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-sm text-muted">Brak zdjęcia</div>
          )}
          <div className="absolute left-4 top-4 flex gap-2">
            {property.isFeatured ? (
              <span className="rounded-full bg-forest-800/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-sand-50 backdrop-blur">
                Polecany
              </span>
            ) : null}
            {property.isRomantic ? (
              <span className="rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-forest-800 backdrop-blur">
                Dla dwojga
              </span>
            ) : null}
          </div>
          {property.ratingCount > 0 ? (
            <div className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-1 text-xs font-semibold text-forest-900 backdrop-blur">
              <span className="text-wood-500">★</span>
              {property.ratingAvg.toFixed(1)}
              <span className="font-normal text-muted">({property.ratingCount})</span>
            </div>
          ) : null}
        </div>

        <div className="space-y-3 p-5">
          <div>
            <p className="eyebrow">{property.region ?? property.voivodeship ?? "Polska"}</p>
            <h3 className="mt-1 text-xl leading-snug text-forest-900">{property.name}</h3>
            <p className="mt-1 text-sm text-muted">
              {property.locationName}
              {property.voivodeship ? ` · ${property.voivodeship}` : ""}
            </p>
          </div>

          {highlights.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {highlights.map((key) => (
                <span
                  key={key}
                  className="rounded-full border border-sand-200 bg-sand-50 px-2.5 py-1 text-[11px] font-medium text-forest-800"
                >
                  {AMENITY_ICONS[key]}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex items-end justify-between border-t border-sand-100 pt-4">
            <div className="text-xs text-muted">
              {property.maxGuests} os. · {property.bedrooms} syp. · {property.bathrooms} łaz.
            </div>
            <div className="text-right">
              <span className="display text-xl text-forest-900">{formatPLN(property.pricePerNight)}</span>
              <span className="block text-[11px] uppercase tracking-[0.12em] text-muted">za noc</span>
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
}
