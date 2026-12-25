"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { formatIsoDate } from "@/lib/dates";
import { deleteLedgerEntry, getPurchase, saveLedgerEntry } from "@/lib/av/actions";
import {
  AV_MODES,
  inr,
  KIND_LABEL,
  MODE_LABEL,
  type AvLedgerKind,
  type AvLedgerRowDTO,
  type AvPayMode,
  type AvPurchaseDTO,
} from "@/lib/av/types";
import { safely } from "./safely";
import { Chip, dateInputToIso, ErrorText, Field, INPUT_CLASS, isoToDateInput, parseAmount, PRIMARY_BUTTON, todayIst } from "./ui";

const KINDS: AvLedgerKind[] = ["SALE", "PURCHASE", "OTHER"];

const SECONDARY_BUTTON =
  "flex h-12 w-full items-center justify-center rounded-ios bg-ios-surface-2 text-[16px] font-semibold text-ios-blue ring-1 ring-inset ring-ios-separator active:opacity-60";

/** Saved with items or courier lines: changed only from the purchase screen. */
function isPurchaseWithItems(entry: AvLedgerRowDTO): boolean {
  return (entry.kind === "PURCHASE" || entry.kind === "PURCHASE_RETURN") && (entry.stockLines > 0 || entry.extraLines > 0);
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-3.5 py-2.5">
      <span className="flex-none text-[14px] text-ios-label-2">{label}</span>
      <span className="min-w-0 text-right text-[15px] font-medium">{children}</span>
    </div>
  );
}

/** A line as saved, read-only; Edit opens the form (or the purchase screen). */
function EntryView({ entry, onClose, onEdit }: { entry: AvLedgerRowDTO; onClose: () => void; onEdit: () => void }) {
  const withItems = isPurchaseWithItems(entry);
  const [purchase, setPurchase] = useState<AvPurchaseDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!withItems) return;
    let live = true;
    safely(() => getPurchase(entry.id)).then((result) => {
      if (!live) return;
      if (result.ok) setPurchase(result.data.purchase);
      else setError(result.error);
    });
    return () => {
      live = false;
    };
  }, [entry.id, withItems]);

  const isIn = entry.received > 0;
  const editHref = `/av/purchase?id=${entry.parentId ?? entry.id}&from=statement`;
  const editLabel = entry.kind === "PURCHASE_RETURN" ? "Edit return" : "Edit purchase";

  return (
    <Sheet
      open
      onClose={onClose}
      title={entry.person ?? KIND_LABEL[entry.kind]}
      subtitle={`${KIND_LABEL[entry.kind]} · ${formatIsoDate(entry.at)}`}
      footer={
        entry.parentId ? (
          <Link href={editHref} className={SECONDARY_BUTTON}>
            Open the purchase
          </Link>
        ) : withItems ? (
          <Link href={editHref} className={`${PRIMARY_BUTTON} flex items-center justify-center`}>
            {editLabel}
          </Link>
        ) : (
          <button type="button" onClick={onEdit} className={PRIMARY_BUTTON}>
            Edit
          </button>
        )
      }
    >
      <div className="space-y-4 pb-3">
        <p className={`text-center text-[32px] font-bold tabular-nums ${isIn ? "text-ios-green" : "text-ios-red"}`}>
          {isIn ? `+${inr(entry.received)}` : `−${inr(entry.sent)}`}
        </p>
        <div className="divide-y divide-ios-separator rounded-ios bg-ios-surface-2 ring-1 ring-inset ring-ios-separator">
          <DetailRow label="Particulars">{KIND_LABEL[entry.kind]}</DetailRow>
          <DetailRow label={isIn ? "Received" : "Sent"}>{inr(isIn ? entry.received : entry.sent)}</DetailRow>
          {entry.person ? <DetailRow label="Person / for">{entry.person}</DetailRow> : null}
          <DetailRow label="Date">{formatIsoDate(entry.at)}</DetailRow>
          {entry.mode ? <DetailRow label="Mode">{MODE_LABEL[entry.mode]}</DetailRow> : null}
          {entry.note ? <DetailRow label="Note">{entry.note}</DetailRow> : null}
          <DetailRow label="Balance after">{inr(entry.balance)}</DetailRow>
        </div>

        {entry.parentId ? (
          <p className="text-[14px] text-ios-label-2">
            This charge was saved with a purchase. Open the purchase to change or remove it.
          </p>
        ) : null}

        {withItems ? (
          <section>
            <h3 className="pb-1.5 text-[13px] font-medium text-ios-label-2">
              {entry.kind === "PURCHASE_RETURN" ? "Items sent back" : "Items bought"}
            </h3>
            <ErrorText error={error} />
            {purchase === null ? (
              error ? null : <p className="text-[13px] text-ios-label-3">Loading…</p>
            ) : (
              <ul className="divide-y divide-ios-separator rounded-ios ring-1 ring-inset ring-ios-separator">
                {purchase.lines.map((line) => (
                  <li key={line.productId} className="flex items-center gap-3 px-3 py-2 text-[14px]">
                    <span className="w-14 flex-none font-semibold text-ios-blue">{line.code}</span>
                    <span className="min-w-0 flex-1 truncate">{line.label}</span>
                    <span className="flex-none tabular-nums text-ios-label-2">
                      {line.qty} × {inr(line.cost)}
                    </span>
                  </li>
                ))}
                {purchase.expenses.map((expense) => (
                  <li key={expense.id} className="flex items-center gap-3 px-3 py-2 text-[14px]">
                    <span className="min-w-0 flex-1 truncate text-ios-label-2">{expense.label}</span>
                    <span className="flex-none tabular-nums text-ios-red">−{inr(expense.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>
    </Sheet>
  );
}

/**
 * One cash-book line. A saved line opens read-only first, with Edit to
 * change it. A bill's own line follows the bill; a purchase saved with items
 * is changed on the purchase screen, so its stock stays in step.
 */
export function LedgerEntrySheet({ entry, onClose }: { entry: AvLedgerRowDTO | null; onClose: () => void }) {
  const [editing, setEditing] = useState(entry === null);
  if (entry && entry.saleId == null && !editing) {
    return <EntryView entry={entry} onClose={onClose} onEdit={() => setEditing(true)} />;
  }
  return <LedgerForm entry={entry} onClose={onClose} />;
}

function LedgerForm({ entry, onClose }: { entry: AvLedgerRowDTO | null; onClose: () => void }) {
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
      const result = await safely(() =>
        saveLedgerEntry({
          id: entry?.id ?? null,
          at: dateInputToIso(date, entry?.at),
          kind,
          person,
          mode,
          received: direction === "in" ? value : 0,
          sent: direction === "out" ? value : 0,
          note,
        }),
      );
      if (!result.ok) setError(result.error);
      else onClose();
    });
  };

  const remove = () => {
    if (!entry) return;
    const extra = entry.stockLines > 0 ? " The stock it bought is taken back out too." : "";
    if (!window.confirm(`Delete this line?${extra}`)) return;
    startTransition(async () => {
      const result = await safely(() => deleteLedgerEntry(entry.id));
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
