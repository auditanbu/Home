import { AvDashboard } from "@/components/av/AvDashboard";
import { getAvCatalog, getAvDashboard } from "@/lib/av/queries";
import { monthKeyOf } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AvPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const monthKey = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : monthKeyOf();
  const [dashboard, catalog] = await Promise.all([getAvDashboard(monthKey), getAvCatalog()]);
  return <AvDashboard dashboard={dashboard} products={catalog.products} />;
}
