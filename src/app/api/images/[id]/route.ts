import { eq } from "drizzle-orm";
import { db } from "@/db";
import { propertyImages } from "@/db/schema";

export const dynamic = "force-dynamic";

/** Serwuje zdjęcia wgrane przez Telegram (binaria trzymane w bazie). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("not found", { status: 404 });

  const rows = await db.select().from(propertyImages).where(eq(propertyImages.id, id)).limit(1);
  const image = rows[0];
  if (!image) return new Response("not found", { status: 404 });

  if (image.url) return Response.redirect(image.url, 302);
  if (!image.data) return new Response("not found", { status: 404 });

  const buffer = Buffer.from(image.data, "base64");
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": image.contentType ?? "image/jpeg",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
