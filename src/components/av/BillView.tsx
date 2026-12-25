"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { formatIsoDate } from "@/lib/dates";
import { deleteSale, markSalePaid } from "@/lib/av/actions";
import { downloadBillPdf, SHOP_NAME, whatsappLink } from "@/lib/av/bill";
import { AV_MODES, avProductLabel, inr, MODE_LABEL, type AvPayMode, type AvProductDTO, type AvSaleDTO } from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { safely } from "./safely";
import { SaleSheet } from "./SaleSheet";
import { Chip, ErrorText } from "./ui";

export function BillView({ sale, products }: { sale: AvSaleDTO; products: AvProductDTO[] }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [payMode, setPayMode] = useState<AvPayMode>(sale.mode);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const remove = () => {
    if (!window.confirm(`Delete bill #${sale.billNo}? Its items go back into stock and its cash-book line is removed.`)) return;
    startTransition(async () => {
      const result = await safely(() => deleteSale(sale.id));
      if (!result.ok) setError(result.error);
      else router.push("/av/sales");
    });
  };

  const markPaid = () =>
    startTransition(async () => {
      const result = await safely(() => markSalePaid(sale.id, payMode));
      if (!result.ok) setError(result.error);
      else router.refresh();
    });

  return (
    <div className="space-y-5 pb-4">
      <div>
        <Link href="/av/sales" className="text-[15px] font-medium text-ios-blue">
          ‹ Sales
        </Link>
      </div>
      <AvHeader title={`Bill #${sale.billNo}`} eyebrow={formatIsoDate(sale.soldAt)} />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => downloadBillPdf(sale)}
          className="ios-card flex h-12 items-center justify-center gap-2 text-[15px] font-semibold text-ios-blue active:scale-[0.98]"
        >
          ⬇ PDF bill
        </button>
        <a
          href={whatsappLink(sale)}
          target="_blank"
          rel="noopener noreferrer"
          className="ios-card flex h-12 items-center justify-center gap-2 text-[15px] font-semibold text-[#1DA851] active:scale-[0.98]"
        >
          WhatsApp
        </a>
      </div>

      {/* The bill as the customer sees it. */}
      <article className="ios-card overflow-hidden">
        <div className="bg-[#b0266e] px-5 py-4 text-white">
          <p className="text-[20px] font-bold tracking-tight">{SHOP_NAME}</p>
          <p className="text-[13px] opacity-90">
            Bill #{sale.billNo} · {formatIsoDate(sale.soldAt)}
          </p>
        </div>
        <div className="space-y-3 p-5">
          {sale.customerName || sale.customerPhone ? (
            <p className="text-[15px]">
              <span className="text-ios-label-2">To </span>
              <span className="font-medium">{[sale.customerName, sale.customerPhone].filter(Boolean).join(" · ")}</span>
            </p>
          ) : null}
          <ul className="divide-y divide-ios-separator">
            {sale.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{avProductLabel(item)}</span>
                  <span className="text-[13px] text-ios-label-2">
                    {item.code} · {item.qty} × {inr(item.unitPrice)}
                  </span>
                </span>
                <span className="flex-none text-[15px] font-semibold tabular-nums">{inr(item.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 border-t border-ios-separator pt-3 text-[15px]">
            {sale.discount > 0 || sale.shipping > 0 ? (
              <div className="flex justify-between">
                <dt className="text-ios-label-2">Subtotal</dt>
                <dd className="tabular-nums">{inr(sale.subtotal)}</dd>
              </div>
            ) : null}
            {sale.discount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-ios-label-2">Discount</dt>
                <dd className="tabular-nums">−{inr(sale.discount)}</dd>
              </div>
            ) : null}
            {sale.shipping > 0 ? (
              <div className="flex justify-between">
                <dt className="text-ios-label-2">Shipping</dt>
                <dd className="tabular-nums">{inr(sale.shipping)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between pt-1 text-[19px] font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{inr(sale.total)}</dd>
            </div>
          </dl>
          <p className={`text-[14px] font-medium ${sale.status === "PAID" ? "text-ios-green" : "text-ios-orange"}`}>
            {sale.status === "PAID" ? `Paid by ${MODE_LABEL[sale.mode]}` : "Payment pending"}
          </p>
          {sale.note ? <p className="text-[14px] text-ios-label-2">Note: {sale.note}</p> : null}
        </div>
      </article>

      {sale.status === "PENDING" ? (
        <section className="ios-card space-y-3 p-4">
          <h2 className="text-[16px] font-semibold">Received the money?</h2>
          <div className="flex flex-wrap gap-2">
            {AV_MODES.map((option) => (
              <Chip key={option} active={payMode === option} onClick={() => setPayMode(option)}>
                {MODE_LABEL[option]}
              </Chip>
            ))}
          </div>
          <button type="button" disabled={pending} onClick={markPaid} className="h-11 w-full rounded-ios bg-ios-green text-[15px] font-semibold text-white disabled:opacity-50">
            Mark paid today
          </button>
        </section>
      ) : null}

      <p className="px-1 text-[13px] text-ios-label-2">
        Profit on this bill: <span className="font-semibold text-ios-green">{inr(sale.profit)}</span>{" "}(only you see this — it is not on the customer&apos;s bill)
      </p>

      <ErrorText error={error} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEditOpen(true)} className="ios-card h-11 text-[15px] font-semibold text-ios-blue">
          Edit bill
        </button>
        <button type="button" disabled={pending} onClick={remove} className="ios-card h-11 text-[15px] font-semibold text-ios-red disabled:opacity-50">
          Delete bill
        </button>
      </div>

      {editOpen ? (
        <SaleSheet
          products={products}
          sale={sale}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
