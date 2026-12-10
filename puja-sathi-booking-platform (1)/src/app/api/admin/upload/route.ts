import { db } from "@/db";
import { media } from "@/db/schema";
import { getAdmin, sameOrigin } from "@/lib/security";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await getAdmin())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const form = await req.formData(); const file = form.get("file");
  if (!(file instanceof File) || file.size < 8 || file.size > 4 * 1024 * 1024) return Response.json({ error: "Choose an image smaller than 4 MB." }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const webp = bytes.subarray(0,4).toString() === "RIFF" && bytes.subarray(8,12).toString() === "WEBP";
  if (!jpeg && !png && !webp) return Response.json({ error: "Only genuine JPG, PNG and WebP images are supported." }, { status: 400 });
  const [saved] = await db.insert(media).values({ mime: jpeg ? "image/jpeg" : png ? "image/png" : "image/webp", data: bytes.toString("base64") }).returning({ id: media.id });
  return Response.json({ url: `/api/media/${saved.id}` });
}
