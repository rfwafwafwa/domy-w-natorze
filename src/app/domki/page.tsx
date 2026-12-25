import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/Filters";
import { PropertyCard } from "@/components/PropertyCard";
import { listAllAmenities, listProperties } from "@/lib/properties";
import { ensureSeeded } from "@/lib/seed";
import { formatDatePL } from "@/lib/dates";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Katalog domków — znajdź swój domek w Polsce",
  description:
    "Przeglądaj wszystkie domki w kolekcji Domy w Naturze. Filtruj po województwie, cenie, udogodnieniach i dostępnych terminach.",
  alternates: { canonical: "/domki" },
};

const COLLECTIONS: Record<string, { label: string; amenities?: string[]; romantic?: boolean }> = {
  gory: { label: "Domki w górach", amenities: ["widok_gory"] },
  las: { label: "Domki w lesie", amenities: ["widok_las"] },
  jezioro: { label: "Domki nad jeziorem", amenities: ["jezioro"] },
  jacuzzi: { label: "Domki z jacuzzi", amenities: ["jacuzzi"] },
  sauna: { label: "Domki z sauną", amenities: ["sauna"] },
  balia: { label: "Domki z balią", amenities: ["balia"] },
  kominek: { label: "Domki z kominkiem", amenities: ["kominek"] },
  romantyczny: { label: "Romantyczny weekend", romantic: true },
  zwierzeta: { label: "Domki ze zwierzętami", amenities: ["zwierzeta"] },
};

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  const sp = await searchParams;
  const collection = first(sp.collection);
  const collectionDef = collection ? COLLECTIONS[collection] : undefined;

  const amenitiesParam = first(sp.amenities)?.split(",").filter(Boolean) ?? [];
  const amenities = [...new Set([...amenitiesParam, ...(collectionDef?.amenities ?? [])])];

  const filters = {
    q: first(sp.q),
    locality: first(sp.locality),
    region: first(sp.region),
    minPrice: first(sp.minPrice) ? Number(first(sp.minPrice)) * 100 : undefined,
    maxPrice: first(sp.maxPrice) ? Number(first(sp.maxPrice)) * 100 : undefined,
    guests: first(sp.guests) ? Number(first(sp.guests)) : undefined,
    checkIn: first(sp.checkIn),
    checkOut: first(sp.checkOut),
    amenities,
    romantic: collectionDef?.romantic,
    sort: (first(sp.sort) as never) ?? "popular",
    limit: 48,
  };

  const [{ items, total }, allAmenities] = await Promise.all([
    listProperties(filters),
    listAllAmenities(),
  ]);

  const checkIn = first(sp.checkIn);
  const checkOut = first(sp.checkOut);
  const validTerm = Boolean(checkIn && checkOut && checkIn < checkOut);

  return (
    <div className="shell py-12 md:py-16">
      <div className="max-w-3xl">
        <p className="eyebrow">{collectionDef?.label ?? "Katalog"}</p>
        <h1 className="mt-3 text-4xl leading-tight text-forest-900 md:text-5xl">
          {collectionDef?.label ?? "Wszystkie domki"}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Wyjątkowe miejsca w całej Polsce — w górach, w lesie i nad jeziorem. Sprawdź dostępność w wybranym
          terminie i zarezerwuj online.
        </p>
        {validTerm ? (
          <p className="mt-4 inline-flex rounded-full border border-forest-600/30 bg-forest-800/5 px-4 py-2 text-sm text-forest-800">
            Termin: {formatDatePL(checkIn!)} – {formatDatePL(checkOut!)} · pokazujemy tylko wolne domki
          </p>
        ) : null}
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[320px_1fr]">
        <Filters
          amenities={allAmenities.filter((a) => a.isFilterable).map((a) => ({ key: a.key, label: a.label, icon: a.icon }))}
          total={total}
        />

        <div>
          {items.length === 0 ? (
            <div className="card p-10 text-center">
              <h2 className="display text-2xl text-forest-900">Brak domków dla wybranych kryteriów</h2>
              <p className="mt-3 text-sm text-muted">
                Spróbuj rozszerzyć filtry lub zmienić termin. Możesz też przejrzeć całą kolekcję.
              </p>
              <Link href="/domki" className="btn-primary mt-6">
                Pokaż wszystkie domki
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((property, index) => (
                <PropertyCard key={property.id} property={property} priority={index < 3} />
              ))}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
