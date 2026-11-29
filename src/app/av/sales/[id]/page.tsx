import { notFound } from "next/navigation";

import { BillView } from "@/components/av/BillView";
import { getAvCatalog, getAvSale } from "@/lib/av/queries";

export const dynamic = "force-dynamic";

export default async function AvBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const saleId = Number(id);
  if (!Number.isInteger(saleId)) notFound();
  const [sale, catalog] = await Promise.all([getAvSale(saleId), getAvCatalog()]);
  if (!sale) notFound();
  return <BillView sale={sale} products={catalog.products} />;
}
