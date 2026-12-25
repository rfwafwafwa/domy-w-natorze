import type { MetadataRoute } from "next";
import { listProperties } from "@/lib/properties";

const siteUrl = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let properties: { slug: string; createdAt: Date }[] = [];
  try {
    const result = await listProperties({ limit: 60 });
    properties = result.items;
  } catch {
    properties = [];
  }

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/domki`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/regulamin`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/polityka-anulacji`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/polityka-prywatnosci`, changeFrequency: "yearly", priority: 0.3 },
  ];

  return [
    ...staticPages,
    ...properties.map((property) => ({
      url: `${siteUrl}/domki/${property.slug}`,
      lastModified: property.createdAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
