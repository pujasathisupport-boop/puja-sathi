import "dotenv/config";
import { chromium, type Browser } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { db, pool } from "../src/db";
import { bookings, customers } from "../src/db/schema";
import { eq } from "drizzle-orm";

const base = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const email = "browser-test@example.invalid";
let browser: Browser | undefined;
async function main() {
  assert.ok(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD, "Local admin credentials are required.");
  assert.ok(!process.env.SMTP_HOST, "Use local preview with real SMTP disabled.");
  browser = await chromium.launch({ headless:true, args:["--no-sandbox"] });
  const desktop = await browser.newPage({ viewport:{width:1440,height:900}, acceptDownloads:true });
  const errors:string[] = []; desktop.on("pageerror", e => errors.push(e.message));
  await desktop.goto(base, { waitUntil:"networkidle" }); await desktop.screenshot({path:"/tmp/puja-desktop-final.png"});
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await desktop.getByRole("link",{name:"Book a Puja",exact:true}).first().click();
  await desktop.getByRole("button",{name:/Laxmi Puja/}).first().click(); await desktop.getByRole("button",{name:/Continue/}).click();
  await desktop.getByRole("button",{name:/Complete Puja Package/}).click(); await desktop.getByRole("button",{name:/Continue/}).click();
  await desktop.getByRole("button",{name:/Continue/}).click();
  const date = new Date(Date.now()+15*86400000).toISOString().slice(0,10); await desktop.locator('input[type="date"]').fill(date);
  const slot = desktop.getByRole("button",{name:/7:00 AM/}); await slot.waitFor({state:"visible"}); await slot.click(); await desktop.getByRole("button",{name:/Continue/}).click();
  await desktop.getByLabel("Full name *").fill("Browser Test"); await desktop.getByLabel("Mobile number *").fill("9876543211"); await desktop.getByLabel("Email address *").fill(email); await desktop.getByLabel("Full address *").fill("123 Browser Test Street, Test Locality"); await desktop.getByLabel("City *").fill("Kolkata"); await desktop.getByLabel("PIN code *").fill("700001");
  await desktop.getByRole("button",{name:/Continue/}).click(); await desktop.getByRole("button",{name:/Confirm puja booking/i}).click();
  await desktop.getByText("Your Puja Booking Has Been Successfully Submitted!").waitFor({timeout:30000});
  const reference = (await desktop.locator(".reference-box strong").innerText()).trim(); assert.match(reference,/^PS-[A-F0-9]{10}$/);
  const [download] = await Promise.all([desktop.waitForEvent("download"),desktop.getByRole("button",{name:/Download booking receipt/i}).click()]); const downloadPath=await download.path(); assert.ok(downloadPath); assert.equal((await readFile(downloadPath)).subarray(0,5).toString(),"%PDF-");
  const admin = await browser.newPage({viewport:{width:1280,height:900}}); admin.on("pageerror",e=>errors.push(e.message)); await admin.goto(base+"/admin",{waitUntil:"networkidle"}); await admin.getByLabel("Admin email").fill(process.env.ADMIN_EMAIL!); await admin.getByLabel("Password",{exact:true}).fill(process.env.ADMIN_PASSWORD!); await admin.getByRole("button",{name:/Sign in/}).click(); await admin.getByText("Namaste, welcome back.").waitFor(); await admin.locator(".admin-sidebar").getByRole("button",{name:/Bookings/}).click(); await admin.getByPlaceholder("Search ID, name or phone").fill(reference); await admin.locator("tr",{hasText:reference}).getByRole("button",{name:/View & edit/}).click(); await admin.getByText("Status history",{exact:true}).waitFor(); assert.ok(await admin.getByText("Browser Test",{exact:true}).count());
  const mobile = await browser.newPage({viewport:{width:390,height:844}}); mobile.on("pageerror",e=>errors.push(e.message)); await mobile.goto(base,{waitUntil:"networkidle"}); await mobile.screenshot({path:"/tmp/puja-mobile-final.png"}); assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false); await mobile.getByRole("button",{name:"Open navigation"}).click(); await mobile.getByRole("link",{name:"All Pujas",exact:true}).first().click(); await mobile.getByLabel("Search pujas").fill("Ganesh"); assert.ok(await mobile.getByRole("heading",{name:"Ganesh Puja"}).count());
  assert.deepEqual(errors,[]); console.log("PASS: desktop booking wizard, PDF download, admin booking view, mobile navigation and search; no browser errors or horizontal overflow.");
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();const rows=await db.select().from(customers).where(eq(customers.email,email));for(const row of rows){await db.delete(bookings).where(eq(bookings.customerId,row.id));await db.delete(customers).where(eq(customers.id,row.id));}await pool.end();});
