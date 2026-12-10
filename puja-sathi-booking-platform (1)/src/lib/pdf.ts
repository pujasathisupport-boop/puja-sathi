import "regenerator-runtime/runtime";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "fs/promises";
import path from "path";
import type { BookingDetails } from "@/lib/booking";

const clean = (value: unknown) => String(value ?? "").replace(/₹/g, "Rs. ").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\x00-\x1f]+/g, " ").trim();
export async function makeReceipt({ booking: b, customer: c }: BookingDetails) {
  const pdf = await PDFDocument.create(); pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(StandardFonts.Helvetica); const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const devanagari = await pdf.embedFont(await readFile(path.join(process.cwd(), "public/fonts/NotoSansDevanagari.ttf")));
  const bengali = await pdf.embedFont(await readFile(path.join(process.cwd(), "public/fonts/NotoSansBengali.ttf")));
  const maroon = rgb(.38, .11, .09), gold = rgb(.72, .42, .13), ink = rgb(.2, .17, .15), muted = rgb(.45, .4, .36), cream = rgb(.99, .97, .93);
  let page: PDFPage; let y = 0;
  function newPage() {
    page = pdf.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 730, width: 595, height: 112, color: cream });
    page.drawCircle({ x: 65, y: 785, size: 23, borderColor: gold, borderWidth: 1.2 });
    page.drawText("ॐ", { x: 49, y: 772, size: 28, font: devanagari, color: maroon });
    page.drawText("PUJA SATHI", { x: 100, y: 790, size: 20, font: bold, color: maroon });
    page.drawText("SACRED TRADITIONS, MADE SIMPLE", { x: 101, y: 773, size: 8, font: regular, color: gold });
    page.drawText("BOOKING RECEIPT", { x: 380, y: 789, size: 12, font: bold, color: maroon });
    page.drawText(clean(b.reference), { x: 380, y: 771, size: 10, font: regular, color: muted });
    page.drawLine({ start: { x: 45, y: 95 }, end: { x: 550, y: 95 }, thickness: .8, color: rgb(.9, .85, .78) });
    page.drawText("Our team will contact you regarding payment and further arrangements.", { x: 45, y: 76, size: 9, font: bold, color: maroon });
    page.drawText("8450002545  |  9836248239  |  pujasathisupport@gmail.com", { x: 45, y: 58, size: 9, font: regular, color: muted });
    y = 705;
  }
  newPage();
  page!.drawText("Thank you for choosing Puja Sathi", { x: 45, y: 698, size: 18, font: bold, color: maroon });
  page!.drawText("Your booking has been received. Our team will be in touch shortly.", { x: 45, y: 679, size: 10, font: regular, color: muted });
  y = 653;
  function section(title: string) {
    if (y < 150) newPage();
    page.drawRectangle({ x: 45, y: y - 12, width: 505, height: 29, color: cream });
    page.drawText(title, { x: 55, y: y - 2, size: 10, font: bold, color: maroon }); y -= 34;
  }
  function fontFor(word: string): PDFFont {
    if (/[\u0980-\u09ff]/.test(word)) return bengali;
    if (/[^\x20-\x7e]/.test(word)) return devanagari;
    return regular;
  }
  function line(label: string, value: unknown) {
    const words = (clean(value) || "-").split(/\s+/); const lines: { word: string; font: PDFFont; width: number }[][] = [[]]; let width = 0;
    const max = 320, space = 3;
    for (const original of words) {
      const font = fontFor(original); let parts = [original];
      if (font.widthOfTextAtSize(original, 10) > max) {
        parts = []; let part = "";
        for (const char of original) { if (part && font.widthOfTextAtSize(part + char, 10) > max) { parts.push(part); part = char; } else part += char; }
        if (part) parts.push(part);
      }
      for (const word of parts) {
        const wordWidth = font.widthOfTextAtSize(word, 10);
        if (width && width + space + wordWidth > max) { lines.push([]); width = 0; }
        lines[lines.length - 1].push({ word, font, width: wordWidth }); width += (width ? space : 0) + wordWidth;
      }
    }
    let first = true;
    for (const parts of lines) {
      if (y < 120) { newPage(); first = true; }
      if (first) { page.drawText(label, { x: 55, y, size: 9, font: regular, color: muted }); first = false; }
      let x = 215;
      for (const part of parts) { page.drawText(part.word, { x, y, size: 10, font: part.font, color: ink }); x += part.width + space; }
      y -= 15;
    }
    y -= 8;
  }
  section("BOOKING DETAILS");
  line("Booking reference", b.reference); line("Puja", b.pujaName); line("Package", b.packageName); line("Package inclusions", b.packageInclusions); line("Package price", b.price ? `Rs. ${b.price.toLocaleString("en-IN")}` : "On request"); line("Brahmin", b.brahminName); line("Date & time", `${b.bookingDate} | ${b.slotLabel}`); line("Participants", b.participants); line("Booking status", b.status === "New" ? "Pending Confirmation" : b.status);
  y -= 4; section("CUSTOMER DETAILS");
  line("Name", c.name); line("Mobile / WhatsApp", `${c.phone} / ${c.whatsapp || c.phone}`); line("Email", c.email); line("Address", `${c.address}, ${c.city} - ${c.pin}`); line("Special instructions", b.instructions || "None"); line("Submitted", b.createdAt.toISOString().replace("T", " ").slice(0, 19) + " UTC");
  return Buffer.from(await pdf.save());
}
