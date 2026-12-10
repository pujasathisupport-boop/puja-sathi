import { getPublicData } from "@/lib/data";
import { BrahminsPage } from "@/components/site";
export const dynamic = "force-dynamic";
export const metadata = { title: "Our Brahmins", description: "Meet experienced Brahmins for your puja and family ceremonies." };
export default async function Page() { return <BrahminsPage data={await getPublicData()}/>; }
