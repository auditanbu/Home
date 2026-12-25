"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { addCategory, addSupplier, deleteLedgerEntry, savePurchase } from "@/lib/av/actions";
import {
  AV_MODES,
  AV_UNITS,
  avProductLabel,
  inr,
  marginPercent,
  MODE_LABEL,
  sellingFromMargin,
  suggestCode,
  type AvCatalog,
  type AvCategoryDTO,
  type AvPayMode,
  type AvPurchaseDTO,
  type AvUnit,
  UNIT_LABEL,
} from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { safely } from "./safely";
import {
  Chip,
  dateInputToIso,
  ErrorText,
  Field,
  INPUT_CLASS,
  isoToDateInput,
  parseAmount,
  PRIMARY_BUTTON,
  QtyStepper,
  SearchIcon,
  todayIst,
} from "./ui";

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
  unit: AvUnit;
};

/** Courier, travel…: written to the cash book as its own line. */
type Expense = { key: number; label: string; amount: string };

const SMALL_INPUT = "h-10 w-full min-w-0 bg-transparent px-1.5 text-[16px] tabular-nums outline-none";
const SMALL_BOX = "flex h-10 min-w-0 items-center rounded-ios bg-ios-surface px-2.5 ring-1 ring-inset ring-ios-separator";
const SMALL_LABEL = "block pb-1 text-[12px] text-ios-label-2";
const ADD_BUTTON =
  "h-11 w-full rounded-ios bg-ios-surface-2 text-[15px] font-semibold text-ios-blue ring-1 ring-inset ring-ios-separator active:opacity-60";
const NEW_SUPPLIER = "__new__";
const EXPENSE_PRESETS = ["Courier charge", "Travel"];
const RETURN_EXPENSE_PRESETS = ["Courier charge"];
const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 9l6 6 6-6' fill='none' stroke='%238e8e93' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")";

const DRAFT_KEY = "av-purchase-draft";

/** Everything typed so far, kept on this device so an accidental close loses nothing. */
type Draft = {
  v: 1;
  savedAt: string;
  person: string;
  date: string;
  mode: AvPayMode;
  items: NewItem[];
  expenses: Expense[];
  lines: Line[];
  note: string;
  nextKey: number;
};

function readDraft(): Draft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    if (draft?.v !== 1 || !Array.isArray(draft.items) || !Array.isArray(draft.lines) || !Array.isArray(draft.expenses)) return null;
    return draft;
  } catch {
    return null;
  }
}

function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Storage unavailable (private mode): nothing to clear.
  }
}

function draftTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** Rupees as typed into a field: 160, not 160.00; 162.5 stays 162.5. */
function amountText(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-none" aria-hidden>
      <path
        d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5.5M13.5 10.5v5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-ios-red active:bg-ios-red-soft"
    >
      <TrashIcon />
    </button>
  );
}

/**
 * Stock bought in: the payment goes into the cash book as Sent, new pieces
 * become products with the next free code in their category, restocked
 * products' stock goes up, and each extra expense (courier, travel) is its own
 * cash-book line tied to the purchase. The supplier and payment start as on
 * the last purchase.
 *
 * The same screen makes a purchase return (pieces back to the supplier, the
 * refund in, courier paid to send them) and edits a saved purchase or return.
 */
export function PurchaseForm({
  catalog,
  backTo,
  existing,
  kind,
}: {
  catalog: AvCatalog;
  backTo: string;
  /** A saved purchase or return being edited; null for a new one. */
  existing: AvPurchaseDTO | null;
  kind: "PURCHASE" | "PURCHASE_RETURN";
}) {
  const router = useRouter();
  const { products, lastPurchase } = catalog;
  const isReturn = kind === "PURCHASE_RETURN";
  const isEdit = existing !== null;
  // Only a new purchase keeps a draft on this device.
  const useDraft = !isEdit && !isReturn;
  const defaultPerson = lastPurchase.person ?? catalog.suppliers[0]?.name ?? "";
  const defaultMode: AvPayMode = lastPurchase.mode ?? "GPAY";
  const [suppliers, setSuppliers] = useState(catalog.suppliers);
  const [categories, setCategories] = useState(catalog.categories);
  const [person, setPerson] = useState(existing ? (existing.person ?? "") : defaultPerson);
  const [newSupplier, setNewSupplier] = useState<string | null>(null);
  const [date, setDate] = useState(existing ? isoToDateInput(existing.at) : todayIst());
  const [mode, setMode] = useState<AvPayMode>(existing?.mode ?? defaultMode);
  const [items, setItems] = useState<NewItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>(
    () => existing?.expenses.map((e, index) => ({ key: index + 1, label: e.label, amount: amountText(e.amount) })) ?? [],
  );
  const [nextKey, setNextKey] = useState((existing?.expenses.length ?? 0) + 1);
  const [newCategory, setNewCategory] = useState<{ itemKey: number; name: string; prefix: string } | null>(null);
  const [lines, setLines] = useState<Line[]>(
    () => existing?.lines.map((l) => ({ productId: l.productId, qty: l.qty, cost: amountText(l.cost) })) ?? [],
  );
  const [note, setNote] = useState(existing?.note ?? "");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const sheetRef = useRef<HTMLDivElement>(null);
  // Null until the saved draft (if any) has been read: nothing is written before that.
  const [restoredAt, setRestoredAt] = useState<string | null | undefined>(undefined);

  // Bring back what was typed last time on this device.
  useEffect(() => {
    if (!useDraft) {
      setRestoredAt(null);
      return;
    }
    const draft = readDraft();
    if (draft) {
      const known = new Set(products.map((p) => p.id));
      setPerson(draft.person);
      setDate(draft.date || todayIst());
      setMode(draft.mode);
      setItems(draft.items);
      setExpenses(draft.expenses);
      setLines(draft.lines.filter((l) => known.has(l.productId)));
      setNote(draft.note);
      setNextKey(draft.nextKey);
    }
    setRestoredAt(draft ? draft.savedAt : null);
    // Runs once, on opening the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the draft up to date as things are typed.
  useEffect(() => {
    if (restoredAt === undefined || !useDraft) return;
    const timer = window.setTimeout(() => {
      try {
        if (items.length === 0 && lines.length === 0 && expenses.length === 0 && !note.trim()) {
          window.localStorage.removeItem(DRAFT_KEY);
          return;
        }
        const draft: Draft = { v: 1, savedAt: new Date().toISOString(), person, date, mode, items, expenses, lines, note, nextKey };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        // Storage full or unavailable: the form still works, just without a draft.
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [useDraft, restoredAt, person, date, mode, items, expenses, lines, note, nextKey]);

  const startFresh = () => {
    clearDraft();
    setPerson(defaultPerson);
    setDate(todayIst());
    setMode(defaultMode);
    setItems([]);
    setExpenses([]);
    setLines([]);
    setNote("");
    setNewCategory(null);
    setNewSupplier(null);
    setError(null);
    setRestoredAt(null);
  };

  // A picked category may sit off the end of its scrolling row — bring it into view.
  useEffect(() => {
    sheetRef.current
      ?.querySelectorAll<HTMLElement>('[data-category-row] [aria-pressed="true"]')
      .forEach((chip) => {
        const row = chip.closest<HTMLElement>("[data-category-row]");
        if (!row) return;
        const chipBox = chip.getBoundingClientRect();
        const rowBox = row.getBoundingClientRect();
        if (chipBox.left < rowBox.left || chipBox.right > rowBox.right) {
          row.scrollTo({ left: row.scrollLeft + chipBox.left - rowBox.left - 12, behavior: "smooth" });
        }
      });
  }, [items]);

  // A supplier typed before the directory existed still shows, so it can stay picked.
  const supplierNames = suppliers.map((s) => s.name);
  if (person && !supplierNames.includes(person)) supplierNames.unshift(person);

  const byId = new Map(products.map((p) => [p.id, p]));
  const picked = new Set(lines.map((l) => l.productId));
  // On an edited return, what it already sent back is free to send again.
  const savedQty = new Map(existing?.lines.map((l) => [l.productId, l.qty]) ?? []);
  const returnable = (productId: number) => (byId.get(productId)?.stockQty ?? 0) + (savedQty.get(productId) ?? 0);
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? products
        .filter((p) => p.isActive && !picked.has(p.id))
        .filter((p) => !isReturn || returnable(p.id) > 0)
        .filter((p) => `${p.code} ${p.categoryName} ${p.description ?? ""}`.toLowerCase().includes(needle))
        .slice(0, 10)
    : [];
  const itemsCost =
    items.reduce((sum, item) => sum + item.qty * parseAmount(item.purchase), 0) +
    lines.reduce((sum, line) => sum + line.qty * parseAmount(line.cost), 0);
  const filledExpenses = expenses.filter((e) => e.label.trim() || parseAmount(e.amount) > 0);
  const expensesCost = filledExpenses.reduce((sum, e) => sum + parseAmount(e.amount), 0);
  // A purchase pays for items and expenses together; a return takes the refund in and pays the courier.
  const paid = isReturn ? itemsCost : itemsCost + expensesCost;
  const pieces = items.reduce((s, i) => s + i.qty, 0) + lines.reduce((s, l) => s + l.qty, 0);

  const takeKey = () => {
    setNextKey((k) => k + 1);
    return nextKey;
  };

  const update = (productId: number, patch: Partial<Line>) =>
    setLines((current) => current.map((l) => (l.productId === productId ? { ...l, ...patch } : l)));

  const updateItem = (key: number, patch: Partial<NewItem>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const updateExpense = (key: number, patch: Partial<Expense>) =>
    setExpenses((current) => current.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  // From the second item on, start with the category and qty type of the one before.
  const addItem = () => {
    const previous = items[items.length - 1];
    const category = previous ? categories.find((c) => c.id === previous.categoryId) : undefined;
    const code = category ? suggestCode(category.codePrefix, products, items.map((i) => i.code)) : "";
    setItems((current) => [
      ...current,
      { key: takeKey(), categoryId: category?.id ?? null, code, description: "", qty: 1, purchase: "", selling: "", margin: "", unit: previous?.unit ?? "PIECE" },
    ]);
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

  const addExpense = (label = "") => setExpenses((current) => [...current, { key: takeKey(), label, amount: "" }]);

  const createSupplier = () => {
    if (newSupplier === null) return;
    setError(null);
    startTransition(async () => {
      const result = await safely(() => addSupplier(newSupplier));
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
      const result = await safely(() => addCategory(newCategory.name, newCategory.prefix));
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
    if (!date) {
      setError("Pick a date.");
      return;
    }
    const keptItems = items.filter((item) => item.qty > 0);
    if (keptItems.some((item) => item.categoryId === null)) {
      setError("Pick a category for every new item.");
      return;
    }
    startTransition(async () => {
      const result = await safely(() =>
        savePurchase({
          id: existing?.id ?? null,
          kind,
          at: dateInputToIso(date, existing?.at),
          person,
          mode,
          amount: null,
          note,
          lines: lines.map((l) => ({ productId: l.productId, qty: l.qty, purchasePrice: parseAmount(l.cost) })),
          newItems: keptItems.map((item) => ({
            categoryId: item.categoryId as number,
            code: item.code,
            description: item.description,
            qty: item.qty,
            purchasePrice: parseAmount(item.purchase),
            sellingPrice: parseAmount(item.selling),
            unit: item.unit,
          })),
          expenses: filledExpenses.map((e) => ({ label: e.label, amount: parseAmount(e.amount) })),
        }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (useDraft) clearDraft();
      router.push(backTo);
      router.refresh();
    });
  };

  const remove = () => {
    if (!existing) return;
    const what = isReturn ? "this return? Its pieces come back into stock" : "this purchase? Its pieces go back out of stock";
    if (!window.confirm(`Delete ${what}, and its courier/travel lines go too.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await safely(() => deleteLedgerEntry(existing.id));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(backTo);
      router.refresh();
    });
  };

  const title = isReturn ? (isEdit ? "Edit return" : "Purchase return") : isEdit ? "Edit purchase" : "Purchase";
  const eyebrow = isReturn ? "Stock back, refund in" : "Money out, stock in";

  return (
    <div className="space-y-5">
      <AvHeader title={title} eyebrow={eyebrow}>
        <Link href={backTo} className="h-9 rounded-full px-3 text-[15px] font-medium leading-9 text-ios-blue active:opacity-60">
          ‹ Back
        </Link>
      </AvHeader>

      {restoredAt ? (
        <div className="flex items-center justify-between gap-3 rounded-ios bg-ios-blue-soft px-3.5 py-2.5 text-[14px]">
          <span className="text-ios-label">Draft from {draftTime(restoredAt)} restored.</span>
          <button type="button" onClick={startFresh} className="flex-none font-semibold text-ios-blue active:opacity-60">
            Start fresh
          </button>
        </div>
      ) : null}

      <div ref={sheetRef} className="ios-card space-y-5 p-4">
        <Field label={isReturn ? "Returned to" : "Bought from"}>
          <select
            value={newSupplier !== null ? NEW_SUPPLIER : person}
            onChange={(e) => {
              if (e.target.value === NEW_SUPPLIER) {
                setNewSupplier("");
              } else {
                setNewSupplier(null);
                setPerson(e.target.value);
              }
            }}
            aria-label="Bought from"
            className={`${INPUT_CLASS} appearance-none bg-[length:16px] bg-[right_14px_center] bg-no-repeat pr-10`}
            style={{ backgroundImage: CHEVRON }}
          >
            {person === "" ? <option value="">Choose supplier…</option> : null}
            {supplierNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value={NEW_SUPPLIER}>+ Add new supplier…</option>
          </select>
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
                className={`${INPUT_CLASS} h-11 min-w-0 flex-1`}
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
          <Field
            label={isReturn ? "Refund ₹" : "Paid ₹"}
            hint={
              isReturn
                ? expensesCost > 0
                  ? `Courier ${inr(expensesCost)} paid out separately`
                  : "Worked out from the items"
                : expensesCost > 0
                  ? `Items ${inr(itemsCost)} + expenses ${inr(expensesCost)}`
                  : "Worked out from the items"
            }
          >
            <output aria-label={isReturn ? "Refund" : "Amount paid"} className="flex h-12 items-center text-[24px] font-bold tabular-nums">
              {inr(paid)}
            </output>
          </Field>
        </div>
        <Field label={isReturn ? "Refund received by" : "Payment"}>
          <div className="flex flex-wrap gap-2">
            {AV_MODES.map((option) => (
              <Chip key={option} active={mode === option} onClick={() => setMode(option)}>
                {MODE_LABEL[option]}
              </Chip>
            ))}
          </div>
        </Field>

        {isReturn ? null : (
          <Field label="New items">
            <div className="space-y-3">
              {items.map((item, index) => (
                <div key={item.key} className="space-y-2.5 overflow-hidden rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
                  <span className="block text-[13px] font-medium text-ios-label-2">Item {index + 1} · category</span>
                  <div data-category-row className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {categories.map((category) => (
                      <span key={category.id} className="flex-none">
                        <Chip active={item.categoryId === category.id} onClick={() => pickCategory(item, category)}>
                          {category.name}
                        </Chip>
                      </span>
                    ))}
                    {newCategory?.itemKey === item.key ? null : (
                      <span className="flex-none">
                        <Chip active={false} onClick={() => setNewCategory({ itemKey: item.key, name: "", prefix: "" })}>
                          + New
                        </Chip>
                      </span>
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
                        className={`${INPUT_CLASS} h-11 min-w-0 flex-1 bg-ios-surface`}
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
                      <span className={SMALL_LABEL}>Purchase ₹</span>
                      <span className={SMALL_BOX}>
                        <input inputMode="decimal" value={item.purchase} onChange={(e) => setPurchase(item, e.target.value)} placeholder="0" aria-label="Purchase price" className={SMALL_INPUT} />
                      </span>
                    </label>
                    <label className="block">
                      <span className={SMALL_LABEL}>Selling ₹</span>
                      <span className={SMALL_BOX}>
                        <input inputMode="decimal" value={item.selling} onChange={(e) => setSelling(item, e.target.value)} placeholder="0" aria-label="Selling price" className={SMALL_INPUT} />
                      </span>
                    </label>
                    <label className="block">
                      <span className={SMALL_LABEL}>Margin %</span>
                      <span className={SMALL_BOX}>
                        <input inputMode="decimal" value={item.margin} onChange={(e) => setMargin(item, e.target.value)} placeholder="0" aria-label="Margin percent" className={SMALL_INPUT} />
                      </span>
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-ios-label-2">Qty type</span>
                    <div className="flex gap-1.5">
                      {AV_UNITS.map((option) => (
                        <Chip key={option} active={item.unit === option} onClick={() => updateItem(item.key, { unit: option })}>
                          {UNIT_LABEL[option]}
                        </Chip>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <QtyStepper value={item.qty} min={0} onChange={(qty) => updateItem(item.key, { qty })} />
                    {/* Taking the count down to 0 is how an item is let go of: only then does delete appear. */}
                    {item.qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => setItems((c) => c.filter((i) => i.key !== item.key))}
                        className="flex h-9 items-center gap-1.5 rounded-full bg-ios-red-soft px-3.5 text-[14px] font-semibold text-ios-red active:scale-95"
                      >
                        <TrashIcon />
                        Delete item
                      </button>
                    ) : item.qty > 1 && parseAmount(item.purchase) > 0 ? (
                      <span className="text-[13px] text-ios-label-2">{inr(item.qty * parseAmount(item.purchase))} for {item.qty}</span>
                    ) : null}
                  </div>
                </div>
              ))}
              <button type="button" onClick={addItem} className={ADD_BUTTON}>
                + Add item
              </button>
            </div>
          </Field>
        )}

        <Field
          label={
            isReturn
              ? "Items sent back"
              : isEdit
                ? "Items on this purchase · add more from stock"
                : "Restock an existing item (optional)"
          }
        >
          <div className="space-y-3">
            <div>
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
                        <span className="flex-none text-[13px] text-ios-label-3">{p.stockQty} in stock</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {lines.map((line) => {
              const p = byId.get(line.productId);
              if (!p) return null;
              return (
                <div key={line.productId} className="space-y-2.5 rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-[15px] font-medium">
                      <span className="font-semibold text-ios-blue">{p.code}</span> · {avProductLabel(p)}
                    </p>
                    <RemoveButton label={`Remove ${p.code}`} onClick={() => setLines((c) => c.filter((l) => l.productId !== line.productId))} />
                  </div>
                  <div className="grid grid-cols-2 items-end gap-2">
                    <div>
                      <span className={SMALL_LABEL}>Qty</span>
                      <QtyStepper
                        value={line.qty}
                        max={isReturn ? returnable(line.productId) : undefined}
                        onChange={(qty) => update(line.productId, { qty })}
                      />
                    </div>
                    <label className="block">
                      <span className={SMALL_LABEL}>Cost ₹ (each)</span>
                      <span className={SMALL_BOX}>
                        <input inputMode="decimal" value={line.cost} onChange={(e) => update(line.productId, { cost: e.target.value })} aria-label={`Cost of ${p.code}`} className={SMALL_INPUT} />
                      </span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </Field>

        <Field label={isReturn ? "Courier charges to send it back (optional)" : "Additional expenses (optional)"}>
          <div className="space-y-2">
            {expenses.map((expense) => (
              <div key={expense.key} className="flex items-center gap-2">
                <input
                  value={expense.label}
                  onChange={(e) => updateExpense(expense.key, { label: e.target.value })}
                  placeholder="Courier, travel…"
                  aria-label="Expense"
                  className={`${INPUT_CLASS} min-w-0 flex-1`}
                />
                <div className="flex w-28 flex-none items-center rounded-ios bg-ios-surface-2 px-3 ring-1 ring-inset ring-ios-separator focus-within:ring-2 focus-within:ring-ios-blue">
                  <span className="text-[15px] text-ios-label-2">₹</span>
                  <input
                    inputMode="decimal"
                    value={expense.amount}
                    onChange={(e) => updateExpense(expense.key, { amount: e.target.value })}
                    placeholder="0"
                    aria-label={`Amount for ${expense.label || "expense"}`}
                    className="h-12 w-full min-w-0 bg-transparent px-1.5 text-[16px] tabular-nums outline-none"
                  />
                </div>
                <RemoveButton label="Remove expense" onClick={() => setExpenses((c) => c.filter((e) => e.key !== expense.key))} />
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {(isReturn ? RETURN_EXPENSE_PRESETS : EXPENSE_PRESETS).map((label) => (
                <Chip key={label} active={false} onClick={() => addExpense(label)}>
                  + {label}
                </Chip>
              ))}
              <Chip active={false} onClick={() => addExpense()}>
                + Other expense
              </Chip>
            </div>
          </div>
        </Field>

        <Field label="Note">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" aria-label="Note" className={INPUT_CLASS} />
        </Field>
      </div>

      {/* Stays in view above the tab bar, so saving never needs a scroll to the end. */}
      <div className="sticky bottom-[calc(3.75rem+1px+env(safe-area-inset-bottom))] z-20 -mx-4 space-y-2 border-t border-ios-separator bg-ios-surface/95 px-4 py-3 backdrop-blur-xl md:bottom-0 md:mx-0 md:rounded-ios md:border md:shadow-ios">
        <ErrorText error={error} />
        <div className="flex items-center justify-between">
          <span className="text-[14px] text-ios-label-2">
            {isReturn ? `${pieces} pcs back to supplier` : `${pieces} pcs into stock`}
            {isReturn && expensesCost > 0 ? ` · courier −${inr(expensesCost)}` : ""}
          </span>
          <span className="text-[20px] font-bold tabular-nums">{isReturn ? `+${inr(paid)}` : inr(paid)}</span>
        </div>
        <button type="button" disabled={pending || !(paid > 0)} onClick={submit} className={PRIMARY_BUTTON}>
          {pending ? "Saving…" : isEdit ? "Save changes" : isReturn ? "Save return" : "Save purchase"}
        </button>
        {isEdit ? (
          <button type="button" disabled={pending} onClick={remove} className="h-10 w-full text-[15px] font-medium text-ios-red">
            {isReturn ? "Delete return" : "Delete purchase"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
