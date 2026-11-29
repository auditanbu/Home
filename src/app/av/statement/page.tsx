import { StatementView } from "@/components/av/StatementView";
import { getAvStatement } from "@/lib/av/queries";
import { monthKeyOf } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AvStatementPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const monthKey = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : monthKeyOf();
  return <StatementView statement={await getAvStatement(monthKey)} />;
}
