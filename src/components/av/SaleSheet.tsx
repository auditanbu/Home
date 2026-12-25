"use client";

import { useMemo, useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { saveSale } from "@/lib/av/actions";
import { AV_MODES, avProductLabel, inr, MODE_LABEL, type AvPayMode, type AvProductDTO, type AvSaleDTO, type AvSaleStatus } from "@/lib/av/types";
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

type Line = { productId: number; qty: number; price: string };

/**
 * New bill, or an existing one reopened. Products are picked from stock;
 * each line's price starts at the selling price and can be changed for a
 * bargain. A product can never be sold past what is on the shelf — counting
 * what this bill already took, when it is being edited.
 */
export function SaleSheet({
  products,
  sale,
  onClose,
  onSaved,
}: {
  products: AvProductDTO[];
  sale: AvSaleDTO | null;
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const [lines, setLines] = useState<Line[]>(
    () => sale?.items.map((item) => ({ productId: item.productId, qty: item.qty, price: String(item.unitPrice) })) ?? [],
  );
  const [query, setQuery] = useState("");
  const [customerName, setCustomerName] = useState(sale?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(sale?.customerPhone ?? "");
  const [date, setDate] = useState(sale ? isoToDateInput(sale.soldAt) : todayIst());
  const [mode, setMode] = useState<AvPayMode>(sale?.mode ?? "GPAY");
  const [status, setStatus] = useState<AvSaleStatus>(sale?.status ?? "PAID");
  const [discount, setDiscount] = useState(sale?.discount ? String(sale.discount) : "");
  const [shipping, setShipping] = useState(sale?.shipping ? String(sale.shipping) : "");
  const [note, setNote] = useState(sale?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  /** What this bill already holds, which is free to it again while editing. */
  const heldByBill = useMemo(() => {
    const held = new Map<number, number>();
    for (const item of sale?.items ?? []) held.set(item.productId, (held.get(item.productId) ?? 0) + item.qty);
    return held;
  }, [sale]);
  const available = (productId: number) => (byId.get(productId)?.stockQty ?? 0) + (heldByBill.get(productId) ?? 0);

  const inBill = new Set(lines.map((line) => line.productId));
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? products
        .filter((p) => p.isActive && !inBill.has(p.id))
        .filter((p) =>
          `${p.code} ${p.categoryName} ${p.description ?? ""}`.toLowerCase().includes(needle),
        )
        .slice(0, 12)
    : [];

  const subtotal = lines.reduce((sum, line) => sum + line.qty * parseAmount(line.price), 0);
  const total = subtotal - parseAmount(discount) + parseAmount(shipping);

  const addProduct = (product: AvProductDTO) => {
    if (available(product.id) <= 0) return;
    setLines((current) => [...current, { productId: product.id, qty: 1, price: String(product.sellingPrice) }]);
    setQuery("");
  };

  const updateLine = (productId: number, patch: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.productId === productId ? { ...line, ...patch } : line)));

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await safely(() =>
        saveSale({
          id: sale?.id ?? null,
          soldAt: dateInputToIso(date, sale?.soldAt),
          customerName,
          customerPhone,
          mode,
          status,
          discount: parseAmount(discount),
          shipping: parseAmount(shipping),
          note,
          items: lines.map((line) => ({ productId: line.productId, qty: line.qty, unitPrice: parseAmount(line.price) })),
        }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(result.data.id);
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={sale ? `Edit bill #${sale.billNo}` : "New sale"}
      subtitle="Pick items — stock comes off when you save"
      footer={
        <div className="space-y-2">
          <ErrorText error={error} />
          <div className="flex items-center justify-between text-[15px]">
            <span className="text-ios-label-2">
              {lines.reduce((sum, line) => sum + line.qty, 0)} pcs
            </span>
            <span className="text-[20px] font-bold tabular-nums">{inr(Math.max(0, total))}</span>
          </div>
          <button type="button" disabled={pending || lines.length === 0} onClick={submit} className={PRIMARY_BUTTON}>
            {pending ? "Saving…" : sale ? "Save bill" : "Save & make bill"}
          </button>
        </div>
      }
    >
      <div className="space-y-5 pb-3">
        <Field label="Add item">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ios-label-3">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Code or name — E005, chain, butterfly"
              aria-label="Search products"
              className={`${INPUT_CLASS} pl-10`}
            />
          </div>
          {matches.length > 0 ? (
            <ul className="mt-2 divide-y divide-ios-separator overflow-hidden rounded-ios ring-1 ring-inset ring-ios-separator">
              {matches.map((product) => {
                const left = available(product.id);
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      disabled={left <= 0}
                      onClick={() => addProduct(product)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-ios-surface-2 disabled:opacity-45"
                    >
                      <span className="w-14 flex-none text-[13px] font-semibold text-ios-blue">{product.code}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px]">{avProductLabel(product)}</span>
                      <span className="flex-none text-right text-[13px] tabular-nums">
                        <span className="block font-medium">{inr(product.sellingPrice)}</span>
                        <span className={left <= 0 ? "text-ios-red" : "text-ios-label-3"}>
                          {left <= 0 ? "Out of stock" : `${left} left`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : needle ? (
            <p className="pt-2 text-[13px] text-ios-label-3">No product matches “{query}”.</p>
          ) : null}
        </Field>

        {lines.length > 0 ? (
          <ul className="space-y-2">
            {lines.map((line) => {
              const product = byId.get(line.productId);
              if (!product) return null;
              const max = available(line.productId);
              return (
                <li key={line.productId} className="rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium">{avProductLabel(product)}</p>
                      <p className="text-[12px] text-ios-label-3">
                        {product.code} · {max} in stock
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLines((current) => current.filter((l) => l.productId !== line.productId))}
                      className="flex-none text-[13px] font-medium text-ios-red active:opacity-60"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <QtyStepper value={line.qty} max={max} onChange={(qty) => updateLine(line.productId, { qty })} />
                    <div className="flex min-w-0 flex-1 items-center rounded-ios bg-ios-surface px-3 ring-1 ring-inset ring-ios-separator focus-within:ring-2 focus-within:ring-ios-blue">
                      <span className="text-ios-label-2">₹</span>
                      <input
                        inputMode="decimal"
                        value={line.price}
                        onChange={(event) => updateLine(line.productId, { price: event.target.value })}
                        aria-label={`Price of ${product.code}`}
                        className="h-10 w-full min-w-0 bg-transparent px-1.5 text-[16px] tabular-nums outline-none"
                      />
                    </div>
                    <span className="w-16 flex-none text-right text-[15px] font-semibold tabular-nums">
                      {inr(line.qty * parseAmount(line.price))}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-ios bg-ios-surface-2 p-4 text-center text-[14px] text-ios-label-2">
            Search above and tap an item to add it to the bill.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer">
            <input
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="Name (optional)"
              aria-label="Customer name"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Phone">
            <input
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              inputMode="tel"
              placeholder="For WhatsApp"
              aria-label="Customer phone"
              className={INPUT_CLASS}
            />
          </Field>
        </div>

        <Field label="Date">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Date" className={INPUT_CLASS} />
        </Field>

        <Field label="Payment">
          <div className="flex flex-wrap gap-2">
            {AV_MODES.map((option) => (
              <Chip key={option} active={mode === option} onClick={() => setMode(option)}>
                {MODE_LABEL[option]}
              </Chip>
            ))}
            <span className="mx-1 w-px self-stretch bg-ios-separator" />
            <Chip active={status === "PAID"} onClick={() => setStatus("PAID")}>
              Paid
            </Chip>
            <Chip active={status === "PENDING"} onClick={() => setStatus("PENDING")}>
              Pending
            </Chip>
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Discount ₹">
            <input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" aria-label="Discount" className={INPUT_CLASS} />
          </Field>
          <Field label="Shipping ₹">
            <input inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} placeholder="0" aria-label="Shipping" className={INPUT_CLASS} />
          </Field>
        </div>

        <Field label="Note">
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" aria-label="Note" className={INPUT_CLASS} />
        </Field>
      </div>
    </Sheet>
  );
}
