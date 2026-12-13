"use client";

import Link from "next/link";
import { useState } from "react";

import { formatIsoDate, monthKeyToLabel } from "@/lib/dates";
import { inr, KIND_LABEL, MODE_LABEL, type AvLedgerRowDTO, type AvStatementDTO, type AvStatementSummaryDTO } from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { LedgerEntrySheet } from "./LedgerEntrySheet";
import { MonthSwitcher, PlusIcon } from "./ui";

function Totals({ opening, received, sent, closing }: { opening: number; received: number; sent: number; closing: number }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {(
        [
          ["Opening", opening, ""],
          ["Received", received, "text-ios-green"],
          ["Sent", sent, "text-ios-red"],
          ["Closing", closing, closing < 0 ? "text-ios-red" : ""],
        ] as const
      ).map(([label, value, tone]) => (
        <div key={label} className="ios-card p-3">
          <p className="text-[12px] text-ios-label-2">{label}</p>
          <p className={`text-[18px] font-bold tabular-nums ${tone}`}>{inr(value)}</p>
        </div>
      ))}
    </div>
  );
}

function ViewSwitch({ total, monthKey }: { total: boolean; monthKey?: string }) {
  const chip = (active: boolean) =>
    `h-9 rounded-full px-3.5 text-[14px] font-medium leading-9 ${
      active ? "bg-ios-blue text-white" : "bg-ios-surface-2 text-ios-label-2 ring-1 ring-inset ring-ios-separator"
    }`;
  return (
    <div className="flex gap-1.5">
      <Link href={monthKey ? `/av/statement?month=${monthKey}` : "/av/statement"} className={chip(!total)}>
        Month
      </Link>
      <Link href="/av/statement?view=total" className={chip(total)}>
        Total
      </Link>
    </div>
  );
}

/** All months: opening, received, sent and closing of each, then the totals. */
function SummaryView({ summary }: { summary: AvStatementSummaryDTO }) {
  const months = [...summary.months].reverse();
  return (
    <>
      <Totals opening={summary.opening} received={summary.totalReceived} sent={summary.totalSent} closing={summary.closing} />
      {months.length === 0 ? (
        <p className="ios-card p-5 text-[15px] text-ios-label-2">No entries yet.</p>
      ) : (
        <div className="ios-card overflow-x-auto">
          <table className="w-full text-[13px] tabular-nums sm:text-[14px]">
            <thead>
              <tr className="border-b border-ios-separator text-left text-[12px] text-ios-label-2">
                <th className="px-2 py-2 font-medium">Month</th>
                <th className="px-2 py-2 text-right font-medium">Opening</th>
                <th className="px-2 py-2 text-right font-medium">Received</th>
                <th className="px-2 py-2 text-right font-medium">Sent</th>
                <th className="px-2 py-2 text-right font-medium">Closing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ios-separator">
              {months.map((m) => (
                <tr key={m.monthKey}>
                  <td className="px-2 py-2.5">
                    <Link href={`/av/statement?month=${m.monthKey}`} className="font-semibold text-ios-blue">
                      {monthKeyToLabel(m.monthKey).replace(/ 20(\d\d)$/, " '$1")}
                    </Link>
                  </td>
                  <td className={`px-2 py-2.5 text-right ${m.opening < 0 ? "text-ios-red" : ""}`}>{inr(m.opening)}</td>
                  <td className="px-2 py-2.5 text-right text-ios-green">{inr(m.received)}</td>
                  <td className="px-2 py-2.5 text-right text-ios-red">{inr(m.sent)}</td>
                  <td className={`px-2 py-2.5 text-right font-semibold ${m.closing < 0 ? "text-ios-red" : ""}`}>{inr(m.closing)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-ios-separator font-bold">
                <td className="px-2 py-2.5">Total</td>
                <td className="px-2 py-2.5 text-right">{inr(summary.opening)}</td>
                <td className="px-2 py-2.5 text-right text-ios-green">{inr(summary.totalReceived)}</td>
                <td className="px-2 py-2.5 text-right text-ios-red">{inr(summary.totalSent)}</td>
                <td className={`px-2 py-2.5 text-right ${summary.closing < 0 ? "text-ios-red" : ""}`}>{inr(summary.closing)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="px-1 text-[13px] text-ios-label-3">Tap a month to see its entries.</p>
    </>
  );
}

/** The Statement sheet: every line of money in and out, with a running balance. */
export function StatementView({ statement, summary }: { statement: AvStatementDTO | null; summary: AvStatementSummaryDTO | null }) {
  const [editing, setEditing] = useState<AvLedgerRowDTO | "new" | null>(null);

  if (!statement) {
    return (
      <div className="space-y-5 pb-4">
        <AvHeader title="Statement">
          <button
            type="button"
            onClick={() => setEditing("new")}
            aria-label="Add entry"
            title="Add entry"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-ios-blue text-white shadow-ios active:scale-95"
          >
            <PlusIcon />
          </button>
        </AvHeader>
        <ViewSwitch total />
        {summary ? <SummaryView summary={summary} /> : null}
        {editing ? <LedgerEntrySheet key="new" entry={null} onClose={() => setEditing(null)} /> : null}
      </div>
    );
  }

  const s = statement;
  return (
    <div className="space-y-5 pb-4">
      <AvHeader title="Statement">
        <button
          type="button"
          onClick={() => setEditing("new")}
          aria-label="Add entry"
          title="Add entry"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-ios-blue text-white shadow-ios active:scale-95"
        >
          <PlusIcon />
        </button>
      </AvHeader>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ViewSwitch total={false} monthKey={s.monthKey} />
        <MonthSwitcher monthKey={s.monthKey} basePath="/av/statement" />
      </div>

      <Totals opening={s.opening} received={s.totalReceived} sent={s.totalSent} closing={s.closing} />

      {s.rows.length === 0 ? (
        <p className="ios-card p-5 text-[15px] text-ios-label-2">No entries this month.</p>
      ) : (
        <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
          {s.rows.map((row) => (
            <li key={row.id}>
              <button type="button" onClick={() => setEditing(row)} className="ios-row w-full text-left active:bg-ios-surface-2">
                <span className="w-16 flex-none text-[13px] text-ios-label-2">{formatIsoDate(row.at).replace(/ \d{4}$/, "")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{row.person ?? KIND_LABEL[row.kind]}</span>
                  <span className="block truncate text-[12px] text-ios-label-2">
                    {KIND_LABEL[row.kind]}
                    {row.mode ? ` · ${MODE_LABEL[row.mode]}` : ""}
                    {row.billNo ? ` · Bill #${row.billNo}` : ""}
                    {row.note && !row.billNo ? ` · ${row.note}` : ""}
                    {row.stockLines > 0 ? ` · ${row.stockLines} item${row.stockLines === 1 ? "" : "s"}` : ""}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <span className={`block text-[15px] font-semibold tabular-nums ${row.received > 0 ? "text-ios-green" : "text-ios-red"}`}>
                    {row.received > 0 ? `+${inr(row.received)}` : `−${inr(row.sent)}`}
                  </span>
                  <span className="block text-[11px] tabular-nums text-ios-label-3">Bal {inr(row.balance)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="px-1 text-[13px] text-ios-label-3">
        Bills add their own line here when paid. Tap a line to see it, then Edit to change it; a bill&apos;s line opens its{" "}
        <Link href="/av/sales" className="text-ios-blue">
          bill
        </Link>
        , a purchase opens the purchase screen.
      </p>

      {editing ? (
        <LedgerEntrySheet key={editing === "new" ? "new" : editing.id} entry={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}
