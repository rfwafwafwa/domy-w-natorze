import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import {
  amenities as amenitiesTable,
  pricingRules,
  properties,
  propertyAmenities,
  propertyImages,
  reviews,
} from "@/db/schema";
import { PAYMENT_METHOD_SEED } from "@/lib/payments";
import { paymentMethods } from "@/db/schema";
import { ensureBookingInfrastructure } from "@/lib/bookings";

const P = (id: number) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=900&w=1400`;

export const AMENITY_SEED = [
  { key: "jacuzzi", label: "Jacuzzi", icon: "🛁", category: "wellness", isFilterable: true, sortOrder: 1 },
  { key: "sauna", label: "Sauna", icon: "🧖", category: "wellness", isFilterable: true, sortOrder: 2 },
  { key: "balia", label: "Balia z hydromasażem", icon: "🪵", category: "wellness", isFilterable: true, sortOrder: 3 },
  { key: "kominek", label: "Kominek", icon: "🔥", category: "wellness", isFilterable: true, sortOrder: 4 },
  { key: "widok_gory", label: "Widok na góry", icon: "⛰️", category: "view", isFilterable: true, sortOrder: 5 },
  { key: "widok_las", label: "Widok na las", icon: "🌲", category: "view", isFilterable: true, sortOrder: 6 },
  { key: "jezioro", label: "Blisko jeziora", icon: "🏞️", category: "view", isFilterable: true, sortOrder: 7 },
  { key: "taras", label: "Taras", icon: "🪑", category: "outdoor", isFilterable: true, sortOrder: 8 },
  { key: "grill", label: "Grill", icon: "🍖", category: "outdoor", isFilterable: true, sortOrder: 9 },
  { key: "parking", label: "Parking", icon: "🅿️", category: "outdoor", isFilterable: true, sortOrder: 10 },
  { key: "wifi", label: "Wi-Fi", icon: "📶", category: "comfort", isFilterable: true, sortOrder: 11 },
  { key: "klimatyzacja", label: "Klimatyzacja", icon: "❄️", category: "comfort", isFilterable: true, sortOrder: 12 },
  { key: "kuchnia", label: "W pełni wyposażona kuchnia", icon: "🍳", category: "comfort", isFilterable: false, sortOrder: 13 },
  { key: "pralka", label: "Pralka", icon: "🧺", category: "comfort", isFilterable: false, sortOrder: 14 },
  { key: "tv", label: "Telewizor", icon: "📺", category: "comfort", isFilterable: false, sortOrder: 15 },
  { key: "zwierzeta", label: "Akceptacja zwierząt", icon: "🐾", category: "family", isFilterable: true, sortOrder: 16 },
  { key: "rowery", label: "Rowery do dyspozycji", icon: "🚲", category: "family", isFilterable: false, sortOrder: 17 },
  { key: "lozeczko", label: "Łóżeczko dziecięce", icon: "🧸", category: "family", isFilterable: false, sortOrder: 18 },
];

type SeedProperty = {
  slug: string;
  name: string;
  locationName: string;
  region: string;
  voivodeship: string;
  addressPrivate: string;
  lat: number;
  lng: number;
  pricePerNight: number;
  weekendPrice: number;
  maxGuests: number;
  bedrooms: number;
  bathrooms: number;
  minNights: number;
  description: string;
  rules: string;
  petsAllowed: boolean;
  isFeatured?: boolean;
  isRomantic?: boolean;
  ratingAvg: number;
  ratingCount: number;
  bookingsCount: number;
  amenities: string[];
  images: number[];
  weekendRule?: boolean;
  seasonal?: { name: string; from: string; to: string; price: number }[];
};

const SEED_PROPERTIES: SeedProperty[] = [
  {
    slug: "lesna-przystan",
    name: "Leśna Przystań",
    locationName: "Wetlina",
    region: "Bieszczady",
    voivodeship: "podkarpackie",
    addressPrivate: "ul. Leśna 4, 38-608 Wetlina",
    lat: 49.1473,
    lng: 22.5042,
    pricePerNight: 69000,
    weekendPrice: 79000,
    maxGuests: 4,
    bedrooms: 2,
    bathrooms: 1,
    minNights: 2,
    description:
      "Całoroczny dom w samym sercu Bieszczadów, otoczony starodrzewem i ciszą, której nie znajdziesz nigdzie indziej. Wielkie przeszklenia od podłogi do sufitu zapraszają las do wnętrza, a prywatne jacuzzi na tarasie pozwala patrzeć w gwiazdy po zmroku. Do szlaku na Połoninę Wetlińską jest 15 minut spacerem.",
    rules: "Cisza nocna 22:00–7:00. Zakaz palenia w domku. Zwierzęta po zgłoszeniu (opłata 80 zł/pobyt).",
    petsAllowed: true,
    isFeatured: true,
    ratingAvg: 4.9,
    ratingCount: 34,
    bookingsCount: 41,
    amenities: ["jacuzzi", "kominek", "taras", "widok_las", "wifi", "grill", "parking", "zwierzeta", "kuchnia"],
    images: [9211814, 17502001, 7119047],
    seasonal: [{ name: "Wakacje 2026", from: "2026-06-20", to: "2026-09-01", price: 89000 }],
  },
  {
    slug: "dom-na-zboczu",
    name: "Dom na Zboczu",
    locationName: "Zakopane",
    region: "Tatry",
    voivodeship: "małopolskie",
    addressPrivate: "ul. Krzeptówki 27a, 34-500 Zakopane",
    lat: 49.2992,
    lng: 19.9496,
    pricePerNight: 89000,
    weekendPrice: 109000,
    maxGuests: 6,
    bedrooms: 3,
    bathrooms: 2,
    minNights: 2,
    description:
      "Nowoczesny dom na stoku z widokiem na Giewont z każdego okna. Sauna fińska, kominek i taras z leżakami tworzą prywatną strefę wellness po dniu na szlaku. Kuchnia z wyspą i jadalnia dla sześciu osób sprawiają, że to idealne miejsce na rodzinny wyjazd.",
    rules: "Zameldowanie od 15:00, wymeldowanie do 11:00. Bez imprez i wieczorów panieńskich.",
    petsAllowed: false,
    isFeatured: true,
    ratingAvg: 4.8,
    ratingCount: 51,
    bookingsCount: 56,
    amenities: ["sauna", "kominek", "widok_gory", "taras", "wifi", "parking", "klimatyzacja", "kuchnia", "tv"],
    images: [35264654, 5709188, 38183825],
    seasonal: [
      { name: "Sylwester 2026", from: "2026-12-27", to: "2027-01-03", price: 159000 },
      { name: "Ferie 2027", from: "2027-01-15", to: "2027-03-01", price: 119000 },
    ],
  },
  {
    slug: "czarny-domek-w-gorach",
    name: "Czarny Domek w Górach",
    locationName: "Szczyrk",
    region: "Beskidy",
    voivodeship: "śląskie",
    addressPrivate: "ul. Beskidzka 88, 43-370 Szczyrk",
    lat: 49.7172,
    lng: 19.0312,
    pricePerNight: 75000,
    weekendPrice: 89000,
    maxGuests: 6,
    bedrooms: 2,
    bathrooms: 2,
    minNights: 2,
    description:
      "Antracytowa bryła zawieszona nad doliną Żylicy, z panoramicznym tarasem i jacuzzi pod dachem. Zimą stąd 6 minut do wyciągu, latem 10 minut do tras rowerowych. Wnętrze w stylu skandynawskim – dużo drewna, wełny i naturalnych tkanin.",
    rules: "Minimalny pobyt w sezonie zimowym: 3 noce. Zwierzęta nie są akceptowane.",
    petsAllowed: false,
    ratingAvg: 4.7,
    ratingCount: 28,
    bookingsCount: 33,
    amenities: ["jacuzzi", "kominek", "widok_gory", "taras", "wifi", "parking", "kuchnia"],
    images: [6367164, 19737856, 26859068],
    weekendRule: true,
  },
  {
    slug: "balia-pod-swierkami",
    name: "Balia pod Świerkami",
    locationName: "Karpacz",
    region: "Karkonosze",
    voivodeship: "dolnośląskie",
    addressPrivate: "ul. Sosnowa 12, 58-540 Karpacz",
    lat: 50.7767,
    lng: 15.7599,
    pricePerNight: 62000,
    weekendPrice: 72000,
    maxGuests: 4,
    bedrooms: 1,
    bathrooms: 1,
    minNights: 2,
    description:
      "Kameralny domek dla dwojga lub rodziny z jednym dzieckiem, z drewnianą balią z hydromasażem ustawioną na skraju świerkowego lasu. Wieczorem zapalasz kominek, włączasz lampki na tarasie i masz Karkonosze tylko dla siebie.",
    rules: "Obiekt dla maksymalnie 4 osób. Późne wymeldowanie po uzgodnieniu.",
    petsAllowed: true,
    isRomantic: true,
    ratingAvg: 4.9,
    ratingCount: 47,
    bookingsCount: 49,
    amenities: ["balia", "kominek", "widok_gory", "taras", "wifi", "parking", "zwierzeta", "kuchnia"],
    images: [4828035, 4828046, 24807141],
  },
  {
    slug: "jeziorna-chatka",
    name: "Jeziorna Chatka",
    locationName: "Mikołajki",
    region: "Mazury",
    voivodeship: "warmińsko-mazurskie",
    addressPrivate: "ul. Brzozowa 3, 11-730 Mikołajki",
    lat: 53.802,
    lng: 21.5739,
    pricePerNight: 72000,
    weekendPrice: 84000,
    maxGuests: 6,
    bedrooms: 2,
    bathrooms: 2,
    minNights: 3,
    description:
      "Domek 40 metrów od brzegu jeziora, z własnym pomostem i kajakami w cenie. Rano kawa na tarasie z widokiem na mgłę nad wodą, wieczorem sauna i grill. Idealna baza do żeglowania po Wielkich Jeziorach Mazurskich.",
    rules: "Minimalny pobyt: 3 noce. Kajaki i rowery wodne dostępne bezpłatnie.",
    petsAllowed: true,
    isFeatured: true,
    ratingAvg: 4.8,
    ratingCount: 39,
    bookingsCount: 44,
    amenities: ["jezioro", "sauna", "taras", "grill", "parking", "wifi", "zwierzeta", "kuchnia", "rowery"],
    images: [17158686, 8844605, 7163655],
    seasonal: [{ name: "Wakacje 2026", from: "2026-06-27", to: "2026-08-31", price: 92000 }],
  },
  {
    slug: "saunowy-dom-kaszuby",
    name: "Saunowy Dom Kaszuby",
    locationName: "Chmielno",
    region: "Kaszuby",
    voivodeship: "pomorskie",
    addressPrivate: "ul. Jeziorna 9, 83-333 Chmielno",
    lat: 54.3025,
    lng: 18.0968,
    pricePerNight: 58000,
    weekendPrice: 68000,
    maxGuests: 5,
    bedrooms: 2,
    bathrooms: 1,
    minNights: 2,
    description:
      "Drewniany dom na Kaszubach z prywatną sauną na tarasie i widokiem na Jezioro Kłodno. W środku kominek, antresola z materacami dla dzieci i w pełni wyposażona kuchnia. Latem rowery, zimą cisza i gorąca herbata.",
    rules: "Cisza nocna od 22:00. Dojazd utwardzoną drogą, parking na 2 auta.",
    petsAllowed: false,
    ratingAvg: 4.6,
    ratingCount: 22,
    bookingsCount: 26,
    amenities: ["sauna", "balia", "kominek", "jezioro", "wifi", "parking", "kuchnia", "rowery"],
    images: [38183825, 26859068, 18648242],
  },
  {
    slug: "romantyczna-stodola",
    name: "Romantyczna Stodoła",
    locationName: "Kazimierz Dolny",
    region: "Małopolski Przełom Wisły",
    voivodeship: "lubelskie",
    addressPrivate: "ul. Wąwozowa 6, 24-120 Kazimierz Dolny",
    lat: 51.3207,
    lng: 21.9552,
    pricePerNight: 54000,
    weekendPrice: 64000,
    maxGuests: 2,
    bedrooms: 1,
    bathrooms: 1,
    minNights: 2,
    description:
      "Stodola przerobiona na romantyczny apartament z wanną wolnostojącą przy oknie i kominkiem. Antresola z łóżkiem, cegła, len i zapach lawendy. 5 minut spacerem do Rynku i wąwozów lessowych.",
    rules: "Obiekt tylko dla 2 osób. Idealny na rocznicę i weekend we dwoje.",
    petsAllowed: false,
    isRomantic: true,
    ratingAvg: 4.9,
    ratingCount: 31,
    bookingsCount: 37,
    amenities: ["kominek", "taras", "klimatyzacja", "wifi", "kuchnia", "tv"],
    images: [36393357, 11669598, 7119047],
  },
  {
    slug: "szklany-dom-w-puszczy",
    name: "Szklany Dom w Puszczy",
    locationName: "Białowieża",
    region: "Puszcza Białowieska",
    voivodeship: "podlaskie",
    addressPrivate: "ul. Czerlona 21, 17-230 Białowieża",
    lat: 52.7006,
    lng: 23.8447,
    pricePerNight: 98000,
    weekendPrice: 115000,
    maxGuests: 4,
    bedrooms: 2,
    bathrooms: 2,
    minNights: 2,
    description:
      "Szklany dom w środku Puszczy Białowieskiej – architektoniczna perła z widokiem na żubrowisko. Rano budzi Cię światło i dźwięk lasu, wieczorem jacuzzi pod gwiazdami. Dla tych, którzy chcą naprawdę zniknąć z mapy.",
    rules: "Bezpieczeństwo: nie wolno karmić dzikich zwierząt. Minimalny pobyt 2 noce.",
    petsAllowed: false,
    isFeatured: true,
    ratingAvg: 5,
    ratingCount: 18,
    bookingsCount: 22,
    amenities: ["jacuzzi", "kominek", "widok_las", "taras", "wifi", "klimatyzacja", "parking", "kuchnia"],
    images: [19909598, 9211814, 17502001],
    seasonal: [{ name: "Wiosna w Puszczy", from: "2026-04-01", to: "2026-06-15", price: 118000 }],
  },
  {
    slug: "mazurski-brzeg",
    name: "Mazurski Brzeg",
    locationName: "Ruciane-Nida",
    region: "Mazury",
    voivodeship: "warmińsko-mazurskie",
    addressPrivate: "ul. Portowa 2, 12-220 Ruciane-Nida",
    lat: 53.6446,
    lng: 21.5421,
    pricePerNight: 66000,
    weekendPrice: 78000,
    maxGuests: 5,
    bedrooms: 2,
    bathrooms: 1,
    minNights: 2,
    description:
      "Domek z prywatnym pomostem nad jeziorem Nidzkim i balią z hydromasażem na tarasie. Wieczory z widokiem na zachód słońca nad wodą, poranki z kawą na pomoście. Kajak w cenie.",
    rules: "Minimalny pobyt 2 noce. Pomost wspólny tylko dla gości domku.",
    petsAllowed: true,
    ratingAvg: 4.7,
    ratingCount: 26,
    bookingsCount: 30,
    amenities: ["balia", "jezioro", "taras", "grill", "parking", "wifi", "zwierzeta", "kuchnia"],
    images: [19737856, 17158686, 5709188],
  },
  {
    slug: "gorska-kryjowka",
    name: "Górska Kryjówka",
    locationName: "Wisła",
    region: "Beskidy",
    voivodeship: "śląskie",
    addressPrivate: "ul. Malinka 44, 43-460 Wisła",
    lat: 49.6553,
    lng: 18.8581,
    pricePerNight: 61000,
    weekendPrice: 71000,
    maxGuests: 4,
    bedrooms: 2,
    bathrooms: 1,
    minNights: 2,
    description:
      "Domek na zboczu z widokiem na Beskid Śląski, jacuzzi na tarasie i kominkiem w salonie. Zimą 8 minut od stoku, latem 15 minut od centrum Wisły. W środku ciepłe, minimalistyczne wnętrze z drewnem i czernią.",
    rules: "Zwierzęta po zgłoszeniu. Cisza nocna 22:00–7:00.",
    petsAllowed: true,
    ratingAvg: 4.6,
    ratingCount: 20,
    bookingsCount: 24,
    amenities: ["jacuzzi", "kominek", "widok_gory", "taras", "wifi", "parking", "kuchnia", "zwierzeta"],
    images: [19737863, 6367164, 11669598],
  },
  {
    slug: "domek-nad-solina",
    name: "Domek nad Soliną",
    locationName: "Solina",
    region: "Bieszczady",
    voivodeship: "podkarpackie",
    addressPrivate: "ul. Jeziorna 15, 38-610 Solina",
    lat: 49.3866,
    lng: 22.4637,
    pricePerNight: 63000,
    weekendPrice: 75000,
    maxGuests: 6,
    bedrooms: 2,
    bathrooms: 1,
    minNights: 3,
    description:
      "Dom z tarasem wiszącym nad Zalewem Solińskim, z widokiem na tamę i bieszczadzkie połoniny. Jacuzzi na zewnątrz, grill i rowery w cenie. 10 minut do przystani i wodnych atrakcji.",
    rules: "Minimalny pobyt 3 noce w sezonie. Parking na 2 samochody.",
    petsAllowed: false,
    ratingAvg: 4.8,
    ratingCount: 29,
    bookingsCount: 31,
    amenities: ["jacuzzi", "jezioro", "taras", "grill", "parking", "wifi", "kuchnia", "rowery"],
    images: [8844605, 18648242, 4828035],
  },
  {
    slug: "lesny-azyl",
    name: "Leśny Azyl",
    locationName: "Tuchola",
    region: "Bory Tucholskie",
    voivodeship: "kujawsko-pomorskie",
    addressPrivate: "ul. Sosnowa 7, 89-500 Tuchola",
    lat: 53.5873,
    lng: 17.8585,
    pricePerNight: 48000,
    weekendPrice: 56000,
    maxGuests: 4,
    bedrooms: 2,
    bathrooms: 1,
    minNights: 2,
    description:
      "Domek w środku Borów Tucholskich, w otulinie Parku Narodowego. Duży taras z widokiem na sosnowy las, kominek i prywatna sauna. Cisza, rowery i jeziora w promieniu 2 kilometrów.",
    rules: "Obiekt w lesie – zakaz palenia ognisk poza miejscem do tego wyznaczonym.",
    petsAllowed: true,
    ratingAvg: 4.5,
    ratingCount: 17,
    bookingsCount: 19,
    amenities: ["sauna", "kominek", "widok_las", "taras", "grill", "parking", "wifi", "zwierzeta", "kuchnia"],
    images: [7163655, 4828046, 24807141],
  },
];

const REVIEW_SEED = [
  { author: "Anna K.", rating: 5, content: "Cisza, zapach lasu i jacuzzi wieczorem – wróciliśmy naładowani. Domek dokładnie taki jak na zdjęciach." },
  { author: "Michał W.", rating: 5, content: "Kontakt z właścicielem wzorowy, zameldowanie bezproblemowe. Jedno z najpiękniejszych miejsc, w jakich byliśmy." },
  { author: "Karolina i Piotr", rating: 5, content: "Wnętrze urządzone z ogromnym smakiem, wszystko czyste i pachnące. Na pewno wrócimy." },
  { author: "Tomasz B.", rating: 4, content: "Świetna lokalizacja i widoki. Jedyny minus – dojazd wąską drogą, lepiej przyjechać przed zmrokiem." },
  { author: "Ewa M.", rating: 5, content: "Spędziliśmy tu rocznicę. Świece, kominek i wino na tarasie – nie trzeba było niczego więcej." },
  { author: "Jakub S.", rating: 5, content: "Sauna po górskim szlaku to strzał w dziesiątkę. Obsługa platformy bardzo pomocna przy rezerwacji." },
];

let seeding = false;

/** Idempotentne wypełnienie bazy danymi startowymi. */
export async function ensureSeeded(): Promise<void> {
  if (seeding) return;
  seeding = true;
  const client = await pool.connect();
  try {
    const lock = await client.query<{ locked: boolean }>("select pg_try_advisory_lock(918273) as locked");
    if (!lock.rows[0]?.locked) return;

    await ensureBookingInfrastructure();

    // udogodnienia
    for (const amenity of AMENITY_SEED) {
      await db.insert(amenitiesTable).values(amenity).onConflictDoNothing();
    }
    for (const method of PAYMENT_METHOD_SEED) {
      await db.insert(paymentMethods).values(method).onConflictDoNothing();
    }

    const countRes = await db.execute<{ c: number }>(sql`select count(*)::int as c from properties`);
    if (Number(countRes.rows[0]?.c ?? 0) > 0) return;

    const amenityRows = await db.select().from(amenitiesTable);
    const amenityIdByKey = new Map(amenityRows.map((a) => [a.key, a.id]));

    for (const [index, seed] of SEED_PROPERTIES.entries()) {
      const inserted = await db
        .insert(properties)
        .values({
          slug: seed.slug,
          name: seed.name,
          shortDescription: seed.description.slice(0, 170),
          description: seed.description,
          locationName: seed.locationName,
          region: seed.region,
          voivodeship: seed.voivodeship,
          addressPrivate: seed.addressPrivate,
          lat: seed.lat,
          lng: seed.lng,
          pricePerNight: seed.pricePerNight,
          weekendPrice: seed.weekendPrice,
          maxGuests: seed.maxGuests,
          bedrooms: seed.bedrooms,
          bathrooms: seed.bathrooms,
          minNights: seed.minNights,
          petsAllowed: seed.petsAllowed,
          petFee: seed.petsAllowed ? 8000 : 0,
          cleaningFee: 15000,
          rules: seed.rules,
          status: "published",
          isFeatured: Boolean(seed.isFeatured),
          isRomantic: Boolean(seed.isRomantic),
          ratingAvg: seed.ratingAvg,
          ratingCount: seed.ratingCount,
          bookingsCount: seed.bookingsCount,
          views: 200 + Math.floor(Math.random() * 600),
          commissionRate: 12,
        })
        .returning();
      const property = inserted[0]!;

      const amenityIds = seed.amenities
        .map((key) => amenityIdByKey.get(key))
        .filter((id): id is number => typeof id === "number");
      if (amenityIds.length > 0) {
        await db
          .insert(propertyAmenities)
          .values(amenityIds.map((amenityId) => ({ propertyId: property.id, amenityId })))
          .onConflictDoNothing();
      }

      for (const [imgIndex, photoId] of seed.images.entries()) {
        await db.insert(propertyImages).values({
          propertyId: property.id,
          url: P(photoId),
          alt: `${seed.name} – ${seed.locationName}`,
          sortOrder: imgIndex,
        });
      }

      if (seed.weekendRule) {
        await db.insert(pricingRules).values({
          propertyId: property.id,
          name: "Weekend (pt–sob)",
          type: "weekend",
          weekdayFrom: 5,
          weekdayTo: 6,
          pricePerNight: seed.weekendPrice,
          priority: 5,
          isActive: true,
        });
      }
      for (const rule of seed.seasonal ?? []) {
        await db.insert(pricingRules).values({
          propertyId: property.id,
          name: rule.name,
          type: "seasonal",
          dateFrom: rule.from,
          dateTo: rule.to,
          pricePerNight: rule.price,
          priority: 10,
          isActive: true,
        });
      }

      // opinie
      const reviewCount = 2 + (index % 2);
      for (let i = 0; i < reviewCount; i += 1) {
        const review = REVIEW_SEED[(index + i) % REVIEW_SEED.length]!;
        await db.insert(reviews).values({
          propertyId: property.id,
          authorName: review.author,
          rating: review.rating,
          content: review.content,
          status: "published",
        });
      }
    }
  } catch (error) {
    console.error("[seed] failed", error);
  } finally {
    try {
      await client.query("select pg_advisory_unlock(918273)");
    } catch {
      /* ignore */
    }
    client.release();
    seeding = false;
  }
}
