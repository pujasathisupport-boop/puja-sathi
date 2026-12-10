import { getPublicData } from "@/lib/data";
import { BookingLookup } from "@/components/booking";
export const dynamic = "force-dynamic";
export const metadata = { title: "Find your booking" };
export default async function Page() { return <BookingLookup data={await getPublicData()}/>; }
