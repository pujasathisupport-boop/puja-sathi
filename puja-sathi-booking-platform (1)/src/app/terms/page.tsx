import { getPublicData } from "@/lib/data";
import { TermsPage } from "@/components/site";
export const dynamic = "force-dynamic";
export const metadata = { title: "Terms and privacy" };
export default async function Page() { return <TermsPage data={await getPublicData()}/>; }
