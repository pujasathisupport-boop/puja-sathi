import { getPublicData } from "@/lib/data";
import { Home } from "@/components/site";
export const dynamic = "force-dynamic";
export default async function HomePage() { return <Home data={await getPublicData()}/>; }
