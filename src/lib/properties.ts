import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  amenities as amenitiesTable,
  bookings,
  availability,
  pricingRules,
  properties,
  propertyAmenities,
  propertyImages,
  reviews,
} from "@/db/schema";

export type PropertyCard = {
  id: string;
  slug: string;
  name: string;
  shortDescription: string | null;
  locationName: string;
  region: string | null;
  voivodeship: string | null;
  lat: number | null;
  lng: number | null;
  pricePerNight: number;
  weekendPrice: number | null;
  maxGuests: number;
  bedrooms: number;
  bathrooms: number;
  ratingAvg: number;
  ratingCount: number;
  isFeatured: boolean;
  isRomantic: boolean;
  status: string;
  image: string | null;
  images: string[];
  amenityKeys: string[];
  createdAt: Date;
};

export type PropertyFilters = {
  q?: string;
  voivodeship?: string;
  locality?: string;
  region?: string;
  minPrice?: number;
  maxPrice?: number;
  guests?: number;
  amenities?: string[];
  checkIn?: string;
  checkOut?: string;
  sort?: "popular" | "cheapest" | "expensive" | "rating" | "newest";
  limit?: number;
  offset?: number;
  featured?: boolean;
  romantic?: boolean;
  includeHidden?: boolean;
};

export function imageUrl(image: { id: string; url: string | null }): string {
  if (image.url) return image.url;
  return `/api/images/${image.id}`;
}

async function decorate(rows: (typeof properties.$inferSelect)[]): Promise<PropertyCard[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [imgs, amens] = await Promise.all([
    db
      .select({
        id: propertyImages.id,
        propertyId: propertyImages.propertyId,
        url: propertyImages.url,
        sortOrder: propertyImages.sortOrder,
      })
      .from(propertyImages)
      .where(inArray(propertyImages.propertyId, ids))
      .orderBy(asc(propertyImages.sortOrder)),
    db
      .select({ propertyId: propertyAmenities.propertyId, key: amenitiesTable.key })
      .from(propertyAmenities)
      .innerJoin(amenitiesTable, eq(amenitiesTable.id, propertyAmenities.amenityId))
      .where(inArray(propertyAmenities.propertyId, ids)),
  ]);

  const imgMap = new Map<string, string[]>();
  for (const img of imgs) {
    const list = imgMap.get(img.propertyId) ?? [];
    list.push(imageUrl(img));
    imgMap.set(img.propertyId, list);
  }
  const amenMap = new Map<string, string[]>();
  for (const a of amens) {
    const list = amenMap.get(a.propertyId) ?? [];
    list.push(a.key);
    amenMap.set(a.propertyId, list);
  }

  return rows.map((r) => {
    const images = imgMap.get(r.id) ?? [];
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      shortDescription: r.shortDescription,
      locationName: r.locationName,
      region: r.region,
      voivodeship: r.voivodeship,
      lat: r.lat,
      lng: r.lng,
      pricePerNight: r.pricePerNight,
      weekendPrice: r.weekendPrice,
      maxGuests: r.maxGuests,
      bedrooms: r.bedrooms,
      bathrooms: r.bathrooms,
      ratingAvg: Number(r.ratingAvg ?? 0),
      ratingCount: r.ratingCount,
      isFeatured: r.isFeatured,
      isRomantic: r.isRomantic,
      status: r.status,
      image: images[0] ?? null,
      images,
      amenityKeys: amenMap.get(r.id) ?? [],
      createdAt: r.createdAt,
    };
  });
}

function buildConditions(filters: PropertyFilters): SQL[] {
  const conditions: SQL[] = [];

  if (!filters.includeHidden) {
    conditions.push(sql`${properties.status} = 'published'`);
  }
  if (filters.q) {
    const like = `%${filters.q}%`;
    const cond = or(
      ilike(properties.name, like),
      ilike(properties.locationName, like),
      ilike(properties.region, like),
      ilike(properties.voivodeship, like),
      ilike(properties.description, like),
    );
    if (cond) conditions.push(cond);
  }
  if (filters.voivodeship) conditions.push(eq(properties.voivodeship, filters.voivodeship));
  if (filters.locality) conditions.push(ilike(properties.locationName, `%${filters.locality}%`));
  if (filters.region) conditions.push(ilike(properties.region, `%${filters.region}%`));
  if (filters.minPrice) conditions.push(gte(properties.pricePerNight, filters.minPrice));
  if (filters.maxPrice) conditions.push(lte(properties.pricePerNight, filters.maxPrice));
  if (filters.guests) conditions.push(gte(properties.maxGuests, filters.guests));
  if (filters.featured) conditions.push(eq(properties.isFeatured, true));
  if (filters.romantic) conditions.push(eq(properties.isRomantic, true));

  for (const key of filters.amenities ?? []) {
    conditions.push(
      sql`exists (select 1 from property_amenities pa join amenities a on a.id = pa.amenity_id where pa.property_id = ${properties.id} and a.key = ${key})`,
    );
  }

  if (filters.checkIn && filters.checkOut) {
    conditions.push(sql`not exists (
      select 1 from bookings b
      where b.property_id = ${properties.id}
        and b.status in ('pending','confirmed')
        and b.check_in < ${filters.checkOut}::date
        and b.check_out > ${filters.checkIn}::date
    )`);
    conditions.push(sql`not exists (
      select 1 from availability av
      where av.property_id = ${properties.id}
        and av.status = 'blocked'
        and av.date >= ${filters.checkIn}::date
        and av.date < ${filters.checkOut}::date
    )`);
  }

  return conditions;
}

function orderBy(sort: PropertyFilters["sort"]) {
  switch (sort) {
    case "cheapest":
      return [asc(properties.pricePerNight)];
    case "expensive":
      return [desc(properties.pricePerNight)];
    case "rating":
      return [desc(properties.ratingAvg), desc(properties.ratingCount)];
    case "newest":
      return [desc(properties.createdAt)];
    default:
      return [desc(properties.isFeatured), desc(properties.bookingsCount), desc(properties.ratingAvg)];
  }
}

export async function listProperties(filters: PropertyFilters = {}): Promise<{
  items: PropertyCard[];
  total: number;
}> {
  const conditions = buildConditions(filters);
  const where = conditions.length ? and(...conditions) : undefined;
  const limit = Math.min(filters.limit ?? 24, 60);
  const offset = filters.offset ?? 0;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(properties)
      .where(where)
      .orderBy(...orderBy(filters.sort))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(properties).where(where),
  ]);

  return { items: await decorate(rows), total: countRows[0]?.count ?? 0 };
}

export async function getPropertyBySlug(slug: string) {
  const rows = await db.select().from(properties).where(eq(properties.slug, slug)).limit(1);
  const property = rows[0];
  if (!property) return null;

  const [images, propertyAmenityRows, rules, reviewRows] = await Promise.all([
    db
      .select()
      .from(propertyImages)
      .where(eq(propertyImages.propertyId, property.id))
      .orderBy(asc(propertyImages.sortOrder)),
    db
      .select({ key: amenitiesTable.key, label: amenitiesTable.label, icon: amenitiesTable.icon, category: amenitiesTable.category })
      .from(propertyAmenities)
      .innerJoin(amenitiesTable, eq(amenitiesTable.id, propertyAmenities.amenityId))
      .where(eq(propertyAmenities.propertyId, property.id)),
    db
      .select()
      .from(pricingRules)
      .where(eq(pricingRules.propertyId, property.id))
      .orderBy(desc(pricingRules.priority)),
    db
      .select()
      .from(reviews)
      .where(and(eq(reviews.propertyId, property.id), eq(reviews.status, "published")))
      .orderBy(desc(reviews.createdAt))
      .limit(30),
  ]);

  return {
    property,
    images: images.map((img) => ({
      id: img.id,
      src: imageUrl(img),
      alt: img.alt ?? property.name,
    })),
    amenities: propertyAmenityRows,
    rules,
    reviews: reviewRows,
  };
}

export type BlockedDay = { date: string; status: "blocked" | "booked"; price?: number | null };

/** Zajęte terminy: rezerwacje (pending + confirmed) oraz ręczne blokady. */
export async function getBlockedDays(propertyId: string, from: string, to: string): Promise<BlockedDay[]> {
  const [bookingRows, availabilityRows] = await Promise.all([
    db
      .select({ checkIn: bookings.checkIn, checkOut: bookings.checkOut, status: bookings.status })
      .from(bookings)
      .where(
        and(
          eq(bookings.propertyId, propertyId),
          inArray(bookings.status, ["pending", "confirmed"]),
          sql`${bookings.checkOut} > ${from}::date`,
          sql`${bookings.checkIn} < ${to}::date`,
        ),
      ),
    db
      .select({ date: availability.date, status: availability.status, priceOverride: availability.priceOverride })
      .from(availability)
      .where(
        and(eq(availability.propertyId, propertyId), gte(availability.date, from), lte(availability.date, to)),
      ),
  ]);

  const result = new Map<string, BlockedDay>();
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);

  for (const row of bookingRows) {
    let cursor = new Date(`${row.checkIn}T00:00:00Z`);
    const out = new Date(`${row.checkOut}T00:00:00Z`);
    let guard = 0;
    while (cursor < out && guard < 500) {
      const iso = cursor.toISOString().slice(0, 10);
      result.set(iso, { date: iso, status: "booked" });
      cursor = new Date(cursor.getTime() + 86400000);
      guard += 1;
    }
  }
  for (const row of availabilityRows) {
    if (row.status === "blocked") {
      result.set(row.date, { date: row.date, status: "blocked", price: row.priceOverride });
    }
  }

  // filtry okna czasowego
  return [...result.values()].filter((d) => {
    const t = new Date(`${d.date}T00:00:00Z`).getTime();
    return t >= start.getTime() && t <= end.getTime();
  });
}

export async function getPriceOverrides(propertyId: string, from: string, to: string) {
  const rows = await db
    .select({ date: availability.date, priceOverride: availability.priceOverride })
    .from(availability)
    .where(
      and(
        eq(availability.propertyId, propertyId),
        gte(availability.date, from),
        lte(availability.date, to),
        sql`${availability.priceOverride} is not null`,
      ),
    );
  const map: Record<string, number | null> = {};
  for (const row of rows) map[row.date] = row.priceOverride;
  return map;
}

export async function listAllAmenities() {
  return db.select().from(amenitiesTable).orderBy(asc(amenitiesTable.sortOrder));
}

export async function listVoivodeships(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ voivodeship: properties.voivodeship })
    .from(properties)
    .where(eq(properties.status, "published"));
  return rows
    .map((r) => r.voivodeship)
    .filter((v): v is string => Boolean(v))
    .sort((a, b) => a.localeCompare(b, "pl"));
}

/** Mapa: wszystkie opublikowane domki z pinezką. */
export async function listMapPins() {
  const { items } = await listProperties({ limit: 60, sort: "popular" });
  return items.filter((item) => item.lat !== null && item.lng !== null);
}
