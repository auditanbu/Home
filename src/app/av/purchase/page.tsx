import { notFound } from "next/navigation";

import { PurchaseForm } from "@/components/av/PurchaseForm";
import { getAvCatalog, getAvPurchase } from "@/lib/av/queries";

export const dynamic = "force-dynamic";

const BACK: Record<string, string> = { stock: "/av/stock", statement: "/av/statement" };

/**
 * /av/purchase                  a new purchase
 * /av/purchase?type=return      a new purchase return
 * /av/purchase?id=12            edit a saved purchase or return
 */
export default async function AvPurchasePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; id?: string; type?: string }>;
}) {
  const params = await searchParams;
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null;
  const [catalog, existing] = await Promise.all([getAvCatalog(), id ? getAvPurchase(id) : null]);
  if (id && !existing) notFound();
  const kind = existing?.kind ?? (params.type === "return" ? "PURCHASE_RETURN" : "PURCHASE");
  return <PurchaseForm catalog={catalog} existing={existing} kind={kind} backTo={BACK[params.from ?? ""] ?? "/av"} />;
}
