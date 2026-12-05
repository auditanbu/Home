import { PurchaseForm } from "@/components/av/PurchaseForm";
import { getAvCatalog } from "@/lib/av/queries";

export const dynamic = "force-dynamic";

export default async function AvPurchasePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const params = await searchParams;
  const catalog = await getAvCatalog();
  return <PurchaseForm catalog={catalog} backTo={params.from === "stock" ? "/av/stock" : "/av"} />;
}
