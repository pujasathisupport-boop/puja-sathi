import { db } from "@/db";
import { admins, resetTokens, adminSessions } from "@/db/schema";
import { and, eq, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { clientIp, createAdminSession, destroyAdminSession, hashToken, randomToken, rateLimit, sameOrigin } from "@/lib/security";
import { mailTransport } from "@/lib/email";
import { z } from "zod";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const body = await req.json().catch(() => ({})); const action = body.action;
  if (action === "logout") { await destroyAdminSession(); return Response.json({ ok: true }); }
  if (!(await rateLimit(`admin-auth:${clientIp(req)}`, 12, 15))) return Response.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  if (action === "login") {
    const parsed = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) }).safeParse(body);
    if (!parsed.success) return Response.json({ error: "Enter your email and password." }, { status: 400 });
    const email = parsed.data.email.toLowerCase().trim();
    if (!(await rateLimit(`admin-email:${email}`, 8, 15))) return Response.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    const [admin] = await db.select().from(admins).where(eq(admins.email, email)).limit(1);
    const valid = await bcrypt.compare(parsed.data.password, admin?.passwordHash || "$2b$12$C6UzMDM.H6dfI/f/IKcEe.5gY6F4o7EQgf3k2GBQSF1iWg7aH7yWm");
    if (!admin || !valid || admin.role !== "admin") return Response.json({ error: "Invalid email or password." }, { status: 401 });
    await createAdminSession(admin.id); return Response.json({ ok: true });
  }
  if (action === "forgot") {
    const parsed = z.string().email().max(200).safeParse(body.email);
    if (parsed.success) {
      const [admin] = await db.select().from(admins).where(eq(admins.email, parsed.data.toLowerCase().trim())).limit(1);
      if (admin) {
        try {
          const token = randomToken(); await db.insert(resetTokens).values({ tokenHash: hashToken(token), adminId: admin.id, expiresAt: new Date(Date.now() + 30 * 60_000) });
          const base = process.env.APP_URL || new URL(req.url).origin;
          await mailTransport().sendMail({ from: process.env.SMTP_FROM, to: admin.email, subject: "Puja Sathi admin password reset", text: `Use this one-time link within 30 minutes to reset your password: ${base}/admin?reset=${token}\n\nIf you did not request this, ignore this email.` });
        } catch (error) { console.error("Password recovery email failed", error); }
      }
    }
    return Response.json({ ok: true, message: "If that account exists, a recovery email has been sent." });
  }
  if (action === "reset") {
    const parsed = z.object({ token: z.string().length(64), password: z.string().min(12).max(200) }).safeParse(body);
    if (!parsed.success) return Response.json({ error: "Use a password of at least 12 characters." }, { status: 400 });
    const tokenHash = hashToken(parsed.data.token);
    const [reset] = await db.select().from(resetTokens).where(and(eq(resetTokens.tokenHash, tokenHash), eq(resetTokens.used, false), gt(resetTokens.expiresAt, new Date()))).limit(1);
    if (!reset) return Response.json({ error: "This recovery link is invalid or expired." }, { status: 400 });
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await db.transaction(async tx => { await tx.update(admins).set({ passwordHash }).where(eq(admins.id, reset.adminId)); await tx.update(resetTokens).set({ used: true }).where(eq(resetTokens.tokenHash, tokenHash)); await tx.delete(adminSessions).where(eq(adminSessions.adminId, reset.adminId)); });
    return Response.json({ ok: true, message: "Password updated. Please sign in." });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
