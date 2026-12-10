import { getAdmin } from "@/lib/security";
import { AdminPortal } from "@/components/admin";
export const dynamic = "force-dynamic";
export const metadata = { title: "Admin portal", robots: { index: false, follow: false } };
export default async function Page() { return <AdminPortal initialAuthenticated={!!(await getAdmin())}/>; }
