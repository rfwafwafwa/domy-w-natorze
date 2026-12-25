import { listProperties } from "@/lib/properties";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const p = url.searchParams;
  const amenities = (p.get("amenities") ?? p.getAll("a").join(","))
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  const result = await listProperties({
    q: p.get("q") ?? undefined,
    voivodeship: p.get("voivodeship") ?? undefined,
    locality: p.get("locality") ?? undefined,
    region: p.get("region") ?? undefined,
    minPrice: p.get("minPrice") ? Number(p.get("minPrice")) : undefined,
    maxPrice: p.get("maxPrice") ? Number(p.get("maxPrice")) : undefined,
    guests: p.get("guests") ? Number(p.get("guests")) : undefined,
    checkIn: p.get("checkIn") ?? undefined,
    checkOut: p.get("checkOut") ?? undefined,
    amenities,
    sort: (p.get("sort") as never) ?? undefined,
    limit: p.get("limit") ? Number(p.get("limit")) : 24,
    offset: p.get("offset") ? Number(p.get("offset")) : 0,
  });

  return Response.json(result);
}
