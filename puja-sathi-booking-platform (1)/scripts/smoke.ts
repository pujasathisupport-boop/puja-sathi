import "dotenv/config";
import assert from "node:assert/strict";
import net from "node:net";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db, pool } from "../src/db";
import { bookings, customers, media, pujas } from "../src/db/schema";
import { eq } from "drizzle-orm";
import { sendBookingNotifications } from "../src/lib/email";

// Run only against a local test deployment, with real SMTP disabled in the app.
const base = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const testEmail = "workflow-test@example.invalid";
let reference = "", mediaId = 0, testPujaId = 0;
let smtp: net.Server | undefined;
async function json(path: string, body: unknown, cookie?: string) {
  const response = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  return { response, body: await response.json() };
}
async function main() {
  assert.ok(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD, "Set local admin environment variables before running smoke tests.");
  assert.ok(!process.env.SMTP_HOST, "Run against local preview with real SMTP disabled to avoid real test emails.");
  const home = await fetch(base + "/"); assert.equal(home.status, 200); assert.match(await home.text(), /Bring divine blessings/);
  const catalog = await (await fetch(base + "/api/catalog")).json(); assert.ok(catalog.pujas.length >= 19); assert.ok(catalog.packages.length >= 38);
  assert.equal((await fetch(base + "/api/admin/data")).status, 401);
  const unauthorised = await json("/api/admin/manage", { resource: "notifications", action: "retry" }); assert.equal(unauthorised.response.status, 401);
  const wrongLogin = await json("/api/admin/auth", { action: "login", email: process.env.ADMIN_EMAIL, password: "wrong-password" }); assert.equal(wrongLogin.response.status, 401);
  const login = await json("/api/admin/auth", { action: "login", email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }); assert.equal(login.response.status, 200);
  const rawCookie = login.response.headers.get("set-cookie") || ""; assert.match(rawCookie, /HttpOnly/i); const cookie = rawCookie.split(";")[0];
  const puja = catalog.pujas[0], pkg = catalog.packages.find((p: any) => p.pujaId === puja.id), priest = catalog.brahmins.find((p: any) => p.available), slot = catalog.slots[0];
  const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const input = { pujaId: puja.id, packageId: pkg.id, brahminId: priest.id, date, slotId: slot.id, name: "Workflow Test", phone: "9876543210", whatsapp: "", email: testEmail, address: "123 Test Street, Test Locality", city: "Kolkata", pin: "700001", participants: 3, instructions: "Automated local test", website: "", requestKey: randomUUID() };
  const submitted = await json("/api/bookings", input); assert.equal(submitted.response.status, 201, JSON.stringify(submitted.body)); reference = submitted.body.reference; assert.match(reference, /^PS-[A-F0-9]{10}$/);
  const duplicate = await json("/api/bookings", input); assert.equal(duplicate.body.reference, reference, "Duplicate request must return same reference.");
  const availability = await (await fetch(`${base}/api/availability?date=${date}&brahminId=${priest.id}`)).json(); assert.equal(availability.slots.find((s:any) => s.id === slot.id).available, false);
  const conflict = await json("/api/bookings", { ...input, requestKey: randomUUID() }); assert.equal(conflict.response.status, 400);
  const wrongLookup = await json("/api/lookup", { reference, phone: "1111111111" }); assert.equal(wrongLookup.response.status, 404);
  const lookup = await json("/api/lookup", { reference, phone: input.phone }); assert.equal(lookup.body.booking.reference, reference);
  const wrongReceipt = await fetch(base + "/api/receipt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, phone: "1111111111" }) }); assert.equal(wrongReceipt.status, 404);
  const receipt = await fetch(base + "/api/receipt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, phone: input.phone }) }); assert.equal(receipt.status, 200); assert.match(receipt.headers.get("content-type") || "", /application\/pdf/); assert.equal(Buffer.from(await receipt.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  let adminData = await (await fetch(base + "/api/admin/data", { headers: { cookie } })).json(); const row = adminData.bookings.find((r:any) => r.booking.reference === reference); assert.ok(row); assert.equal(adminData.emailLogs.filter((l:any) => l.bookingId === row.booking.id).length, 2); assert.ok(adminData.emailLogs.filter((l:any) => l.bookingId === row.booking.id).every((l:any) => l.status === "failed"));
  const edit = { status: "Confirmed", pujaId: puja.id, packageId: pkg.id, brahminId: priest.id, bookingDate: date, slotId: slot.id, participants: 3, instructions: input.instructions, internalNotes: "Local test note", customer: { name: input.name, phone: input.phone, whatsapp: input.phone, email: input.email, address: input.address, city: input.city, pin: input.pin } };
  assert.equal((await json("/api/admin/manage", { resource: "bookings", action: "save", id: row.booking.id, data: edit }, cookie)).response.status, 200);
  const cancellation = await json("/api/lookup", { reference, phone: input.phone, action: "cancel" }); assert.equal(cancellation.body.booking.cancellationRequested, true);
  assert.equal((await json("/api/admin/manage", { resource: "bookings", action: "save", id: row.booking.id, data: { ...edit, status: "Cancelled" } }, cookie)).response.status, 200);
  const freed = await (await fetch(`${base}/api/availability?date=${date}&brahminId=${priest.id}`)).json(); assert.equal(freed.slots.find((s:any) => s.id === slot.id).available, true);
  const overlap = await json("/api/admin/manage", { resource: "slots", action: "save", data: { label: "8:00 AM – 10:00 AM", capacity: 1, active: true } }, cookie); assert.equal(overlap.response.status, 400);
  const newPuja = { name:"Workflow Test Puja", category:"Test", image:"/images/ganesh-puja.jpg", description:"Test puja", benefits:"Test", duration:"2 hours", samagri:"Flowers", ritualDetails:"Test", instructions:"Test", startingPrice:1, active:true, popular:false };
  assert.equal((await json("/api/admin/manage", { resource:"pujas", action:"save", data:newPuja }, cookie)).response.status, 200);
  adminData = await (await fetch(base + "/api/admin/data", { headers: { cookie } })).json(); testPujaId = adminData.pujas.find((p:any) => p.name === newPuja.name).id;
  assert.ok((await (await fetch(base + "/api/catalog")).json()).pujas.some((p:any) => p.id === testPujaId));
  assert.equal((await json("/api/admin/manage", { resource:"pujas", action:"delete", id:testPujaId }, cookie)).response.status, 200); testPujaId = 0;
  const form = new FormData(); form.append("file", new Blob([await readFile("public/images/hero-puja.jpg")], { type:"image/jpeg" }), "test.jpg");
  const upload = await fetch(base + "/api/admin/upload", { method:"POST", headers:{ cookie }, body:form }); assert.equal(upload.status, 200); const uploaded = await upload.json(); mediaId = Number(uploaded.url.split("/").pop()); assert.equal((await fetch(base + uploaded.url)).status, 200);
  const messages: string[] = []; const recipients: string[] = [];
  smtp = net.createServer(socket => { let buffer = "", inData = false; socket.write("220 localhost ESMTP\r\n"); socket.on("data", chunk => { buffer += chunk.toString(); while (true) { if (inData) { const end = buffer.indexOf("\r\n.\r\n"); if (end < 0) break; messages.push(buffer.slice(0, end)); buffer = buffer.slice(end + 5); inData = false; socket.write("250 queued\r\n"); continue; } const end = buffer.indexOf("\r\n"); if (end < 0) break; const line = buffer.slice(0,end); buffer = buffer.slice(end+2); if (/^EHLO/i.test(line)) socket.write("250-localhost\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 10485760\r\n"); else if (/^AUTH PLAIN/i.test(line)) socket.write("235 authentication successful\r\n"); else if (/^RCPT TO/i.test(line)) { recipients.push(line); socket.write("250 OK\r\n"); } else if (/^DATA/i.test(line)) { inData = true; socket.write("354 End with .\r\n"); } else if (/^QUIT/i.test(line)) { socket.write("221 Bye\r\n"); socket.end(); } else socket.write("250 OK\r\n"); } }); });
  await new Promise<void>(resolve => smtp!.listen(0, "127.0.0.1", resolve)); const port = (smtp.address() as net.AddressInfo).port;
  process.env.SMTP_HOST = "127.0.0.1"; process.env.SMTP_PORT = String(port); process.env.SMTP_USER = "test"; process.env.SMTP_PASS = "test"; process.env.SMTP_FROM = "Puja Sathi <sender@example.invalid>";
  await sendBookingNotifications(row.booking.id); await sendBookingNotifications(row.booking.id);
  assert.equal(messages.length, 2, "Two unique notifications should be sent once."); assert.ok(recipients.some(r => r.includes("pujasathisupport@gmail.com"))); assert.ok(recipients.some(r => r.includes(testEmail))); assert.ok(messages.some(m => /application\/pdf/i.test(m)), "Customer email should include PDF.");
  adminData = await (await fetch(base + "/api/admin/data", { headers: { cookie } })).json(); assert.ok(adminData.emailLogs.filter((l:any) => l.bookingId === row.booking.id).every((l:any) => l.status === "sent"));
  assert.equal((await json("/api/admin/auth", { action:"logout" }, cookie)).response.status, 200); assert.equal((await fetch(base + "/api/admin/data", { headers:{ cookie } })).status, 401);
  console.log("PASS: public pages, auth, booking, idempotency, conflicts, lookup, PDF, admin CRUD, cancellation, upload, SMTP delivery and duplicate prevention.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (smtp) smtp.close();
  if (reference) { const [row] = await db.select().from(bookings).where(eq(bookings.reference, reference)); if (row) { await db.delete(bookings).where(eq(bookings.id, row.id)); await db.delete(customers).where(eq(customers.id, row.customerId)); } }
  if (testPujaId) await db.delete(pujas).where(eq(pujas.id, testPujaId));
  if (mediaId) await db.delete(media).where(eq(media.id, mediaId));
  await pool.end();
});
