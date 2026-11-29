import { StockList } from "@/components/av/StockList";
import { getAvCatalog } from "@/lib/av/queries";

export const dynamic = "force-dynamic";

export default async function AvStockPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const params = await searchParams;
  const catalog = await getAvCatalog();
  return (
    <StockList
      categories={catalog.categories}
      products={catalog.products}
      initialFilter={params.filter === "low" ? "low" : undefined}
    />
  );
}
