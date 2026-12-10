import { db } from "@/db";
import { bookings, statusHistory } from "@/db/schema";
import { getBookingByReference, phoneNumber } from "@/lib/booking";
import { clientIp, rateLimit, sameOrigin } from "@/lib/security";
import { eq } from "drizzle-orm";
import { z } from "zod";
const schema = z.object({ reference: z.string().trim().regex(/^PS-[A-F0-9]{10}$/i), phone: z.string().transform(phoneNumber).pipe(z.string().regex(/^\d{10}$/)), action: z.enum(["lookup", "cancel"]).default("lookup") });
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await rateLimit(`lookup:${clientIp(req)}`, 20, 60))) return Response.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Enter a valid booking ID and registered mobile number." }, { status: 400 });
  const result = await getBookingByReference(parsed.data.reference);
  if (!result || result.customer.phone !== parsed.data.phone) return Response.json({ error: "We couldn’t find a booking with those details." }, { status: 404 });
  if (parsed.data.action === "cancel" && result.booking.status !== "Cancelled" && !result.booking.cancellationRequested) {
    await db.transaction(async tx => { await tx.update(bookings).set({ cancellationRequested: true, updatedAt: new Date() }).where(eq(bookings.id, result.booking.id)); await tx.insert(statusHistory).values({ bookingId: result.booking.id, status: result.booking.status, note: "Customer requested cancellation" }); });
    result.booking.cancellationRequested = true;
  }
  const b = result.booking;
  return Response.json({ booking: { reference: b.reference, pujaName: b.pujaName, packageName: b.packageName, brahminName: b.brahminName, date: b.bookingDate, slot: b.slotLabel, status: b.status, cancellationRequested: b.cancellationRequested } }, { headers: { "Cache-Control": "no-store" } });
}
