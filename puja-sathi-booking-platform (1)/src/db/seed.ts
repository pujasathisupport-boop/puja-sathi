import "dotenv/config";
import { db, pool } from "./index";
import { admins, brahmins, brahminSpecialisations, events, pujaPackages, pujas, settings, testimonials, timeSlots } from "./schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const entries = [
  ["Laxmi Puja", "Wealth & Prosperity", "Invite prosperity, abundance and auspicious beginnings into your home.", "/images/lakshmi-puja.jpg", 2100],
  ["Satyanarayan Puja", "Traditional Puja", "A sacred puja for family harmony, happiness and divine blessings.", "/images/satyanarayan-puja.jpg", 2100],
  ["Ganesh Puja", "New Beginnings", "Seek Lord Ganesha’s blessings for a new beginning, free of obstacles.", "/images/ganesh-puja.jpg", 1800],
  ["Griha Pravesh Puja", "Home & Vastu", "Welcome positive energy and blessings into your new home.", "/images/griha-pravesh.jpg", 3100],
  ["Saraswati Puja", "Traditional Puja", "Seek the blessings of wisdom, learning, music and the arts.", "/images/lakshmi-puja.jpg", 2100],
  ["Narayan Puja", "Traditional Puja", "A heartfelt offering to Lord Narayan for peace and wellbeing.", "/images/satyanarayan-puja.jpg", 2100],
  ["Durga Puja", "Traditional Puja", "Honour the divine mother and invite strength and protection.", "/images/festival.jpg", 3100],
  ["Kali Puja", "Traditional Puja", "Offer prayers to Maa Kali for courage, protection and renewal.", "/images/festival.jpg", 3100],
  ["Shiv Puja", "Traditional Puja", "A peaceful offering to Lord Shiva for wellbeing and grace.", "/images/satyanarayan-puja.jpg", 2100],
  ["Rudrabhishek Puja", "Traditional Puja", "Sacred Vedic chants and abhishek dedicated to Lord Shiva.", "/images/satyanarayan-puja.jpg", 3100],
  ["Vastu Shanti Puja", "Home & Vastu", "Bring balance and positive energy to your living space.", "/images/griha-pravesh.jpg", 3100],
  ["Lakshmi Narayan Puja", "Wealth & Prosperity", "Pray for prosperity, family harmony and lasting wellbeing.", "/images/lakshmi-puja.jpg", 3100],
  ["Vishwakarma Puja", "New Beginnings", "Bless your workplace, tools and endeavours with an auspicious puja.", "/images/ganesh-puja.jpg", 2100],
  ["Marriage Puja", "Life Ceremonies", "Celebrate the sacred union of two families with traditional rituals.", "/images/festival.jpg", 5100],
  ["Annaprashan Puja", "Life Ceremonies", "Celebrate your little one’s first food ceremony with blessings.", "/images/griha-pravesh.jpg", 3100],
  ["Birthday Puja", "Life Ceremonies", "Begin a new year of life surrounded by prayers and loved ones.", "/images/ganesh-puja.jpg", 2100],
  ["Mundan Ceremony", "Life Ceremonies", "Mark this cherished childhood milestone with sacred traditions.", "/images/griha-pravesh.jpg", 3100],
  ["Shradh Puja", "Life Ceremonies", "Honour and remember ancestors with respect and traditional rites.", "/images/satyanarayan-puja.jpg", 3100],
  ["Other Special Pujas", "Special Occasions", "Tell us what you need and we will help arrange the right rituals.", "/images/about-puja.jpg", 2100],
] as const;
const common = "Flowers, fruits, incense sticks, diya, ghee, rice, roli, kalash, coconut, betel leaves, sweets and clean cloth";
const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
async function main() {
  for (let i = 0; i < entries.length; i++) {
    const [name, category, description, image, price] = entries[i];
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
    await db.insert(pujas).values({ name, slug, category, description, image, startingPrice: price, popular: i < 4, benefits: "Blessings, peace of mind and an auspicious occasion for your family.", duration: i === 3 ? "3–4 hours" : "2–3 hours", samagri: common, ritualDetails: "Traditional sankalp, Vedic mantras, offerings and aarti, guided by your pujari.", instructions: "Our team will confirm the exact muhurat and preparation details with you." }).onConflictDoNothing();
    const [puja] = await db.select().from(pujas).where(eq(pujas.slug, slug));
    if (!puja) continue;
    await db.insert(pujaPackages).values([
      { pujaId: puja.id, type: "puja_only", name: "Puja Only", description: "An experienced pujari conducts the complete ritual. You arrange the samagri.", inclusions: "Experienced pujari, traditional ritual guidance, samagri checklist", price },
      { pujaId: puja.id, type: "complete", name: "Complete Puja Package", description: "Everything for your puja, thoughtfully arranged by our team.", inclusions: "Experienced pujari, puja samagri, flowers, fruits, incense, diya and complete coordination", price: price + 2000 },
    ]).onConflictDoNothing();
  }
  const existingPriests = await db.select().from(brahmins).limit(1);
  if (!existingPriests.length) {
    const priests = await db.insert(brahmins).values([
      { name: "Pandit Rajesh Sharma", image: "/images/brahmin.jpg", experience: 18, languages: "Hindi, Bengali, Sanskrit", specialisations: "Griha Pravesh, Satyanarayan Puja", qualifications: "Trained in Vedic rituals and Sanskrit scriptures", description: "A compassionate guide to traditional rituals, helping families celebrate meaningful moments with care.", location: "Kolkata & nearby areas" },
      { name: "Pandit Amit Mishra", image: "/images/brahmin-2.jpg", experience: 12, languages: "Hindi, Bengali, Sanskrit", specialisations: "Ganesh Puja, Laxmi Puja", qualifications: "Traditional Vedic training", description: "Dedicated to making sacred ceremonies meaningful and accessible for every family.", location: "Kolkata & nearby areas" },
      { name: "Pandit Sanjay Bhattacharya", image: "/images/brahmin-3.jpg", experience: 20, languages: "Bengali, Hindi, Sanskrit", specialisations: "Durga Puja, Saraswati Puja", qualifications: "Experienced in Bengali and Vedic traditions", description: "Guides families through every step of the ceremony with warmth and attention.", location: "Kolkata & nearby areas" },
    ]).returning();
    const allPujas = await db.select().from(pujas);
    for (const priest of priests) for (const puja of allPujas.filter(p => priest.specialisations.toLowerCase().includes(p.name.toLowerCase()))) await db.insert(brahminSpecialisations).values({ brahminId: priest.id, pujaId: puja.id }).onConflictDoNothing();
  }
  if (!(await db.select().from(timeSlots).limit(1)).length) await db.insert(timeSlots).values([{ label: "7:00 AM – 9:00 AM", capacity: 4 }, { label: "9:00 AM – 11:00 AM", capacity: 4 }, { label: "11:00 AM – 1:00 PM", capacity: 4 }, { label: "2:00 PM – 4:00 PM", capacity: 4 }, { label: "4:00 PM – 6:00 PM", capacity: 4 }]);
  if (!(await db.select().from(events).limit(1)).length) await db.insert(events).values([
    { name: "Satyanarayan Puja", image: "/images/satyanarayan-puja.jpg", description: "Come together in prayer for peace, prosperity and family wellbeing.", eventDate: day(24), deadline: day(21), location: "At your home" },
    { name: "Lakshmi Puja", image: "/images/festival.jpg", description: "Welcome abundance and light into your home with a sacred puja.", eventDate: day(52), deadline: day(49), location: "At your home" },
    { name: "Ganesh Puja", image: "/images/ganesh-puja.jpg", description: "Begin a new chapter with the blessings of Lord Ganesha.", eventDate: day(76), deadline: day(73), location: "At your home" },
  ]);
  if (!(await db.select().from(testimonials).limit(1)).length) await db.insert(testimonials).values([
    { name: "Ananya S.", location: "Kolkata", quote: "The entire experience was so peaceful and beautifully organised. Our pandit ji guided our family through every ritual with such care." },
    { name: "Rahul M.", location: "Howrah", quote: "Booking was simple, and everything we needed for our Griha Pravesh was thoughtfully arranged. We felt truly looked after." },
    { name: "Priya D.", location: "Kolkata", quote: "A wonderful way to stay connected to our traditions. The ceremony was authentic, warm and meaningful for our whole family." },
  ]);
  for (const [key, value] of Object.entries({ phone1: "8450002545", phone2: "9836248239", email: "pujasathisupport@gmail.com", whatsapp: "8450002545", address: "Kolkata, West Bengal, India", bookingInstructions: "Our team will contact you regarding payment and further arrangements.", heroEyebrow: "A LITTLE FAITH, A LOT OF BLESSINGS", terms: "Bookings are subject to confirmation and availability. Our team will contact you to confirm the details.", privacy: "We use your contact information only to arrange your puja and communicate about your booking." })) await db.insert(settings).values({ key, value }).onConflictDoNothing();
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    if (process.env.ADMIN_PASSWORD.length < 12) throw new Error("ADMIN_PASSWORD must contain at least 12 characters");
    await db.insert(admins).values({ email: process.env.ADMIN_EMAIL.toLowerCase().trim(), passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: "admin" }).onConflictDoNothing();
    console.log("Admin account initialized if it did not already exist.");
  } else console.log("No admin created: set ADMIN_EMAIL and ADMIN_PASSWORD and rerun the seed.");
  console.log("Puja Sathi catalogue seeded. Starter priest profiles, events and testimonials should be reviewed in admin before launch.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
