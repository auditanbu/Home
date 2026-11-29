"use client";

import { useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { savePurchase } from "@/lib/av/actions";
import { AV_MODES, avProductLabel, inr, MODE_LABEL, type AvPayMode, type AvProductDTO } from "@/lib/av/types";
import { Chip, dateInputToIso, ErrorText, Field, INPUT_CLASS, parseAmount, PRIMARY_BUTTON, QtyStepper, SearchIcon, todayIst } from "./ui";

type Line = { productId: number; qty: number; cost: string };

/**
 * Stock bought in: the payment goes into the cash book as Sent, and each
 * picked product's stock goes up. New designs are added on the Stock page
 * first (with an opening stock of 0), then bought in here.
 */
export function PurchaseSheet({ products, onClose }: { products: AvProductDTO[]; onClose: () => void }) {
  const [person, setPerson] = useState("Praveen Stores, Erode");
  const [date, setDate] = useState(todayIst());
  const [mode, setMode] = useState<AvPayMode>("GPAY");
  const [lines, setLines] = useState<Line[]>([]);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byId = new Map(products.map((p) => [p.id, p]));
  const picked = new Set(lines.map((l) => l.productId));
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? products
        .filter((p) => p.isActive && !picked.has(p.id))
        .filter((p) => `${p.code} ${p.categoryName} ${p.description ?? ""}`.toLowerCase().includes(needle))
        .slice(0, 10)
    : [];
  const worked = lines.reduce((sum, line) => sum + line.qty * parseAmount(line.cost), 0);
  const paid = amount.trim() ? parseAmount(amount) : worked;

  const update = (productId: number, patch: Partial<Line>) =>
    setLines((current) => current.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await savePurchase({
        at: dateInputToIso(date),
        person,
        mode,
        amount: amount.trim() ? parseAmount(amount) : null,
        note,
        lines: lines.map((l) => ({ productId: l.productId, qty: l.qty, purchasePrice: parseAmount(l.cost) })),
      });
      if (!result.ok) setError(result.error);
      else onClose();
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Purchase"
      subtitle="Money out, stock in"
      footer={
        <div className="space-y-2">
          <ErrorText error={error} />
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-ios-label-2">{lines.reduce((s, l) => s + l.qty, 0)} pcs into stock</span>
            <span className="text-[20px] font-bold tabular-nums">{inr(paid)}</span>
          </div>
          <button type="button" disabled={pending || !(paid > 0)} onClick={submit} className={PRIMARY_BUTTON}>
            {pending ? "Saving…" : "Save purchase"}
          </button>
        </div>
      }
    >
      <div className="space-y-5 pb-3">
        <Field label="Bought from">
          <input value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Bought from" className={INPUT_CLASS} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" className={INPUT_CLASS} />
          </Field>
          <Field label="Paid ₹" hint={lines.length > 0 && !amount.trim() ? "Worked out from the items" : undefined}>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={worked ? String(worked) : "0"} aria-label="Amount paid" className={INPUT_CLASS} />
          </Field>
        </div>
        <Field label="Payment">
          <div className="flex flex-wrap gap-2">
            {AV_MODES.map((option) => (
              <Chip key={option} active={mode === option} onClick={() => setMode(option)}>
                {MODE_LABEL[option]}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Items bought (optional)">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ios-label-3">
              <SearchIcon />
            </span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Code or name" aria-label="Search products" className={`${INPUT_CLASS} pl-10`} />
          </div>
          {matches.length > 0 ? (
            <ul className="mt-2 divide-y divide-ios-separator overflow-hidden rounded-ios ring-1 ring-inset ring-ios-separator">
              {matches.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setLines((c) => [...c, { productId: p.id, qty: 1, cost: String(p.purchasePrice) }]);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-ios-surface-2"
                  >
                    <span className="w-14 flex-none text-[13px] font-semibold text-ios-blue">{p.code}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px]">{avProductLabel(p)}</span>
                    <span className="flex-none text-[13px] text-ios-label-3">{p.stockQty} now</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </Field>

        {lines.map((line) => {
          const p = byId.get(line.productId);
          if (!p) return null;
          return (
            <div key={line.productId} className="rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-[15px] font-medium">
                  {p.code} · {avProductLabel(p)}
                </p>
                <button type="button" onClick={() => setLines((c) => c.filter((l) => l.productId !== line.productId))} className="text-[13px] font-medium text-ios-red">
                  Remove
                </button>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <QtyStepper value={line.qty} onChange={(qty) => update(line.productId, { qty })} />
                <div className="flex min-w-0 flex-1 items-center rounded-ios bg-ios-surface px-3 ring-1 ring-inset ring-ios-separator">
                  <span className="text-[13px] text-ios-label-2">Cost ₹</span>
                  <input inputMode="decimal" value={line.cost} onChange={(e) => update(line.productId, { cost: e.target.value })} aria-label={`Cost of ${p.code}`} className="h-10 w-full min-w-0 bg-transparent px-1.5 text-[16px] tabular-nums outline-none" />
                </div>
              </div>
            </div>
          );
        })}

        <Field label="Note">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" aria-label="Note" className={INPUT_CLASS} />
        </Field>
      </div>
    </Sheet>
  );
}
