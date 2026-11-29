import { SalesList } from "@/components/av/SalesList";
import { getAvCatalog, getAvPendingSales, getAvSales } from "@/lib/av/queries";
import { monthKeyOf } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AvSalesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const monthKey = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : monthKeyOf();
  const [sales, pending, catalog] = await Promise.all([getAvSales(monthKey), getAvPendingSales(), getAvCatalog()]);
  return <SalesList monthKey={monthKey} sales={sales} pending={pending} products={catalog.products} />;
}
