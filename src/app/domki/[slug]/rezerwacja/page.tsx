import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingForm } from "@/components/BookingForm";
import { listPaymentMethods, paymentsAvailable } from "@/lib/payments";
import { getPropertyBySlug } from "@/lib/properties";
import { formatPLN } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rezerwacja domku",
  robots: { index: false, follow: false },
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const data = await getPropertyBySlug(slug);
  if (!data || data.property.status !== "published") notFound();

  const methods = await listPaymentMethods(true);
  const { property } = data;

  return (
    <div className="shell py-10 md:py-14">
      <nav className="text-xs text-muted">
        <Link href="/domki" className="hover:text-forest-800">Domki</Link>
        <span className="mx-2">/</span>
        <Link href={`/domki/${property.slug}`} className="hover:text-forest-800">{property.name}</Link>
        <span className="mx-2">/</span>
        <span className="text-forest-800">Rezerwacja</span>
      </nav>

      <header className="mt-5">
        <p className="eyebrow">Rezerwacja bezpośrednia</p>
        <h1 className="mt-2 text-3xl leading-tight text-forest-900 md:text-4xl">
          {property.name}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {property.locationName}
          {property.voivodeship ? `, woj. ${property.voivodeship}` : ""} · {formatPLN(property.pricePerNight)} za noc ·
          maks. {property.maxGuests} gości
        </p>
      </header>

      <div className="mt-10">
        <BookingForm
          propertyId={property.id}
          propertyName={property.name}
          locationName={`${property.locationName}${property.region ? `, ${property.region}` : ""}`}
          imageSrc={data.images[0]?.src ?? null}
          guestsLabel={`${property.bedrooms} sypialnie · ${property.bathrooms} łazienki`}
          paymentsReady={paymentsAvailable()}
          maxGuests={property.maxGuests}
          methods={methods.map((m) => ({
            key: m.key,
            label: m.label,
            description: m.description,
            icon: m.icon,
            isOnline: m.isOnline,
          }))}
          initialCheckIn={first(sp.checkIn)}
          initialCheckOut={first(sp.checkOut)}
          initialGuests={first(sp.guests) ? Number(first(sp.guests)) : undefined}
        />
      </div>
    </div>
  );
}
