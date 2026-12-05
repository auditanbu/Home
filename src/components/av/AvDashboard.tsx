"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AdminLoginButton } from "@/components/AdminLoginButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { avProductLabel, inr, type AvCatalog, type AvDashboardDTO } from "@/lib/av/types";
import { LedgerEntrySheet } from "./LedgerEntrySheet";
import { PurchaseSheet } from "./PurchaseSheet";
import { SaleSheet } from "./SaleSheet";
import { SaleRow } from "./SalesList";
import { MonthSwitcher, PlusIcon } from "./ui";

export function AvHeader({ title, eyebrow, children }: { title: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-2">
      <div className="min-w-0">
        <p className="text-[13px] font-medium uppercase tracking-wide text-ios-label-2">{eyebrow ?? "AV Collections"}</p>
        <h1 className="truncate text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
      </div>
      <div className="flex flex-none items-center gap-2">
        {children}
        <AdminLoginButton />
        <ThemeToggle />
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
  const [open, setOpen] = useState<"sale" | "purchase" | "entry" | null>(null);
  const d = dashboard;

  return (
    <div className="space-y-6 pb-4">
      <AvHeader title="Dashboard">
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

      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => setOpen("sale")} className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">🧾</span>New sale
        </button>
        <button type="button" onClick={() => setOpen("purchase")} className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">📦</span>Purchase
        </button>
        <button type="button" onClick={() => setOpen("entry")} className="ios-card flex flex-col items-center gap-1 py-3 text-[14px] font-semibold text-ios-blue active:scale-[0.98]">
          <span className="text-[22px]">✏️</span>Cash entry
        </button>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[20px] font-semibold tracking-tight">Month</h2>
          <MonthSwitcher monthKey={d.monthKey} basePath="/av" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Sales received" value={inr(d.salesReceived)} sub={`Cash ${inr(d.cashIn)} · G Pay ${inr(d.gpayIn)}`} />
          <Stat label="Profit on bills" value={inr(d.profit)} sub={`${d.billCount} bill${d.billCount === 1 ? "" : "s"}`} tone="green" />
          <Stat label="Purchases" value={inr(d.purchasesSent)} sub="Paid out this month" />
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
        <Link href="/av/sales" className="ios-card flex items-center justify-between p-4 active:scale-[0.99]">
          <span>
            <span className="block text-[15px] font-semibold text-ios-orange">Payments pending</span>
            <span className="text-[13px] text-ios-label-2">
              {d.pendingCount} bill{d.pendingCount === 1 ? "" : "s"} not paid yet
            </span>
          </span>
          <span className="text-[20px] font-bold tabular-nums text-ios-orange">{inr(d.pendingTotal)}</span>
        </Link>
      ) : null}

      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h2 className="text-[20px] font-semibold tracking-tight">Recent bills</h2>
          <Link href={`/av/sales?month=${d.monthKey}`} className="text-[14px] font-medium text-ios-blue">
            All bills
          </Link>
        </div>
        {d.recentSales.length === 0 ? (
          <p className="ios-card p-5 text-[15px] text-ios-label-2">No bills this month yet. Tap New sale to make one.</p>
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
      {open === "purchase" ? <PurchaseSheet catalog={catalog} onClose={() => setOpen(null)} /> : null}
      {open === "entry" ? <LedgerEntrySheet entry={null} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
