"use client";

import { useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { addCategory, addSupplier, savePurchase } from "@/lib/av/actions";
import {
  AV_MODES,
  avProductLabel,
  inr,
  marginPercent,
  MODE_LABEL,
  sellingFromMargin,
  suggestCode,
  type AvCatalog,
  type AvCategoryDTO,
  type AvPayMode,
} from "@/lib/av/types";
import { Chip, dateInputToIso, ErrorText, Field, INPUT_CLASS, isoToDateInput, parseAmount, PRIMARY_BUTTON, QtyStepper, SearchIcon, todayIst } from "./ui";

type Line = { productId: number; qty: number; cost: string };

/** A piece bought for the first time: it becomes a product with its own code. */
type NewItem = {
  key: number;
  categoryId: number | null;
  code: string;
  description: string;
  qty: number;
  purchase: string;
  selling: string;
  margin: string;
};

const SMALL_INPUT = "h-10 w-full min-w-0 bg-transparent px-1.5 text-[16px] tabular-nums outline-none";
const SMALL_BOX = "flex min-w-0 items-center rounded-ios bg-ios-surface px-2.5 ring-1 ring-inset ring-ios-separator";

/** Rupees as typed into a field: 160, not 160.00; 162.5 stays 162.5. */
function amountText(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * Stock bought in: the payment goes into the cash book as Sent, new pieces
 * become products with the next free code in their category, and restocked
 * products' stock goes up. Supplier, date and payment start as they were on
 * the last purchase entered.
 */
export function PurchaseSheet({ catalog, onClose }: { catalog: AvCatalog; onClose: () => void }) {
  const { products, lastPurchase } = catalog;
  const [suppliers, setSuppliers] = useState(catalog.suppliers);
  const [categories, setCategories] = useState(catalog.categories);
  const [person, setPerson] = useState(lastPurchase.person ?? "");
  const [newSupplier, setNewSupplier] = useState<string | null>(null);
  const [date, setDate] = useState(lastPurchase.at ? isoToDateInput(lastPurchase.at) : todayIst());
  const [mode, setMode] = useState<AvPayMode>(lastPurchase.mode ?? "GPAY");
  const [items, setItems] = useState<NewItem[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [newCategory, setNewCategory] = useState<{ itemKey: number; name: string; prefix: string } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // A supplier typed before the directory existed (or since removed) still shows, so it can stay picked.
  const supplierNames = suppliers.map((s) => s.name);
  if (person && !supplierNames.includes(person)) supplierNames.unshift(person);

  const byId = new Map(products.map((p) => [p.id, p]));
  const picked = new Set(lines.map((l) => l.productId));
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? products
        .filter((p) => p.isActive && !picked.has(p.id))
        .filter((p) => `${p.code} ${p.categoryName} ${p.description ?? ""}`.toLowerCase().includes(needle))
        .slice(0, 10)
    : [];
  const worked =
    items.reduce((sum, item) => sum + item.qty * parseAmount(item.purchase), 0) +
    lines.reduce((sum, line) => sum + line.qty * parseAmount(line.cost), 0);
  const paid = amount.trim() ? parseAmount(amount) : worked;
  const pieces = items.reduce((s, i) => s + i.qty, 0) + lines.reduce((s, l) => s + l.qty, 0);

  const update = (productId: number, patch: Partial<Line>) =>
    setLines((current) => current.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));

  const updateItem = (key: number, patch: Partial<NewItem>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const addItem = () => {
    setItems((current) => [
      ...current,
      { key: nextKey, categoryId: null, code: "", description: "", qty: 1, purchase: "", selling: "", margin: "" },
    ]);
    setNextKey((k) => k + 1);
  };

  const pickCategory = (item: NewItem, category: AvCategoryDTO) => {
    const taken = items.filter((other) => other.key !== item.key).map((other) => other.code);
    updateItem(item.key, { categoryId: category.id, code: suggestCode(category.codePrefix, products, taken) });
  };

  // Selling price and margin follow each other; the purchase price keeps the margin and moves the selling price.
  const setPurchase = (item: NewItem, purchase: string) => {
    const cost = parseAmount(purchase);
    if (item.margin.trim() && cost > 0) {
      updateItem(item.key, { purchase, selling: amountText(sellingFromMargin(cost, parseAmount(item.margin))) });
    } else {
      const margin = item.selling.trim() ? marginPercent(cost, parseAmount(item.selling)) : null;
      updateItem(item.key, { purchase, margin: margin === null ? item.margin : String(margin) });
    }
  };
  const setSelling = (item: NewItem, selling: string) => {
    const margin = selling.trim() ? marginPercent(parseAmount(item.purchase), parseAmount(selling)) : null;
    updateItem(item.key, { selling, margin: margin === null ? "" : String(margin) });
  };
  const setMargin = (item: NewItem, margin: string) => {
    const cost = parseAmount(item.purchase);
    updateItem(item.key, {
      margin,
      ...(margin.trim() && cost > 0 ? { selling: amountText(sellingFromMargin(cost, parseAmount(margin))) } : {}),
    });
  };

  const createSupplier = () => {
    if (newSupplier === null) return;
    setError(null);
    startTransition(async () => {
      const result = await addSupplier(newSupplier);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSuppliers((current) => [...current, result.data].sort((a, b) => a.name.localeCompare(b.name)));
      setPerson(result.data.name);
      setNewSupplier(null);
    });
  };

  const createCategory = () => {
    if (!newCategory) return;
    setError(null);
    startTransition(async () => {
      const result = await addCategory(newCategory.name, newCategory.prefix);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const created = {
        id: result.data.id,
        name: newCategory.name.trim(),
        codePrefix: newCategory.prefix.trim().toUpperCase().replace(/[^A-Z]/g, ""),
      };
      setCategories((current) => [...current, created]);
      const item = items.find((i) => i.key === newCategory.itemKey);
      if (item) pickCategory(item, created);
      setNewCategory(null);
    });
  };

  const submit = () => {
    setError(null);
    if (items.some((item) => item.categoryId === null)) {
      setError("Pick a category for every new item.");
      return;
    }
    startTransition(async () => {
      const result = await savePurchase({
        at: dateInputToIso(date),
        person,
        mode,
        amount: amount.trim() ? parseAmount(amount) : null,
        note,
        lines: lines.map((l) => ({ productId: l.productId, qty: l.qty, purchasePrice: parseAmount(l.cost) })),
        newItems: items.map((item) => ({
          categoryId: item.categoryId as number,
          code: item.code,
          description: item.description,
          qty: item.qty,
          purchasePrice: parseAmount(item.purchase),
          sellingPrice: parseAmount(item.selling),
        })),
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
            <span className="text-[14px] text-ios-label-2">{pieces} pcs into stock</span>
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
          <div className="flex flex-wrap gap-2">
            {supplierNames.map((name) => (
              <Chip key={name} active={person === name} onClick={() => setPerson(name)}>
                {name}
              </Chip>
            ))}
            {newSupplier === null ? (
              <Chip active={false} onClick={() => setNewSupplier("")}>
                + New
              </Chip>
            ) : null}
          </div>
          {newSupplier !== null ? (
            <div className="mt-2 flex gap-2">
              <input
                autoFocus
                value={newSupplier}
                onChange={(e) => setNewSupplier(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") createSupplier();
                }}
                placeholder="e.g. Praveen Stores, Erode"
                aria-label="New supplier name"
                className={`${INPUT_CLASS} h-11 flex-1`}
              />
              <button type="button" onClick={createSupplier} disabled={pending} className="h-11 flex-none rounded-ios bg-ios-blue px-4 text-[15px] font-semibold text-white disabled:opacity-50">
                Add
              </button>
            </div>
          ) : null}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" className={INPUT_CLASS} />
          </Field>
          <Field label="Paid ₹" hint={worked > 0 && !amount.trim() ? "Purchase price of the items" : undefined}>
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

        <Field label="New items">
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.key} className="space-y-2.5 rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ios-label-2">Item category</span>
                  <button type="button" onClick={() => setItems((c) => c.filter((i) => i.key !== item.key))} className="text-[13px] font-medium text-ios-red">
                    Remove
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((category) => (
                    <Chip key={category.id} active={item.categoryId === category.id} onClick={() => pickCategory(item, category)}>
                      {category.name}
                    </Chip>
                  ))}
                  {newCategory?.itemKey === item.key ? null : (
                    <Chip active={false} onClick={() => setNewCategory({ itemKey: item.key, name: "", prefix: "" })}>
                      + New
                    </Chip>
                  )}
                </div>
                {newCategory?.itemKey === item.key ? (
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      value={newCategory.name}
                      onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                      placeholder="e.g. Necklace"
                      aria-label="New category name"
                      className={`${INPUT_CLASS} h-11 flex-1 bg-ios-surface`}
                    />
                    <input
                      value={newCategory.prefix}
                      onChange={(e) => setNewCategory({ ...newCategory, prefix: e.target.value.toUpperCase() })}
                      placeholder="NK"
                      aria-label="Code letters"
                      className={`${INPUT_CLASS} h-11 w-20 flex-none bg-ios-surface`}
                    />
                    <button type="button" onClick={createCategory} disabled={pending} className="h-11 flex-none rounded-ios bg-ios-blue px-4 text-[15px] font-semibold text-white disabled:opacity-50">
                      Add
                    </button>
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <div className={`${SMALL_BOX} w-28 flex-none`}>
                    <span className="text-[13px] text-ios-label-2">ID</span>
                    <input value={item.code} onChange={(e) => updateItem(item.key, { code: e.target.value.toUpperCase() })} placeholder="C022" aria-label="Item code" className={`${SMALL_INPUT} font-semibold`} />
                  </div>
                  <div className={`${SMALL_BOX} flex-1`}>
                    <input value={item.description} onChange={(e) => updateItem(item.key, { description: e.target.value })} placeholder="Description (optional)" aria-label="Description" className={SMALL_INPUT} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="block pb-1 text-[12px] text-ios-label-2">Purchase ₹</span>
                    <span className={SMALL_BOX}>
                      <input inputMode="decimal" value={item.purchase} onChange={(e) => setPurchase(item, e.target.value)} placeholder="0" aria-label="Purchase price" className={SMALL_INPUT} />
                    </span>
                  </label>
                  <label className="block">
                    <span className="block pb-1 text-[12px] text-ios-label-2">Selling ₹</span>
                    <span className={SMALL_BOX}>
                      <input inputMode="decimal" value={item.selling} onChange={(e) => setSelling(item, e.target.value)} placeholder="0" aria-label="Selling price" className={SMALL_INPUT} />
                    </span>
                  </label>
                  <label className="block">
                    <span className="block pb-1 text-[12px] text-ios-label-2">Margin %</span>
                    <span className={SMALL_BOX}>
                      <input inputMode="decimal" value={item.margin} onChange={(e) => setMargin(item, e.target.value)} placeholder="0" aria-label="Margin percent" className={SMALL_INPUT} />
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-between">
                  <QtyStepper value={item.qty} onChange={(qty) => updateItem(item.key, { qty })} />
                  {item.qty > 1 && parseAmount(item.purchase) > 0 ? (
                    <span className="text-[13px] text-ios-label-2">{inr(item.qty * parseAmount(item.purchase))} for {item.qty}</span>
                  ) : null}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={addItem}
              className="h-11 w-full rounded-ios bg-ios-surface-2 text-[15px] font-semibold text-ios-blue ring-1 ring-inset ring-ios-separator active:opacity-60"
            >
              + Add item
            </button>
          </div>
        </Field>

        <Field label="Restock an existing item (optional)">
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
