"use client";

import Link from "next/link";
import { useState } from "react";

import { formatIsoDate } from "@/lib/dates";
import { reminderMessage, whatsappTo } from "@/lib/av/bill";
import { inr, type AvProfitRowDTO, type AvReportsDTO } from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { Chip } from "./ui";

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="flex items-baseline justify-between px-1 pb-2">
      <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
      {detail ? <span className="text-[14px] font-semibold tabular-nums text-ios-label-2">{detail}</span> : null}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="ios-card p-5 text-[15px] text-ios-label-2">{children}</p>;
}

function ProfitTable({ rows, firstColumn }: { rows: AvProfitRowDTO[]; firstColumn: string }) {
  return (
    <div className="ios-card overflow-x-auto">
      <table className="w-full text-[13px] tabular-nums sm:text-[14px]">
        <thead>
          <tr className="border-b border-ios-separator text-left text-[12px] text-ios-label-2">
            <th className="px-2 py-2 font-medium">{firstColumn}</th>
            <th className="px-2 py-2 text-right font-medium">Sold</th>
            <th className="px-2 py-2 text-right font-medium">Sales</th>
            <th className="px-2 py-2 text-right font-medium">Profit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ios-separator">
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="max-w-[10rem] truncate px-2 py-2.5">
                {firstColumn === "Item" ? <span className="font-semibold text-ios-blue">{row.key} </span> : null}
                {firstColumn === "Item" ? <span className="text-ios-label-2">{row.label}</span> : row.label}
              </td>
              <td className="px-2 py-2.5 text-right">{row.qty}</td>
              <td className="px-2 py-2.5 text-right">{inr(row.revenue)}</td>
              <td className={`px-2 py-2.5 text-right font-semibold ${row.profit < 0 ? "text-ios-red" : "text-ios-green"}`}>{inr(row.profit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Customer dues, suppliers, profit and slow stock, with the Excel download. */
export function ReportsView({ reports }: { reports: AvReportsDTO }) {
  const r = reports;
  const [profitBy, setProfitBy] = useState<"category" | "item">("category");
  const [showAllItems, setShowAllItems] = useState(false);
  const items = showAllItems ? r.topProducts : r.topProducts.slice(0, 10);

  return (
    <div className="space-y-7 pb-4">
      <AvHeader title="Reports" eyebrow="AV Collections · all time">
        <a
          href="/av/export"
          download
          className="flex h-9 items-center gap-1.5 rounded-full bg-ios-green px-3.5 text-[14px] font-semibold text-white shadow-ios active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
            <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Excel
        </a>
      </AvHeader>

      {/* Customer dues */}
      <section>
        <SectionTitle title="Customer dues" detail={r.dues.length ? inr(r.duesTotal) : undefined} />
        {r.dues.length === 0 ? (
          <Empty>No pending payments. Every bill is paid.</Empty>
        ) : (
          <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
            {r.dues.map((due) => (
              <li key={`${due.phone ?? ""}${due.name}`} className="space-y-1.5 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[16px] font-semibold">{due.name}</span>
                    <span className="block text-[13px] text-ios-label-2">
                      {due.bills.length} bill{due.bills.length === 1 ? "" : "s"} · oldest {due.oldestDays} day{due.oldestDays === 1 ? "" : "s"} ago
                      {due.phone ? ` · ${due.phone}` : " · no phone"}
                    </span>
                  </span>
                  <span className={`flex-none text-[17px] font-bold tabular-nums ${due.oldestDays > 30 ? "text-ios-red" : "text-ios-orange"}`}>
                    {inr(due.total)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                  {due.bills.map((bill) => (
                    <Link key={bill.id} href={`/av/sales/${bill.id}`} className="text-ios-blue">
                      #{bill.billNo} · {formatIsoDate(bill.soldAt).replace(/ \d{4}$/, "")} · {inr(bill.total)}
                    </Link>
                  ))}
                  <a
                    href={whatsappTo(due.phone, reminderMessage(due))}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto flex h-8 items-center rounded-full bg-ios-green px-3 text-[13px] font-semibold text-white active:scale-95"
                  >
                    Remind on WhatsApp
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Profit */}
      <section>
        <SectionTitle title="Profit on bills" detail={inr(r.totalProfit)} />
        <div className="flex gap-2 px-1 pb-2">
          <Chip active={profitBy === "category"} onClick={() => setProfitBy("category")}>
            By type
          </Chip>
          <Chip active={profitBy === "item"} onClick={() => setProfitBy("item")}>
            By item
          </Chip>
        </div>
        {r.byCategory.length === 0 ? (
          <Empty>No bills yet — profit shows here once items are sold.</Empty>
        ) : profitBy === "category" ? (
          <ProfitTable rows={r.byCategory} firstColumn="Type" />
        ) : (
          <>
            <ProfitTable rows={items} firstColumn="Item" />
            {r.topProducts.length > 10 ? (
              <button type="button" onClick={() => setShowAllItems(!showAllItems)} className="px-1 pt-2 text-[14px] font-medium text-ios-blue">
                {showAllItems ? "Show top 10" : `Show all ${r.topProducts.length}`}
              </button>
            ) : null}
          </>
        )}
        {r.discounts > 0 ? (
          <p className="px-1 pt-2 text-[13px] text-ios-label-3">Total is after {inr(r.discounts)} of bill discounts.</p>
        ) : null}
      </section>

      {/* Slow stock */}
      <section>
        <SectionTitle
          title="Slow-moving stock"
          detail={r.slow.length ? `${inr(r.slow.reduce((sum, s) => sum + s.valueAtCost, 0))} at cost` : undefined}
        />
        {r.slow.length === 0 ? (
          <Empty>Nothing on the shelf has gone {r.slowDays} days without a sale.</Empty>
        ) : (
          <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
            {r.slow.map((item) => (
              <li key={item.id} className="ios-row">
                <span className="w-14 flex-none text-[13px] font-semibold text-ios-blue">{item.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{item.label}</span>
                  <span className="block text-[12px] text-ios-label-2">
                    {item.lastSoldAt ? `Last sold ${formatIsoDate(item.lastSoldAt)}` : "Never sold"} · {item.idleDays} days
                  </span>
                </span>
                <span className="flex-none text-right">
                  <span className="block text-[15px] font-semibold tabular-nums">{item.stockQty} left</span>
                  <span className="block text-[12px] tabular-nums text-ios-label-3">{inr(item.valueAtCost)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="px-1 pt-2 text-[13px] text-ios-label-3">In stock with no sale for {r.slowDays}+ days — worth a discount or a combo offer.</p>
      </section>

      {/* Suppliers */}
      <section>
        <SectionTitle title="Suppliers" />
        {r.suppliers.length === 0 ? (
          <Empty>No purchases yet.</Empty>
        ) : (
          <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
            {r.suppliers.map((s) => (
              <li key={s.name} className="space-y-1 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[16px] font-semibold">{s.name}</span>
                  <span className="flex-none text-[17px] font-bold tabular-nums">{inr(s.net)}</span>
                </div>
                <p className="text-[13px] text-ios-label-2">
                  {s.purchaseCount} purchase{s.purchaseCount === 1 ? "" : "s"} {inr(s.purchases)}
                  {s.charges > 0 ? ` · courier/travel ${inr(s.charges)}` : ""}
                  {s.returnCount > 0 ? ` · ${s.returnCount} return${s.returnCount === 1 ? "" : "s"} −${inr(s.returns)}` : ""}
                </p>
                <p className="text-[12px] text-ios-label-3">
                  {s.piecesIn > 0 ? `${s.piecesIn} pcs in` : "Pieces not recorded (from Excel)"}
                  {s.piecesOut > 0 ? ` · ${s.piecesOut} sent back` : ""} · last {formatIsoDate(s.lastAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="px-1 pt-2 text-[13px] text-ios-label-3">Net = purchases + courier/travel − returns.</p>
      </section>
    </div>
  );
}
