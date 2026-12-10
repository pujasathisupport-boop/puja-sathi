import { getPublicData } from "@/lib/data";
import { BookingWizard } from "@/components/booking";
export const dynamic = "force-dynamic";
export const metadata = { title: "Book a puja" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { const q = await searchParams; const single = (v: string | string[] | undefined) => typeof v === "string" ? v : undefined; return <BookingWizard data={await getPublicData()} initialPuja={Number(single(q.puja)) || undefined} initialPackage={Number(single(q.package)) || undefined} initialBrahmin={Number(single(q.brahmin)) || undefined} event={single(q.event)}/>; }
