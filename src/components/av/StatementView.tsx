"use client";

import Link from "next/link";
import { useState } from "react";

import { formatIsoDate } from "@/lib/dates";
import { inr, KIND_LABEL, MODE_LABEL, type AvLedgerRowDTO, type AvStatementDTO } from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { LedgerEntrySheet } from "./LedgerEntrySheet";
import { MonthSwitcher, PlusIcon } from "./ui";

/** The Statement sheet: every line of money in and out, with a running balance. */
export function StatementView({ statement }: { statement: AvStatementDTO }) {
  const [editing, setEditing] = useState<AvLedgerRowDTO | "new" | null>(null);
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

      <div className="flex justify-end">
        <MonthSwitcher monthKey={s.monthKey} basePath="/av/statement" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Opening", s.opening, ""],
          ["Received", s.totalReceived, "text-ios-green"],
          ["Sent", s.totalSent, "text-ios-red"],
          ["Closing", s.closing, s.closing < 0 ? "text-ios-red" : ""],
        ].map(([label, value, tone]) => (
          <div key={label as string} className="ios-card p-3">
            <p className="text-[12px] text-ios-label-2">{label}</p>
            <p className={`text-[18px] font-bold tabular-nums ${tone}`}>{inr(value as number)}</p>
          </div>
        ))}
      </div>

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
        Bills add their own line here when paid. Tap a line to edit it; a bill&apos;s line opens its{" "}
        <Link href="/av/sales" className="text-ios-blue">
          bill
        </Link>
        .
      </p>

      {editing ? (
        <LedgerEntrySheet key={editing === "new" ? "new" : editing.id} entry={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}
