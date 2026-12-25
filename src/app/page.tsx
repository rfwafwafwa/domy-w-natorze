import Link from "next/link";
import type { Metadata } from "next";
import { SearchBar } from "@/components/SearchBar";
import { PropertyRail } from "@/components/PropertyRail";
import { listProperties } from "@/lib/properties";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Domy w Naturze — wyjątkowe domki w Polsce",
  description:
    "Znajdź swoje miejsce blisko natury. Domki z jacuzzi, sauną i balią w górach, w lesie i nad jeziorem. Rezerwacja online z płatnością BLIK, przelewem lub kartą.",
  alternates: { canonical: "/" },
};

const HERO_IMAGE =
  "https://images.pexels.com/photos/9211814/pexels-photo-9211814.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1400&w=2000";

export default async function HomePage() {
  await ensureSeeded();
  const { items } = await listProperties({ limit: 60, sort: "popular" });

  const has = (key: string) => items.filter((p) => p.amenityKeys.includes(key));
  const featured = items.filter((p) => p.isFeatured);
  const newest = [...items].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const weekend = items.filter((p) => p.pricePerNight <= 70000).slice(0, 4);

  const regions = Object.entries(
    items.reduce<Record<string, number>>((acc, p) => {
      const key = p.region ?? p.voivodeship ?? "Polska";
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);


  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Domy w Naturze",
    url: process.env.APP_URL ?? "http://localhost:3000",
    inLanguage: "pl-PL",
    description: "Wyjątkowe domki w Polsce — w górach, w lesie i nad jeziorem. Rezerwacja online.",
    publisher: {
      "@type": "Organization",
      name: "Domy w Naturze sp. z o.o.",
      email: "kontakt@domywnaturze.pl",
      address: { "@type": "PostalAddress", addressLocality: "Warszawa", addressCountry: "PL" },
    },
    potentialAction: {
      "@type": "SearchAction",
      target: "/domki?q={search_term_string}",
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
      {/* HERO */}
      <section className="relative isolate overflow-hidden">
        <img
          src={HERO_IMAGE}
          alt="Luksusowy domek w lesie"
          className="absolute inset-0 h-full w-full object-cover"
          loading="eager"
        />
        <div className="hero-gradient absolute inset-0" />
        <div className="shell relative flex min-h-[78vh] flex-col justify-end pb-10 pt-24 md:min-h-[88vh] md:pb-14">
          <div className="max-w-3xl animate-fade-up">
            <p className="eyebrow !text-sand-200">Domy w Naturze · Polska</p>
            <h1 className="mt-4 text-4xl leading-[1.05] text-sand-50 sm:text-5xl md:text-6xl lg:text-7xl">
              Znajdź swoje miejsce blisko natury
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-sand-100/90 md:text-lg">
              Wyjątkowe domki, niezwykłe widoki i chwile, których nie zapomnisz
            </p>
          </div>
          <div className="mt-10 animate-fade-up">
            <SearchBar />
          </div>
        </div>
      </section>

      {/* LICZBY */}
      <section className="border-b border-sand-200 bg-white">
        <div className="shell grid grid-cols-2 gap-6 py-10 md:grid-cols-4">
          {[
            { value: `${items.length}`, label: "wyjątkowych domków" },
            { value: "12", label: "regionów w Polsce" },
            { value: "4,8/5", label: "średnia ocena gości" },
            { value: "24/7", label: "rezerwacja online" },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="display text-3xl text-forest-900 md:text-4xl">{stat.value}</p>
              <p className="mt-1 text-xs uppercase tracking-[0.16em] text-muted">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="space-y-20 py-20 md:space-y-28 md:py-24">
        <PropertyRail
          eyebrow="Wybrane przez nas"
          title="Polecane domki"
          description="Miejsca, które sami wybralibyśmy na weekend — z widokiem, kominkiem i ciszą."
          href="/domki?sort=popular"
          items={featured.length > 0 ? featured : items.slice(0, 4)}
        />

        {/* NAJPOPULARNIEJSZE MIEJSCA */}
        <section id="kolekcje" className="scroll-mt-24">
          <div className="shell">
            <p className="eyebrow">Kierunki</p>
            <h2 className="mt-2 text-3xl leading-tight text-forest-900 md:text-4xl">Najpopularniejsze miejsca</h2>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {regions.map(([region, count]) => (
                <Link
                  key={region}
                  href={`/domki?region=${encodeURIComponent(region)}`}
                  className="group flex items-center justify-between rounded-2xl border border-sand-200 bg-white px-5 py-4 transition-all hover:-translate-y-0.5 hover:border-forest-600 hover:shadow-lg"
                >
                  <span className="text-sm font-semibold text-forest-900">{region}</span>
                  <span className="text-xs text-muted">{count} ofert</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <PropertyRail
          eyebrow="Wysoko"
          title="Domki w górach"
          description="Tatry, Beskidy, Karkonosze i Bieszczady — z tarasem i widokiem, który zapiera dech."
          href="/domki?collection=gory"
          items={has("widok_gory")}
        />

        <PropertyRail
          eyebrow="Cisza"
          title="Domki w lesie"
          description="Z dala od miasta, wśród drzew, z kominkiem i zapachem sosny."
          href="/domki?collection=las"
          items={has("widok_las")}
        />

        <PropertyRail
          eyebrow="Woda"
          title="Domki nad jeziorem"
          description="Prywatne pomosty, kajaki i poranna mgła nad wodą."
          href="/domki?collection=jezioro"
          items={has("jezioro")}
        />

        <PropertyRail
          eyebrow="Wellness"
          title="Domki z jacuzzi"
          description="Gorąca woda pod gwiazdami po całym dniu na szlaku."
          href="/domki?collection=jacuzzi"
          items={has("jacuzzi")}
        />

        <PropertyRail
          eyebrow="Rytuał"
          title="Domki z sauną"
          description="Fińska sauna z widokiem na las albo balia na tarasie."
          href="/domki?collection=sauna"
          items={has("sauna")}
        />

        <PropertyRail
          eyebrow="Rozgrzewająco"
          title="Domki z balią"
          description="Drewniana balia z hydromasażem — klasyka jesiennych wieczorów."
          href="/domki?collection=balia"
          items={has("balia")}
        />

        <PropertyRail
          eyebrow="We dwoje"
          title="Romantyczny weekend"
          description="Kameralne wnętrza, wino, kominek i żadnych sąsiadów za ścianą."
          href="/domki?collection=romantyczny"
          items={items.filter((p) => p.isRomantic || p.maxGuests <= 2)}
        />

        <PropertyRail
          eyebrow="Nowości"
          title="Nowo dodane domki"
          description="Najświeższe oferty w naszej kolekcji."
          href="/domki?sort=newest"
          items={newest}
        />

        <PropertyRail
          eyebrow="Bez wielkiego budżetu"
          title="Wyjątkowe miejsca na weekend"
          description="Pomysły na krótki wypad — także w ostatniej chwili."
          href="/domki?sort=cheapest"
          items={weekend}
        />

        {/* JAK TO DZIAŁA */}
        <section id="jak-to-dziala" className="scroll-mt-24 bg-forest-950 text-sand-100">
          <div className="shell py-20">
            <p className="eyebrow !text-sand-300">Rezerwacja</p>
            <h2 className="mt-2 max-w-xl text-3xl leading-tight text-sand-50 md:text-4xl">
              Trzy kroki do wymarzonego wypoczynku
            </h2>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {[
                { n: "01", t: "Wybierz domek", d: "Filtruj po regionie, cenie i udogodnieniach. Sprawdź kalendarz dostępności na żywo." },
                { n: "02", t: "Zarezerwuj termin", d: "Podaj daty i liczbę gości. Od razu widzisz pełną cenę z podatkami i opłatami." },
                { n: "03", t: "Zapłać wygodnie", d: "BLIK, szybki przelew online lub karta. Całą kwotę pobytu opłacasz bezpiecznie przy rezerwacji." },
              ].map((step) => (
                <div key={step.n}>
                  <span className="display text-4xl text-wood-500">{step.n}</span>
                  <h3 className="mt-4 text-xl text-sand-50">{step.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-sand-200/80">{step.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

      </div>
    </>
  );
}
