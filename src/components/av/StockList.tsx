"use client";

import { useMemo, useState } from "react";

import { avProductLabel, inr, LOW_STOCK_AT, marginPercent, UNIT_LABEL, type AvCategoryDTO, type AvProductDTO } from "@/lib/av/types";
import { AvHeader } from "./AvDashboard";
import { ProductSheet } from "./ProductSheet";
import { PurchaseSheet } from "./PurchaseSheet";
import { Chip, INPUT_CLASS, PlusIcon, SearchIcon } from "./ui";

type Filter = "all" | "in" | "low" | "hidden";

export function StockList({
  categories,
  products,
  initialFilter,
}: {
  categories: AvCategoryDTO[];
  products: AvProductDTO[];
  initialFilter?: Filter;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>(initialFilter ?? "all");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [editing, setEditing] = useState<AvProductDTO | "new" | null>(null);
  const [purchaseOpen, setPurchaseOpen] = useState(false);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === "hidden" ? p.isActive : !p.isActive) return false;
      if (filter === "in" && p.stockQty <= 0) return false;
      if (filter === "low" && p.stockQty > LOW_STOCK_AT) return false;
      if (categoryId && p.categoryId !== categoryId) return false;
      if (needle && !`${p.code} ${p.categoryName} ${p.description ?? ""} ${p.source ?? ""}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [products, query, filter, categoryId]);

  const groups = useMemo(() => {
    const map = new Map<string, AvProductDTO[]>();
    for (const p of visible) map.set(p.categoryName, [...(map.get(p.categoryName) ?? []), p]);
    return [...map.entries()];
  }, [visible]);

  const pieces = visible.reduce((s, p) => s + p.stockQty, 0);
  const cost = visible.reduce((s, p) => s + p.stockQty * p.purchasePrice, 0);
  const retail = visible.reduce((s, p) => s + p.stockQty * p.sellingPrice, 0);

  return (
    <div className="space-y-5 pb-4">
      <AvHeader title="Stock">
        <button
          type="button"
          onClick={() => setEditing("new")}
          aria-label="Add product"
          title="Add product"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-ios-blue text-white shadow-ios active:scale-95"
        >
          <PlusIcon />
        </button>
      </AvHeader>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="ios-card p-3">
          <p className="text-[12px] text-ios-label-2">Pieces</p>
          <p className="text-[18px] font-bold tabular-nums">{pieces}</p>
        </div>
        <div className="ios-card p-3">
          <p className="text-[12px] text-ios-label-2">At cost</p>
          <p className="text-[18px] font-bold tabular-nums">{inr(cost)}</p>
        </div>
        <div className="ios-card p-3">
          <p className="text-[12px] text-ios-label-2">At selling</p>
          <p className="text-[18px] font-bold tabular-nums">{inr(retail)}</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ios-label-3">
            <SearchIcon />
          </span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search code, name, description" aria-label="Search stock" className={`${INPUT_CLASS} bg-ios-surface pl-10`} />
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["in", "In stock"],
              ["low", "Low / sold out"],
              ["hidden", "Hidden"],
            ] as const
          ).map(([value, label]) => (
            <Chip key={value} active={filter === value} onClick={() => setFilter(value)}>
              {label}
            </Chip>
          ))}
          <button type="button" onClick={() => setPurchaseOpen(true)} className="h-9 rounded-full px-3.5 text-[14px] font-semibold text-ios-blue">
            + Purchase
          </button>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip active={categoryId === null} onClick={() => setCategoryId(null)}>
            Every type
          </Chip>
          {categories.map((c) => (
            <span key={c.id} className="flex-none">
              <Chip active={categoryId === c.id} onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}>
                {c.name}
              </Chip>
            </span>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="ios-card p-5 text-[15px] text-ios-label-2">Nothing matches.</p>
      ) : (
        groups.map(([name, items]) => (
          <section key={name}>
            <h2 className="flex items-baseline justify-between px-1 pb-1.5">
              <span className="text-[17px] font-semibold">{name}</span>
              <span className="text-[13px] text-ios-label-2">{items.reduce((s, p) => s + p.stockQty, 0)} pcs</span>
            </h2>
            <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
              {items.map((p) => {
                const margin = marginPercent(p.purchasePrice, p.sellingPrice);
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => setEditing(p)} className="ios-row w-full text-left active:bg-ios-surface-2">
                      <span className="w-14 flex-none text-[13px] font-semibold text-ios-blue">{p.code}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{p.description ?? avProductLabel(p)}</span>
                        <span className="block truncate text-[12px] text-ios-label-2">
                          Buy {inr(p.purchasePrice)} · Sell {inr(p.sellingPrice)}
                          {margin !== null ? ` · ${margin}%` : ""}
                          {p.source ? ` · ${p.source}` : ""}
                        </span>
                      </span>
                      <span className="flex-none text-right">
                        <span
                          className={`block text-[17px] font-bold tabular-nums ${
                            p.stockQty === 0 ? "text-ios-red" : p.stockQty <= LOW_STOCK_AT ? "text-ios-orange" : ""
                          }`}
                        >
                          {p.stockQty}
                        </span>
                        <span className="block text-[11px] text-ios-label-3">{UNIT_LABEL[p.unit] === "No" ? "pcs" : UNIT_LABEL[p.unit].toLowerCase()}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {editing ? (
        <ProductSheet
          key={editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          categories={categories}
          products={products}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {purchaseOpen ? <PurchaseSheet products={products} onClose={() => setPurchaseOpen(false)} /> : null}
    </div>
  );
}
