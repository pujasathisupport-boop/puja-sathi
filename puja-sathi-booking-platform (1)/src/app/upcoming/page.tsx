import { getPublicData } from "@/lib/data";
import { UpcomingPage } from "@/components/site";
export const dynamic = "force-dynamic";
export const metadata = { title: "Upcoming pujas and celebrations" };
export default async function Page() { return <UpcomingPage data={await getPublicData()}/>; }
