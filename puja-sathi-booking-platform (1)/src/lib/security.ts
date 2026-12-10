import { db } from "@/db";
import { adminSessions, admins, loginAttempts } from "@/db/schema";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const randomToken = () => randomBytes(32).toString("hex");
export function clientIp(req: Request) { return (req.headers.get("x-forwarded-for")?.split(",")[0] || req.headers.get("x-real-ip") || "unknown").trim().slice(0, 100); }
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try { const originHost = new URL(origin).host; return originHost === (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host); } catch { return false; }
}
export async function rateLimit(key: string, limit: number, minutes: number) {
  const since = new Date(Date.now() - minutes * 60_000);
  const [result] = await db.select({ value: count() }).from(loginAttempts).where(and(eq(loginAttempts.key, key), gt(loginAttempts.createdAt, since)));
  if (result.value >= limit) return false;
  await db.insert(loginAttempts).values({ key });
  return true;
}
export async function createAdminSession(adminId: number) {
  const token = randomToken(); const expires = new Date(Date.now() + 8 * 60 * 60 * 1000);
  await db.insert(adminSessions).values({ tokenHash: hashToken(token), adminId, expiresAt: expires });
  (await cookies()).set("puja_admin", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires });
}
export async function getAdmin() {
  const token = (await cookies()).get("puja_admin")?.value;
  if (!token || token.length !== 64) return null;
  const [row] = await db.select({ id: admins.id, email: admins.email, role: admins.role }).from(adminSessions).innerJoin(admins, eq(adminSessions.adminId, admins.id)).where(and(eq(adminSessions.tokenHash, hashToken(token)), gt(adminSessions.expiresAt, new Date()))).limit(1);
  return row && row.role === "admin" ? row : null;
}
export async function destroyAdminSession() {
  const store = await cookies(); const token = store.get("puja_admin")?.value;
  if (token) await db.delete(adminSessions).where(eq(adminSessions.tokenHash, hashToken(token)));
  store.delete("puja_admin");
}
export async function lockSlot(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], date: string, slotId: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${date}:${slotId}`}))`);
}
