"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { formatIsoDate } from "@/lib/dates";
import { addCategory, adjustStock, deleteProduct, getProductMoves, restoreProduct, saveProduct } from "@/lib/av/actions";
import {
  AV_UNITS,
  inr,
  marginPercent,
  REASON_LABEL,
  suggestCode,
  UNIT_LABEL,
  type AvCategoryDTO,
  type AvMoveDTO,
  type AvProductDTO,
  type AvUnit,
} from "@/lib/av/types";
import { safely } from "./safely";
import { Chip, ErrorText, Field, INPUT_CLASS, parseAmount, PRIMARY_BUTTON } from "./ui";

export function ProductSheet({
  product,
  categories,
  products,
  onClose,
}: {
  product: AvProductDTO | null;
  categories: AvCategoryDTO[];
  products: AvProductDTO[];
  onClose: () => void;
}) {
  const isNew = product === null;
  // A saved product opens read-only; Edit shows the form.
  const [editing, setEditing] = useState(isNew);
  const [categoryList, setCategoryList] = useState(categories);
  const [categoryId, setCategoryId] = useState<number | null>(product?.categoryId ?? null);
  const [code, setCode] = useState(product?.code ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [unit, setUnit] = useState<AvUnit>(product?.unit ?? "PIECE");
  const [purchasePrice, setPurchasePrice] = useState(product ? String(product.purchasePrice) : "");
  const [sellingPrice, setSellingPrice] = useState(product ? String(product.sellingPrice) : "");
  const [source, setSource] = useState(product?.source ?? "Erode");
  const [openingQty, setOpeningQty] = useState("1");
  const [counted, setCounted] = useState(product ? String(product.stockQty) : "");
  const [adjustNote, setAdjustNote] = useState("");
  const [newCategory, setNewCategory] = useState<{ name: string; prefix: string } | null>(null);
  const [moves, setMoves] = useState<AvMoveDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!product) return;
    let live = true;
    getProductMoves(product.id).then((result) => {
      if (live && result.ok) setMoves(result.data.moves);
    });
    return () => {
      live = false;
    };
  }, [product]);

  const pickCategory = (category: AvCategoryDTO) => {
    setCategoryId(category.id);
    if (isNew) setCode(suggestCode(category.codePrefix, products));
  };

  const margin = marginPercent(parseAmount(purchasePrice), parseAmount(sellingPrice));

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => {
    setError(null);
    startTransition(async () => {
      const result = await safely(action);
      if (!result.ok) setError(result.error);
      else after?.();
    });
  };

  const save = () => {
    if (!categoryId) {
      setError("Pick a category.");
      return;
    }
    run(
      () =>
        saveProduct({
          id: product?.id ?? null,
          code,
          categoryId,
          description,
          unit,
          purchasePrice: parseAmount(purchasePrice),
          sellingPrice: parseAmount(sellingPrice),
          source,
          openingQty: Math.max(0, Math.floor(parseAmount(openingQty))),
        }),
      onClose,
    );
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
      const created = { id: result.data.id, name: newCategory.name.trim(), codePrefix: newCategory.prefix.trim().toUpperCase() };
      setCategoryList((current) => [...current, created]);
      setNewCategory(null);
      pickCategory(created);
    });
  };

  const historySection = (
    <section>
      <h3 className="pb-1.5 text-[13px] font-medium text-ios-label-2">History</h3>
      {moves === null ? (
        <p className="text-[13px] text-ios-label-3">Loading…</p>
      ) : moves.length === 0 ? (
        <p className="text-[13px] text-ios-label-3">No stock changes yet.</p>
      ) : (
        <ul className="divide-y divide-ios-separator rounded-ios ring-1 ring-inset ring-ios-separator">
          {moves.map((move) => (
            <li key={move.id} className="flex items-center gap-3 px-3 py-2 text-[14px]">
              <span className="w-24 flex-none text-ios-label-2">{formatIsoDate(move.at)}</span>
              <span className="min-w-0 flex-1 truncate">
                {move.saleId ? (
                  <Link href={`/av/sales/${move.saleId}`} className="text-ios-blue">
                    Bill #{move.billNo}
                  </Link>
                ) : (
                  REASON_LABEL[move.reason]
                )}
                {move.note && !move.saleId ? <span className="text-ios-label-3"> · {move.note}</span> : null}
              </span>
              <span className={`flex-none font-semibold tabular-nums ${move.qtyChange < 0 ? "text-ios-red" : "text-ios-green"}`}>
                {move.qtyChange > 0 ? "+" : ""}
                {move.qtyChange}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const hiddenNotice =
    product && !product.isActive ? (
      <div className="flex items-center justify-between rounded-ios bg-ios-surface-2 p-3 text-[14px] ring-1 ring-inset ring-ios-separator">
        <span className="text-ios-label-2">Hidden from the stock list.</span>
        <button type="button" onClick={() => run(() => restoreProduct(product.id), onClose)} className="font-medium text-ios-blue">
          Show again
        </button>
      </div>
    ) : null;

  if (product && !editing) {
    const viewMargin = marginPercent(product.purchasePrice, product.sellingPrice);
    const row = (label: string, value: React.ReactNode) => (
      <div className="flex items-baseline justify-between gap-4 px-3.5 py-2.5">
        <span className="flex-none text-[14px] text-ios-label-2">{label}</span>
        <span className="min-w-0 text-right text-[15px] font-medium">{value}</span>
      </div>
    );
    return (
      <Sheet
        open
        onClose={onClose}
        title={product.code}
        subtitle={`${product.categoryName} · ${product.stockQty} in stock`}
        footer={
          <div className="space-y-2">
            <ErrorText error={error} />
            <button type="button" onClick={() => setEditing(true)} className={PRIMARY_BUTTON}>
              Edit
            </button>
          </div>
        }
      >
        <div className="space-y-5 pb-3">
          {hiddenNotice}
          <div className="divide-y divide-ios-separator rounded-ios bg-ios-surface-2 ring-1 ring-inset ring-ios-separator">
            {row("Category", product.categoryName)}
            {row("Code", product.code)}
            {product.description ? row("Description", product.description) : null}
            {row("Sold as", product.unit === "PIECE" ? "Piece (No)" : UNIT_LABEL[product.unit])}
            {row("Purchase price", inr(product.purchasePrice))}
            {row("Selling price", `${inr(product.sellingPrice)}${viewMargin !== null ? ` · ${viewMargin}% margin` : ""}`)}
            {product.source ? row("Bought from", product.source) : null}
            {row("In stock", product.stockQty)}
          </div>
          <p className="text-[13px] text-ios-label-3">
            Stock value: {inr(product.stockQty * product.purchasePrice)} at cost, {inr(product.stockQty * product.sellingPrice)} at selling price.
          </p>
          {historySection}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? "New product" : `Edit ${product.code}`}
      subtitle={isNew ? "Add it to the stock list" : `${product.categoryName} · ${product.stockQty} in stock`}
      footer={
        <div className="space-y-2">
          <ErrorText error={error} />
          <button type="button" disabled={pending} onClick={save} className={PRIMARY_BUTTON}>
            {pending ? "Saving…" : isNew ? "Add product" : "Save changes"}
          </button>
          {isNew ? null : (
            <button type="button" disabled={pending} onClick={() => setEditing(false)} className="h-10 w-full text-[15px] font-medium text-ios-blue">
              Cancel
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5 pb-3">
        {hiddenNotice}

        <Field label="Category">
          <div className="flex flex-wrap gap-2">
            {categoryList.map((category) => (
              <Chip key={category.id} active={categoryId === category.id} onClick={() => pickCategory(category)}>
                {category.name}
              </Chip>
            ))}
            {newCategory ? null : (
              <Chip active={false} onClick={() => setNewCategory({ name: "", prefix: "" })}>
                + New
              </Chip>
            )}
          </div>
          {newCategory ? (
            <div className="mt-2 flex gap-2">
              <input
                autoFocus
                value={newCategory.name}
                onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                placeholder="e.g. Necklace"
                aria-label="New category name"
                className={`${INPUT_CLASS} h-11 flex-1`}
              />
              <input
                value={newCategory.prefix}
                onChange={(e) => setNewCategory({ ...newCategory, prefix: e.target.value.toUpperCase() })}
                placeholder="NK"
                aria-label="Code letters"
                className={`${INPUT_CLASS} h-11 w-20 flex-none`}
              />
              <button type="button" onClick={createCategory} disabled={pending} className="h-11 flex-none rounded-ios bg-ios-blue px-4 text-[15px] font-semibold text-white disabled:opacity-50">
                Add
              </button>
            </div>
          ) : null}
        </Field>

        <div className="grid grid-cols-[7rem_1fr] gap-3">
          <Field label="Code">
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="E020" aria-label="Code" className={INPUT_CLASS} />
          </Field>
          <Field label="Description">
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Butterfly, gold type" aria-label="Description" className={INPUT_CLASS} />
          </Field>
        </div>

        <Field label="Sold as">
          <div className="flex flex-wrap gap-2">
            {AV_UNITS.map((option) => (
              <Chip key={option} active={unit === option} onClick={() => setUnit(option)}>
                {option === "PIECE" ? "Piece (No)" : UNIT_LABEL[option]}
              </Chip>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Purchase price ₹">
            <input inputMode="decimal" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} placeholder="0" aria-label="Purchase price" className={INPUT_CLASS} />
          </Field>
          <Field label="Selling price ₹" hint={margin !== null ? `Margin ${margin}%` : undefined}>
            <input inputMode="decimal" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} placeholder="0" aria-label="Selling price" className={INPUT_CLASS} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Bought from">
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Erode" aria-label="Bought from" className={INPUT_CLASS} />
          </Field>
          {isNew ? (
            <Field label="Opening stock">
              <input inputMode="numeric" value={openingQty} onChange={(e) => setOpeningQty(e.target.value)} aria-label="Opening stock" className={INPUT_CLASS} />
            </Field>
          ) : null}
        </div>

        {product ? (
          <>
            <section className="rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
              <h3 className="text-[15px] font-semibold">Correct the stock</h3>
              <p className="pb-2 text-[13px] text-ios-label-2">
                Counted the shelf? Enter what is really there — the difference is recorded.
              </p>
              <div className="flex gap-2">
                <input inputMode="numeric" value={counted} onChange={(e) => setCounted(e.target.value)} aria-label="Counted stock" className={`${INPUT_CLASS} h-11 w-24 flex-none bg-ios-surface`} />
                <input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="Reason (damaged, gift…)" aria-label="Reason" className={`${INPUT_CLASS} h-11 flex-1 bg-ios-surface`} />
              </div>
              <button
                type="button"
                disabled={pending || counted.trim() === "" || Number(counted) === product.stockQty}
                onClick={() =>
                  run(() => adjustStock(product.id, Math.floor(parseAmount(counted)), adjustNote), onClose)
                }
                className="mt-2 h-10 w-full rounded-ios bg-ios-surface text-[15px] font-semibold text-ios-blue ring-1 ring-inset ring-ios-separator disabled:opacity-50"
              >
                Update stock to {counted || "…"}
              </button>
            </section>

            {product.isActive ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(`Remove ${product.code}? If it was ever sold it is hidden instead, so old bills still read.`)) return;
                  run(() => deleteProduct(product.id), onClose);
                }}
                className="h-11 w-full rounded-ios text-[15px] font-medium text-ios-red active:bg-ios-red-soft"
              >
                Remove product
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </Sheet>
  );
}
