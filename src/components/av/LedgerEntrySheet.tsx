"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { deleteLedgerEntry, saveLedgerEntry } from "@/lib/av/actions";
import { AV_MODES, KIND_LABEL, MODE_LABEL, type AvLedgerKind, type AvLedgerRowDTO, type AvPayMode } from "@/lib/av/types";
import { Chip, dateInputToIso, ErrorText, Field, INPUT_CLASS, isoToDateInput, parseAmount, PRIMARY_BUTTON, todayIst } from "./ui";

const KINDS: AvLedgerKind[] = ["SALE", "PURCHASE", "OTHER"];

/**
 * One cash-book line by hand — a sale without a bill, a payment, a plastic
 * box. A bill's own line is read-only here: it follows the bill.
 */
export function LedgerEntrySheet({ entry, onClose }: { entry: AvLedgerRowDTO | null; onClose: () => void }) {
  const [kind, setKind] = useState<AvLedgerKind>(entry?.kind ?? "OTHER");
  const [direction, setDirection] = useState<"in" | "out">(entry ? (entry.received > 0 ? "in" : "out") : "out");
  const [amount, setAmount] = useState(entry ? String(entry.received || entry.sent) : "");
  const [person, setPerson] = useState(entry?.person ?? "");
  const [mode, setMode] = useState<AvPayMode | null>(entry ? entry.mode : "CASH");
  const [date, setDate] = useState(entry ? isoToDateInput(entry.at) : todayIst());
  const [note, setNote] = useState(entry?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const locked = entry?.saleId != null;

  const pickKind = (next: AvLedgerKind) => {
    setKind(next);
    if (next === "SALE") setDirection("in");
    if (next === "PURCHASE") setDirection("out");
  };

  const submit = () => {
    setError(null);
    const value = parseAmount(amount);
    startTransition(async () => {
      const result = await saveLedgerEntry({
        id: entry?.id ?? null,
        at: dateInputToIso(date, entry?.at),
        kind,
        person,
        mode,
        received: direction === "in" ? value : 0,
        sent: direction === "out" ? value : 0,
        note,
      });
      if (!result.ok) setError(result.error);
      else onClose();
    });
  };

  const remove = () => {
    if (!entry) return;
    const extra = entry.stockLines > 0 ? " The stock it bought is taken back out too." : "";
    if (!window.confirm(`Delete this line?${extra}`)) return;
    startTransition(async () => {
      const result = await deleteLedgerEntry(entry.id);
      if (!result.ok) setError(result.error);
      else onClose();
    });
  };

  if (locked && entry) {
    return (
      <Sheet open onClose={onClose} title={`Bill #${entry.billNo}`} subtitle="This line follows its bill">
        <div className="space-y-4 pb-4">
          <p className="text-[15px] text-ios-label-2">
            To change the amount, customer or payment, edit the bill — this line updates with it.
          </p>
          <Link href={`/av/sales/${entry.saleId}`} className={`${PRIMARY_BUTTON} flex items-center justify-center`}>
            Open bill #{entry.billNo}
          </Link>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={entry ? "Edit entry" : "Cash book entry"}
      subtitle="A line in the statement"
      footer={
        <div className="space-y-2">
          <ErrorText error={error} />
          <button type="button" disabled={pending || !(parseAmount(amount) > 0)} onClick={submit} className={PRIMARY_BUTTON}>
            {pending ? "Saving…" : "Save"}
          </button>
          {entry ? (
            <button type="button" disabled={pending} onClick={remove} className="h-10 w-full text-[15px] font-medium text-ios-red">
              Delete entry
            </button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-5 pb-3">
        <Field label="Particulars">
          <div className="flex flex-wrap gap-2">
            {KINDS.map((option) => (
              <Chip key={option} active={kind === option} onClick={() => pickKind(option)}>
                {KIND_LABEL[option]}
              </Chip>
            ))}
          </div>
        </Field>
        <div className="flex gap-2">
          {(["in", "out"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDirection(option)}
              className={`h-10 flex-1 rounded-full text-[15px] font-medium transition active:scale-95 ${
                direction === option ? "bg-ios-blue text-white" : "bg-ios-surface-2 text-ios-label-2 ring-1 ring-inset ring-ios-separator"
              }`}
            >
              {option === "in" ? "Received" : "Sent"}
            </button>
          ))}
        </div>
        <div className="flex items-center rounded-ios bg-ios-surface-2 px-3 ring-1 ring-inset ring-ios-separator focus-within:ring-2 focus-within:ring-ios-blue">
          <span className="text-[22px] font-semibold text-ios-label-2">₹</span>
          <input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" aria-label="Amount" className="h-14 w-full bg-transparent px-2 text-[22px] font-semibold tabular-nums outline-none" />
        </div>
        <Field label="Person / for">
          <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="e.g. Kavya, Plastic box" aria-label="Person" className={INPUT_CLASS} />
        </Field>
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" className={INPUT_CLASS} />
        </Field>
        <Field label="Mode">
          <div className="flex flex-wrap gap-2">
            {AV_MODES.map((option) => (
              <Chip key={option} active={mode === option} onClick={() => setMode(mode === option ? null : option)}>
                {MODE_LABEL[option]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Note">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Pending, shipping charge" aria-label="Note" className={INPUT_CLASS} />
        </Field>
      </div>
    </Sheet>
  );
}
