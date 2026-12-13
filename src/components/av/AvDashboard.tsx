"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AdminLoginButton } from "@/components/AdminLoginButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { monthKeyOf } from "@/lib/dates";
import { avProductLabel, inr, type AvCatalog, type AvDashboardDTO } from "@/lib/av/types";
import { LedgerEntrySheet } from "./LedgerEntrySheet";
import { SaleSheet } from "./SaleSheet";
import { SaleRow } from "./SalesList";
import { MonthSwitcher, PlusIcon } from "./ui";

/**
 * Title on the left, the page's own buttons on the right. The admin lock and
 * dark-mode switch sit only on the AV home page (as on the app's Home), so
 * every other page has just its one action button.
 */
export function AvHeader({
  title,
  eyebrow,
  children,
  utilities = false,
}: {
  title: string;
  eyebrow?: string;
  children?: React.ReactNode;
  /** Show the admin lock and dark-mode switch: the home page only. */
  utilities?: boolean;
}) {
  return (
    <header className="flex items-end justify-between gap-3 pt-2">
      <div className="min-w-0">
        <p className="text-[13px] font-medium uppercase tracking-wide text-ios-label-2">{eyebrow ?? "AV Collections"}</p>
        <h1 className="truncate text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
      </div>
      <div className="flex flex-none items-center gap-2">
        {children}
        {utilities ? (
          <>
            <AdminLoginButton />
            <ThemeToggle />
          </>
        ) : null}
      </div>
    </header>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "green" | "red" | "orange" }) {
  const color = tone === "green" ? "text-ios-green" : tone === "red" ? "text-ios-red" : tone === "orange" ? "text-ios-orange" : "";
  return (
    <div className="ios-card p-4">
      <p className="text-[13px] font-medium text-ios-label-2">{label}</p>
      <p className={`pt-0.5 text-[22px] font-bold tabular-nums tracking-tight ${color}`}>{value}</p>
      {sub ? <p className="text-[12px] text-ios-label-3">{sub}</p> : null}
    </div>
  );
}

export function AvDashboard({ dashboard, catalog }: { dashboard: AvDashboardDTO; catalog: AvCatalog }) {
  const { products } = catalog;
  const router = useRouter();
  const [open, setOpen] = useState<"sale" | "entry" | null>(null);
  const d = dashboard;

  return (
    <div className="space-y-6 pb-4">
      <AvHeader title="Dashboard" utilities>
        <button
          type="button"
          onClick={() => setOpen("sale")}
          aria-label="New sale"
          title="New sale"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-ios-blue text-white shadow-ios active:scale-95"
        >
          <PlusIcon />
        </button>
      </AvHeader>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setOpen("sale")} className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">🧾</span>New sale
        </button>
        <Link href="/av/purchase" className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">📦</span>Purchase
        </Link>
        <Link href="/av/purchase?type=return" className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">↩️</span>Purchase return
        </Link>
        <button type="button" onClick={() => setOpen("entry")} className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">✏️</span>Cash entry
        </button>
      </div>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex gap-1.5">
            <Link
              href="/av"
              aria-current={d.monthKey === null ? "page" : undefined}
              className={`h-9 rounded-full px-3.5 text-[14px] font-medium leading-9 ${d.monthKey === null ? "bg-ios-blue text-white" : "bg-ios-surface-2 text-ios-label-2 ring-1 ring-inset ring-ios-separator"}`}
            >
              Total
            </Link>
            <Link
              href={`/av?month=${d.monthKey ?? monthKeyOf()}`}
              aria-current={d.monthKey !== null ? "page" : undefined}
              className={`h-9 rounded-full px-3.5 text-[14px] font-medium leading-9 ${d.monthKey !== null ? "bg-ios-blue text-white" : "bg-ios-surface-2 text-ios-label-2 ring-1 ring-inset ring-ios-separator"}`}
            >
              Month
            </Link>
          </div>
          {d.monthKey ? <MonthSwitcher monthKey={d.monthKey} basePath="/av" /> : null}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Sales received" value={inr(d.salesReceived)} sub={`Cash ${inr(d.cashIn)} · G Pay ${inr(d.gpayIn)}`} />
          <Stat label="Profit on bills" value={inr(d.profit)} sub={`${d.billCount} bill${d.billCount === 1 ? "" : "s"}`} tone="green" />
          <Stat
            label="Purchases"
            value={inr(d.purchasesSent)}
            sub={d.returnsReceived > 0 ? `After ${inr(d.returnsReceived)} returns` : d.monthKey ? "Paid out this month" : "Paid out, all time"}
          />
          <Stat label="Cash book balance" value={inr(d.balance)} sub="All time, received − sent" tone={d.balance < 0 ? "red" : undefined} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="px-1 text-[20px] font-semibold tracking-tight">Stock</h2>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Pieces in stock" value={d.stockPieces.toLocaleString("en-IN")} sub={`Worth ${inr(d.stockRetail)} at selling price`} />
          <Stat label="Stock at cost" value={inr(d.stockCost)} sub={`${inr(d.stockRetail - d.stockCost)} margin in stock`} />
        </div>
      </section>

      {d.pendingCount > 0 ? (
        <Link href="/av/reports" className="ios-card flex items-center justify-between p-4 active:scale-[0.99]">
          <span>
            <span className="block text-[15px] font-semibold text-ios-orange">Payments pending</span>
            <span className="text-[13px] text-ios-label-2">
              {d.pendingCount} bill{d.pendingCount === 1 ? "" : "s"} not paid yet · send reminders
            </span>
          </span>
          <span className="text-[20px] font-bold tabular-nums text-ios-orange">{inr(d.pendingTotal)}</span>
        </Link>
      ) : null}

      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h2 className="text-[20px] font-semibold tracking-tight">Recent bills</h2>
          <Link href={d.monthKey ? `/av/sales?month=${d.monthKey}` : "/av/sales"} className="text-[14px] font-medium text-ios-blue">
            All bills
          </Link>
        </div>
        {d.recentSales.length === 0 ? (
          <p className="ios-card p-5 text-[15px] text-ios-label-2">
            {d.monthKey ? "No bills this month yet." : "No bills yet."} Tap New sale to make one.
          </p>
        ) : (
          <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
            {d.recentSales.map((sale) => (
              <SaleRow key={sale.id} sale={sale} />
            ))}
          </ul>
        )}
      </section>

      {d.lowStock.length > 0 ? (
        <section>
          <div className="flex items-center justify-between px-1 pb-2">
            <h2 className="text-[20px] font-semibold tracking-tight">Running low</h2>
            <Link href="/av/stock?filter=low" className="text-[14px] font-medium text-ios-blue">
              See all
            </Link>
          </div>
          <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
            {d.lowStock.slice(0, 8).map((p) => (
              <li key={p.id} className="ios-row">
                <span className="w-14 flex-none text-[13px] font-semibold text-ios-blue">{p.code}</span>
                <span className="min-w-0 flex-1 truncate text-[15px]">{avProductLabel(p)}</span>
                <span className={`flex-none text-[14px] font-semibold ${p.stockQty === 0 ? "text-ios-red" : "text-ios-orange"}`}>
                  {p.stockQty === 0 ? "Sold out" : `${p.stockQty} left`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {open === "sale" ? (
        <SaleSheet
          products={products}
          sale={null}
          onClose={() => setOpen(null)}
          onSaved={(id) => {
            setOpen(null);
            router.push(`/av/sales/${id}`);
          }}
        />
      ) : null}
      {open === "entry" ? <LedgerEntrySheet entry={null} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
