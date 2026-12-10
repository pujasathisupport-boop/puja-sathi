import { retryNotifications } from "@/lib/email";
import { timingSafeEqual } from "crypto";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || ""; const supplied = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!secret || !supplied || Buffer.byteLength(secret) !== Buffer.byteLength(supplied) || !timingSafeEqual(Buffer.from(secret), Buffer.from(supplied))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ attempted: await retryNotifications() });
}
