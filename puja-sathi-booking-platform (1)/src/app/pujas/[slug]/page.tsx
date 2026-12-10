import { getPublicData } from "@/lib/data";
import { PujaDetail } from "@/components/site";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const data = await getPublicData(); const { slug } = await params; const puja = data.pujas.find(p => p.slug === slug); return { title: puja?.name || "Puja", description: puja?.description }; }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const data = await getPublicData(); const { slug } = await params; const puja = data.pujas.find(p => p.slug === slug); if (!puja) notFound(); return <PujaDetail data={data} puja={puja}/>; }
