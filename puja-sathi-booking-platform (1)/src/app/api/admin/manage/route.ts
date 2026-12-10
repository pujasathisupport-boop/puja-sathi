import { db } from "@/db";
import { blockedSlots, bookings, brahmins, customers, events, pujaPackages, pujas, settings, statusHistory, testimonials, timeSlots } from "@/db/schema";
import { and, eq, ne, or, isNull } from "drizzle-orm";
import { z } from "zod";
import { getAdmin, lockSlot, sameOrigin } from "@/lib/security";
import { retryNotifications } from "@/lib/email";
import { phoneNumber } from "@/lib/booking";

const text = (max = 1000) => z.string().trim().max(max);
const image = text(1000).refine(v => v.startsWith("/") || v.startsWith("https://"), "Use a local image or HTTPS URL.");
const bool = z.boolean(); const positive = z.coerce.number().int().positive();
const pujaSchema = z.object({ name: text(120).min(2), category: text(100).min(1), image, description: text(2000).min(1), benefits: text(2000), duration: text(100), samagri: text(2000), ritualDetails: text(2000), instructions: text(2000), startingPrice: z.coerce.number().int().min(0).max(10000000), active: bool, popular: bool });
const packageSchema = z.object({ pujaId: positive, type: z.enum(["puja_only", "complete"]), name: text(120).min(1), description: text(2000).min(1), inclusions: text(2000).min(1), price: z.coerce.number().int().min(0).max(10000000), active: bool });
const priestSchema = z.object({ name: text(120).min(2), image, experience: z.coerce.number().int().min(0).max(100), languages: text(300).min(1), specialisations: text(500).min(1), description: text(2000), qualifications: text(1000), location: text(300), available: bool, active: bool });
const eventSchema = z.object({ name: text(120).min(2), image, description: text(2000).min(1), eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), location: text(300), packageDetails: text(1000), availableSlots: text(300), information: text(2000), active: bool });
function slotRange(label: string): [number, number] | null {
  const m = label.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  const convert = (hour: string, minute: string, period: string) => { const h = Number(hour), min = Number(minute); return h < 1 || h > 12 || min > 59 ? -1 : (h % 12 + (period.toUpperCase() === "PM" ? 12 : 0)) * 60 + min; };
  const start = convert(m[1], m[2], m[3]), end = convert(m[4], m[5], m[6]);
  return start >= 0 && end > start ? [start, end] : null;
}
const slotSchema = z.object({ label: text(100).min(1).refine(v => !!slotRange(v), "Use a time range like 9:00 AM – 11:00 AM."), capacity: z.coerce.number().int().min(1).max(100), active: bool });
const blockSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slotId: positive.nullable(), brahminId: positive.nullable(), reason: text(300) });
const reviewSchema = z.object({ name: text(100).min(1), location: text(100), quote: text(1000).min(1), rating: z.coerce.number().int().min(1).max(5), active: bool });
const status = z.enum(["New", "Pending Confirmation", "Contacted", "Confirmed", "Payment Pending", "Paid", "Completed", "Cancelled"]);
const bookingEditSchema = z.object({ status, pujaId: positive, packageId: positive, brahminId: positive.nullable(), bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slotId: positive, participants: z.coerce.number().int().min(1).max(100), instructions: text(1000), internalNotes: text(2000), customer: z.object({ name: text(100).min(2), phone: text(20).transform(phoneNumber).pipe(z.string().regex(/^\d{10}$/)), whatsapp: text(20).transform(phoneNumber).refine(v => !v || /^\d{10}$/.test(v)), email: z.string().email().max(200), address: text(500).min(8), city: text(100).min(2), pin: z.string().regex(/^\d{6}$/) }) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await getAdmin())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json(); const { resource, action, data } = body; const id = Number(body.id);
    if (resource === "notifications" && action === "retry") return Response.json({ ok: true, attempted: await retryNotifications() });
    if (resource === "settings" && action === "save") {
      const values = z.record(z.string(), z.string().max(5000)).parse(data); const allowed = ["phone1", "phone2", "email", "whatsapp", "address", "bookingInstructions", "heroEyebrow", "heroImage", "terms", "privacy"];
      for (const [key, value] of Object.entries(values)) if (allowed.includes(key)) await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
      return Response.json({ ok: true });
    }
    if (action === "delete") {
      if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid record.");
      if (resource === "pujas") await db.delete(pujas).where(eq(pujas.id, id));
      else if (resource === "packages") await db.delete(pujaPackages).where(eq(pujaPackages.id, id));
      else if (resource === "brahmins") await db.delete(brahmins).where(eq(brahmins.id, id));
      else if (resource === "events") await db.delete(events).where(eq(events.id, id));
      else if (resource === "slots") await db.delete(timeSlots).where(eq(timeSlots.id, id));
      else if (resource === "blocks") await db.delete(blockedSlots).where(eq(blockedSlots.id, id));
      else if (resource === "testimonials") await db.delete(testimonials).where(eq(testimonials.id, id));
      else throw new Error("This record cannot be deleted.");
      return Response.json({ ok: true });
    }
    if (action !== "save") throw new Error("Invalid action.");
    if (resource === "bookings") {
      if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid booking.");
      const v = bookingEditSchema.parse(data);
      await db.transaction(async tx => {
        const [old] = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update");
        if (!old) throw new Error("Booking not found.");
        const [selectedPuja] = await tx.select().from(pujas).where(eq(pujas.id, v.pujaId));
        const [selectedPackage] = await tx.select().from(pujaPackages).where(and(eq(pujaPackages.id, v.packageId), eq(pujaPackages.pujaId, v.pujaId)));
        if (!selectedPuja || !selectedPackage || (!selectedPuja.active && v.pujaId !== old.pujaId) || (!selectedPackage.active && v.packageId !== old.packageId)) throw new Error("Puja or package is unavailable.");
        await lockSlot(tx, v.bookingDate, v.slotId);
        const [slot] = await tx.select().from(timeSlots).where(eq(timeSlots.id, v.slotId));
        if (!slot || (!slot.active && v.slotId !== old.slotId)) throw new Error("Time slot is unavailable.");
        let priest: typeof brahmins.$inferSelect | undefined;
        if (v.brahminId) { [priest] = await tx.select().from(brahmins).where(eq(brahmins.id, v.brahminId)); if (!priest || (!priest.active && v.brahminId !== old.brahminId)) throw new Error("Brahmin is unavailable."); }
        if (v.status !== "Cancelled") {
          const occupied = await tx.select().from(bookings).where(and(eq(bookings.bookingDate, v.bookingDate), eq(bookings.slotId, v.slotId), ne(bookings.status, "Cancelled"), ne(bookings.id, id)));
          const blocks = await tx.select().from(blockedSlots).where(and(eq(blockedSlots.date, v.bookingDate), or(isNull(blockedSlots.slotId), eq(blockedSlots.slotId, v.slotId))));
          if (occupied.length >= slot.capacity || (priest && occupied.some(b => b.brahminId === priest!.id)) || blocks.some(b => !b.brahminId || b.brahminId === v.brahminId)) throw new Error("This time slot or Brahmin is already booked or blocked.");
        }
        await tx.update(customers).set(v.customer).where(eq(customers.id, old.customerId));
        await tx.update(bookings).set({ status: v.status, pujaId: v.pujaId, packageId: v.packageId, pujaName: v.pujaId === old.pujaId ? old.pujaName : selectedPuja.name, packageName: v.packageId === old.packageId ? old.packageName : selectedPackage.name, packageInclusions: v.packageId === old.packageId ? old.packageInclusions : selectedPackage.inclusions, price: v.packageId === old.packageId ? old.price : selectedPackage.price, brahminId: v.brahminId, brahminName: priest?.name || "Assign by Puja Sathi", bookingDate: v.bookingDate, slotId: v.slotId, slotLabel: slot.label, participants: v.participants, instructions: v.instructions, internalNotes: v.internalNotes, updatedAt: new Date() }).where(eq(bookings.id, id));
        if (old.status !== v.status) await tx.insert(statusHistory).values({ bookingId: id, status: v.status, note: "Updated by administrator" });
      });
    } else if (resource === "pujas") {
      const v = pujaSchema.parse(data);
      if (id) await db.update(pujas).set(v).where(eq(pujas.id, id));
      else { const slug = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36); await db.insert(pujas).values({ ...v, slug }); }
    } else if (resource === "packages") {
      const v = packageSchema.parse(data); if (id) await db.update(pujaPackages).set(v).where(eq(pujaPackages.id, id)); else await db.insert(pujaPackages).values(v);
    } else if (resource === "brahmins") {
      const v = priestSchema.parse(data); if (id) await db.update(brahmins).set(v).where(eq(brahmins.id, id)); else await db.insert(brahmins).values(v);
    } else if (resource === "events") {
      const v = eventSchema.parse(data); if (id) await db.update(events).set(v).where(eq(events.id, id)); else await db.insert(events).values(v);
    } else if (resource === "slots") {
      const v = slotSchema.parse(data);
      if (v.active) {
        const range = slotRange(v.label)!; const otherSlots = await db.select().from(timeSlots).where(eq(timeSlots.active, true));
        if (otherSlots.some(s => { const other = slotRange(s.label); return s.id !== id && other && range[0] < other[1] && other[0] < range[1]; })) throw new Error("Active time slots cannot overlap.");
      }
      if (id) await db.update(timeSlots).set(v).where(eq(timeSlots.id, id)); else await db.insert(timeSlots).values(v);
    } else if (resource === "blocks") {
      const v = blockSchema.parse(data); if (id) await db.update(blockedSlots).set(v).where(eq(blockedSlots.id, id)); else await db.insert(blockedSlots).values(v);
    } else if (resource === "testimonials") {
      const v = reviewSchema.parse(data); if (id) await db.update(testimonials).set(v).where(eq(testimonials.id, id)); else await db.insert(testimonials).values(v);
    } else throw new Error("Unknown resource.");
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Admin operation failed", error);
    const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error && /not found|unavailable|already booked|Invalid|cannot be deleted|Unknown|overlap/.test(error.message) ? error.message : "Could not save the changes. Check the information and try again.";
    return Response.json({ error: message }, { status: 400 });
  }
}
