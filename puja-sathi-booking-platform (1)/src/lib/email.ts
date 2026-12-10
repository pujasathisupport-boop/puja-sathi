import nodemailer from "nodemailer";
import { db } from "@/db";
import { emailLogs } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getBookingById } from "@/lib/booking";
import { makeReceipt } from "@/lib/pdf";

export function mailTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !process.env.SMTP_FROM) throw new Error("SMTP is not configured; notification queued for retry.");
  return nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT || 587), secure: Number(SMTP_PORT || 587) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });
}
export async function sendBookingNotifications(bookingId: number) {
  const details = await getBookingById(bookingId); if (!details) return;
  const { booking: b, customer: c } = details;
  const logs = await db.select().from(emailLogs).where(and(eq(emailLogs.bookingId, bookingId), inArray(emailLogs.status, ["pending", "failed"])));
  for (const log of logs) {
    const claimed = await db.update(emailLogs).set({ status: "sending", attempts: sql`${emailLogs.attempts} + 1`, updatedAt: new Date() }).where(and(eq(emailLogs.id, log.id), inArray(emailLogs.status, ["pending", "failed"]))).returning();
    if (!claimed.length) continue;
    try {
      const text = [`Booking ID: ${b.reference}`, `Customer: ${c.name}`, `Phone: ${c.phone}`, `WhatsApp: ${c.whatsapp}`, `Email: ${c.email}`, `Address: ${c.address}, ${c.city} - ${c.pin}`, `Puja: ${b.pujaName}`, `Package: ${b.packageName}`, `Inclusions: ${b.packageInclusions}`, `Brahmin: ${b.brahminName}`, `Date: ${b.bookingDate}`, `Time: ${b.slotLabel}`, `Participants: ${b.participants}`, `Special instructions: ${b.instructions || "None"}`, `Submitted: ${b.createdAt.toISOString()}`, "", "Our team will contact you regarding payment and further arrangements."].join("\n");
      const attachment = log.type === "customer" ? [{ filename: `${b.reference}-receipt.pdf`, content: await makeReceipt(details), contentType: "application/pdf" }] : [];
      await mailTransport().sendMail({ from: process.env.SMTP_FROM, to: log.recipient, subject: log.type === "admin" ? "NEW PUJA BOOKING RECEIVED – PUJA SATHI" : `Your Puja Sathi booking ${b.reference}`, text, attachments: attachment, messageId: `<${b.reference.toLowerCase()}-${log.type}@pujasathi.local>` });
      await db.update(emailLogs).set({ status: "sent", sentAt: new Date(), lastError: "", updatedAt: new Date() }).where(eq(emailLogs.id, log.id));
    } catch (error) {
      await db.update(emailLogs).set({ status: "failed", lastError: (error instanceof Error ? error.message : "Delivery failed").slice(0, 500), updatedAt: new Date() }).where(eq(emailLogs.id, log.id));
      console.error(`Notification ${log.id} failed`, error instanceof Error ? error.message : error);
    }
  }
}
export async function retryNotifications() {
  // Recover claims abandoned by an interrupted worker. A stable Message-ID is used on retry.
  await db.update(emailLogs).set({ status: "failed", lastError: "Delivery attempt interrupted; retry queued.", updatedAt: new Date() }).where(and(eq(emailLogs.status, "sending"), sql`${emailLogs.updatedAt} < now() - interval '15 minutes'`));
  const logs = await db.select({ bookingId: emailLogs.bookingId }).from(emailLogs).where(inArray(emailLogs.status, ["pending", "failed"])).limit(50);
  for (const id of new Set(logs.map(l => l.bookingId))) await sendBookingNotifications(id);
  return logs.length;
}
