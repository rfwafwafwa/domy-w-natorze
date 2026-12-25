import Link from "next/link";
import { PropertyCard } from "@/components/PropertyCard";
import type { PropertyCard as PropertyCardType } from "@/lib/properties";

export function PropertyRail({
  id,
  eyebrow,
  title,
  description,
  href,
  items,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  description?: string;
  href?: string;
  items: PropertyCardType[];
}) {
  if (items.length === 0) return null;
  return (
    <section id={id} className="scroll-mt-24">
      <div className="shell">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="mt-2 text-3xl leading-tight text-forest-900 md:text-4xl">{title}</h2>
            {description ? <p className="mt-3 text-sm leading-relaxed text-muted md:text-base">{description}</p> : null}
          </div>
          {href ? (
            <Link href={href} className="btn-outline">
              Zobacz wszystkie
            </Link>
          ) : null}
        </div>

        <div className="no-scrollbar -mx-5 mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 xl:grid-cols-4">
          {items.slice(0, 4).map((property, index) => (
            <div key={property.id} className="w-[78vw] shrink-0 snap-start sm:w-[46vw] md:w-auto">
              <PropertyCard property={property} priority={index < 2} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
