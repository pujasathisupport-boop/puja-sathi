import { db } from "@/db";
import { brahmins, events, pujaPackages, pujas, settings, testimonials, timeSlots } from "@/db/schema";
import { asc, eq, gte, and } from "drizzle-orm";

export async function getPublicData() {
  const today = new Date().toISOString().slice(0, 10);
  const [allPujas, packages, priests, upcoming, slots, reviews, settingRows] = await Promise.all([
    db.select().from(pujas).where(eq(pujas.active, true)).orderBy(asc(pujas.id)),
    db.select().from(pujaPackages).where(eq(pujaPackages.active, true)),
    db.select().from(brahmins).where(eq(brahmins.active, true)).orderBy(asc(brahmins.id)),
    db.select().from(events).where(and(eq(events.active, true), gte(events.eventDate, today))).orderBy(asc(events.eventDate)),
    db.select().from(timeSlots).where(eq(timeSlots.active, true)).orderBy(asc(timeSlots.id)),
    db.select().from(testimonials).where(eq(testimonials.active, true)).orderBy(asc(testimonials.id)),
    db.select().from(settings),
  ]);
  return { pujas: allPujas, packages, brahmins: priests, events: upcoming, slots, testimonials: reviews, settings: Object.fromEntries(settingRows.map(row => [row.key, row.value])) };
}
export type PublicData = Awaited<ReturnType<typeof getPublicData>>;
export const formatPrice = (n: number) => n > 0 ? `₹${n.toLocaleString("en-IN")}` : "On request";
export function formatDate(value: string) { return new Date(`${value}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
