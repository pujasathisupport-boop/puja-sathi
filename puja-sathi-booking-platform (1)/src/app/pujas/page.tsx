import { getPublicData } from "@/lib/data";
import { PujaCatalog } from "@/components/site";
export const dynamic = "force-dynamic";
export const metadata = { title: "Explore all pujas", description: "Find the perfect Hindu puja for your family, home and celebrations." };
export default async function Page() { return <PujaCatalog data={await getPublicData()}/>; }
