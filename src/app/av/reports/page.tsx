import { ReportsView } from "@/components/av/ReportsView";
import { getAvReports } from "@/lib/av/queries";

export const dynamic = "force-dynamic";

export default async function AvReportsPage() {
  return <ReportsView reports={await getAvReports()} />;
}
