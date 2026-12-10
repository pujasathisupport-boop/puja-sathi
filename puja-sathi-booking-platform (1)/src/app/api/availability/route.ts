import { availability } from "@/lib/booking";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const url = new URL(req.url); const date = url.searchParams.get("date") || ""; const priest = Number(url.searchParams.get("brahminId")) || undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Response.json({ error: "Choose a valid date." }, { status: 400 });
  return Response.json({ slots: await availability(date, priest) }, { headers: { "Cache-Control": "no-store" } });
}
