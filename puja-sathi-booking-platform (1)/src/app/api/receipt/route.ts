import { getBookingById, getBookingByReference, phoneNumber } from "@/lib/booking";
import { makeReceipt } from "@/lib/pdf";
import { clientIp, getAdmin, rateLimit, sameOrigin } from "@/lib/security";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await rateLimit(`receipt:${clientIp(req)}`, 30, 60))) return Response.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  let result = null;
  if (body.id && await getAdmin()) result = await getBookingById(Number(body.id));
  else if (typeof body.reference === "string" && typeof body.phone === "string" && /^PS-[A-F0-9]{10}$/i.test(body.reference)) {
    result = await getBookingByReference(body.reference);
    if (result?.customer.phone !== phoneNumber(body.phone)) result = null;
  }
  if (!result) return Response.json({ error: "We couldn’t find a booking with those details." }, { status: 404 });
  const pdf = await makeReceipt(result);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${result.booking.reference}-receipt.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
