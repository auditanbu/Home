import { StatementView } from "@/components/av/StatementView";
import { getAvStatement, getAvStatementSummary } from "@/lib/av/queries";
import { monthKeyOf } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AvStatementPage({ searchParams }: { searchParams: Promise<{ month?: string; view?: string }> }) {
  const params = await searchParams;
  if (params.view === "total") {
    return <StatementView statement={null} summary={await getAvStatementSummary()} />;
  }
  const monthKey = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : monthKeyOf();
  return <StatementView statement={await getAvStatement(monthKey)} summary={null} />;
}
