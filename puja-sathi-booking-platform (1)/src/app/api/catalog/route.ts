import { getPublicData } from "@/lib/data";
export const dynamic = "force-dynamic";
export async function GET() { return Response.json(await getPublicData(), { headers: { "Cache-Control": "no-store" } }); }
