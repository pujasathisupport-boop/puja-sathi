import { db } from "@/db";
import { media } from "@/db/schema";
import { eq } from "drizzle-orm";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id); if (!Number.isSafeInteger(id) || id < 1) return new Response(null, { status: 404 });
  const [image] = await db.select().from(media).where(eq(media.id, id)).limit(1);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(image.data, "base64")), { headers: { "Content-Type": image.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
