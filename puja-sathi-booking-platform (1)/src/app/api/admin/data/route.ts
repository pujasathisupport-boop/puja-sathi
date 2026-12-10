import { db } from "@/db";
import { bookings, brahmins, customers, emailLogs, events, pujaPackages, pujas, settings, statusHistory, testimonials, timeSlots, blockedSlots } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getAdmin } from "@/lib/security";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!(await getAdmin())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const [bookingRows, priests, allPujas, packages, allEvents, slots, blocks, settingRows, reviews, logs, history] = await Promise.all([
    db.select({ booking: bookings, customer: customers }).from(bookings).innerJoin(customers, eq(bookings.customerId, customers.id)).orderBy(desc(bookings.createdAt)),
    db.select().from(brahmins), db.select().from(pujas), db.select().from(pujaPackages), db.select().from(events), db.select().from(timeSlots), db.select().from(blockedSlots), db.select().from(settings), db.select().from(testimonials), db.select().from(emailLogs), db.select().from(statusHistory).orderBy(desc(statusHistory.createdAt)),
  ]);
  return Response.json({ bookings: bookingRows, brahmins: priests, pujas: allPujas, packages, events: allEvents, slots, blocks, settings: settingRows, testimonials: reviews, emailLogs: logs, history }, { headers: { "Cache-Control": "private, no-store" } });
}
