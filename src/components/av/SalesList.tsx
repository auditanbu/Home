"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { formatIsoDate } from "@/lib/dates";
import { inr, MODE_LABEL, type AvProductDTO, type AvSaleDTO } from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { SaleSheet } from "./SaleSheet";
import { MonthSwitcher, PlusIcon } from "./ui";

export function SaleRow({ sale }: { sale: AvSaleDTO }) {
  const pieces = sale.items.reduce((sum, item) => sum + item.qty, 0);
  return (
    <li>
      <Link href={`/av/sales/${sale.id}`} className="ios-row active:bg-ios-surface-2">
        <span className="w-12 flex-none text-[13px] font-semibold text-ios-label-2">#{sale.billNo}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-medium">{sale.customerName ?? "Walk-in customer"}</span>
          <span className="block truncate text-[13px] text-ios-label-2">
            {formatIsoDate(sale.soldAt)} · {pieces} pc{pieces === 1 ? "" : "s"} · {sale.items.map((i) => i.code).join(", ")}
          </span>
        </span>
        <span className="flex-none text-right">
          <span className="block text-[15px] font-semibold tabular-nums">{inr(sale.total)}</span>
          <span className={`block text-[12px] ${sale.status === "PENDING" ? "font-medium text-ios-orange" : "text-ios-label-3"}`}>
            {sale.status === "PENDING" ? "Pending" : MODE_LABEL[sale.mode]}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function SalesList({
  monthKey,
  sales,
  pending,
  products,
}: {
  monthKey: string;
  sales: AvSaleDTO[];
  /** Every unpaid bill, whatever its month. */
  pending: AvSaleDTO[];
  products: AvProductDTO[];
}) {
  const router = useRouter();
  const [newOpen, setNewOpen] = useState(false);
  const total = sales.reduce((sum, s) => sum + s.total, 0);
  const profit = sales.reduce((sum, s) => sum + s.profit, 0);

  return (
    <div className="space-y-6 pb-4">
      <AvHeader title="Sales">
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          aria-label="New sale"
          title="New sale"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-ios-blue text-white shadow-ios active:scale-95"
        >
          <PlusIcon />
        </button>
      </AvHeader>

      {pending.length > 0 ? (
        <section>
          <h2 className="px-1 pb-2 text-[20px] font-semibold tracking-tight text-ios-orange">Payment pending</h2>
          <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
            {pending.map((sale) => (
              <SaleRow key={sale.id} sale={sale} />
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h2 className="text-[20px] font-semibold tracking-tight">Bills</h2>
          <MonthSwitcher monthKey={monthKey} basePath="/av/sales" />
        </div>
        {sales.length === 0 ? (
          <p className="ios-card p-5 text-[15px] text-ios-label-2">No bills this month.</p>
        ) : (
          <>
            <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
              {sales.map((sale) => (
                <SaleRow key={sale.id} sale={sale} />
              ))}
            </ul>
            <p className="px-1 pt-2 text-[13px] text-ios-label-2">
              {sales.length} bill{sales.length === 1 ? "" : "s"} · {inr(total)} · profit {inr(profit)}
            </p>
          </>
        )}
      </section>

      {newOpen ? (
        <SaleSheet
          products={products}
          sale={null}
          onClose={() => setNewOpen(false)}
          onSaved={(id) => {
            setNewOpen(false);
            router.push(`/av/sales/${id}`);
          }}
        />
      ) : null}
    </div>
  );
}
