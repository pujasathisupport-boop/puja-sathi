import { db } from "@/db";
import { blockedSlots, bookings, brahmins, customers, pujaPackages, pujas, timeSlots, statusHistory, emailLogs } from "@/db/schema";
import { and, eq, ne, or, isNull, sql } from "drizzle-orm";
import { randomBytes } from "crypto";
import { z } from "zod";
import { lockSlot } from "@/lib/security";

export const phoneNumber = (s: string) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
export const bookingSchema = z.object({
  pujaId: z.coerce.number().int().positive(), packageId: z.coerce.number().int().positive(), brahminId: z.coerce.number().int().positive().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slotId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(100), phone: z.string().transform(phoneNumber).pipe(z.string().regex(/^\d{10}$/)),
  whatsapp: z.string().max(20).transform(phoneNumber).refine(v => !v || /^\d{10}$/.test(v), "Enter a valid WhatsApp number"),
  email: z.string().trim().email().max(200), address: z.string().trim().min(8).max(500), city: z.string().trim().min(2).max(100),
  pin: z.string().regex(/^\d{6}$/), participants: z.coerce.number().int().min(1).max(100), instructions: z.string().max(1000).default(""),
  website: z.string().max(0).optional(), turnstileToken: z.string().optional(), requestKey: z.string().uuid(),
});
export type BookingInput = z.infer<typeof bookingSchema>;
export async function getBookingByReference(reference: string) {
  const [row] = await db.select({ booking: bookings, customer: customers }).from(bookings).innerJoin(customers, eq(bookings.customerId, customers.id)).where(eq(bookings.reference, reference.toUpperCase())).limit(1);
  return row || null;
}
export async function getBookingById(id: number) {
  const [row] = await db.select({ booking: bookings, customer: customers }).from(bookings).innerJoin(customers, eq(bookings.customerId, customers.id)).where(eq(bookings.id, id)).limit(1);
  return row || null;
}
export type BookingDetails = NonNullable<Awaited<ReturnType<typeof getBookingById>>>;
export async function availability(date: string, brahminId?: number) {
  const [slots, reserved, blocks] = await Promise.all([
    db.select().from(timeSlots).where(eq(timeSlots.active, true)),
    db.select().from(bookings).where(and(eq(bookings.bookingDate, date), ne(bookings.status, "Cancelled"))),
    db.select().from(blockedSlots).where(eq(blockedSlots.date, date)),
  ]);
  return slots.map(slot => {
    const matching = reserved.filter(b => b.slotId === slot.id);
    const blocked = blocks.some(b => (!b.slotId || b.slotId === slot.id) && (!b.brahminId || b.brahminId === brahminId));
    const priestBusy = !!brahminId && matching.some(b => b.brahminId === brahminId);
    return { id: slot.id, label: slot.label, available: !blocked && !priestBusy && matching.length < slot.capacity, remaining: Math.max(0, slot.capacity - matching.length) };
  });
}
export async function createBooking(input: BookingInput) {
  const date = new Date(`${input.date}T00:00:00Z`);
  const today = new Date().toISOString().slice(0, 10);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== input.date || input.date < today || input.date > new Date(Date.now() + 366 * 86400000).toISOString().slice(0, 10)) throw new Error("Please select a valid date within the next year.");
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`request:${input.requestKey}`}))`);
    const [prior] = await tx.select({ booking: bookings, customer: customers }).from(bookings).innerJoin(customers, eq(bookings.customerId, customers.id)).where(eq(bookings.requestKey, input.requestKey)).limit(1);
    if (prior) return prior;
    await lockSlot(tx, input.date, input.slotId);
    const [puja] = await tx.select().from(pujas).where(and(eq(pujas.id, input.pujaId), eq(pujas.active, true)));
    const [pkg] = await tx.select().from(pujaPackages).where(and(eq(pujaPackages.id, input.packageId), eq(pujaPackages.pujaId, input.pujaId), eq(pujaPackages.active, true)));
    const [slot] = await tx.select().from(timeSlots).where(and(eq(timeSlots.id, input.slotId), eq(timeSlots.active, true)));
    if (!puja || !pkg || !slot) throw new Error("This puja, package or time slot is no longer available.");
    let priest: typeof brahmins.$inferSelect | undefined;
    if (input.brahminId) {
      [priest] = await tx.select().from(brahmins).where(and(eq(brahmins.id, input.brahminId), eq(brahmins.active, true), eq(brahmins.available, true)));
      if (!priest) throw new Error("This Brahmin is no longer available.");
    }
    const reserved = await tx.select().from(bookings).where(and(eq(bookings.bookingDate, input.date), eq(bookings.slotId, input.slotId), ne(bookings.status, "Cancelled")));
    if (reserved.length >= slot.capacity || (priest && reserved.some(b => b.brahminId === priest!.id))) throw new Error("This time slot is no longer available. Please select another.");
    const blocks = await tx.select().from(blockedSlots).where(and(eq(blockedSlots.date, input.date), or(isNull(blockedSlots.slotId), eq(blockedSlots.slotId, input.slotId))));
    if (blocks.some(b => !b.brahminId || b.brahminId === input.brahminId)) throw new Error("This time slot is unavailable. Please select another.");
    const [customer] = await tx.insert(customers).values({ name: input.name, phone: input.phone, whatsapp: input.whatsapp || input.phone, email: input.email.toLowerCase(), address: input.address, city: input.city, pin: input.pin }).returning();
    const reference = `PS-${randomBytes(5).toString("hex").toUpperCase()}`;
    const [booking] = await tx.insert(bookings).values({ reference, requestKey: input.requestKey, customerId: customer.id, pujaId: puja.id, packageId: pkg.id, brahminId: priest?.id || null, slotId: slot.id, pujaName: puja.name, packageName: pkg.name, packageInclusions: pkg.inclusions, price: pkg.price, brahminName: priest?.name || "Assign by Puja Sathi", bookingDate: input.date, slotLabel: slot.label, participants: input.participants, instructions: input.instructions }).returning();
    await tx.insert(statusHistory).values({ bookingId: booking.id, status: "New", note: "Booking submitted" });
    await tx.insert(emailLogs).values([{ bookingId: booking.id, type: "admin", recipient: "pujasathisupport@gmail.com" }, { bookingId: booking.id, type: "customer", recipient: customer.email }]);
    return { booking, customer };
  });
}
