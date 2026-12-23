"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Sheet } from "@/components/Sheet";
import { BottomBar, EstimateBar } from "@/components/list/EstimateBar";
import { ShopFilter } from "@/components/list/ShopFilter";
import { SizePill } from "@/components/SizePill";
import { Stepper } from "@/components/Stepper";
import {
  copyPreviousList,
  finalizeList,
  getItemPriceHistory,
  moveListItems,
  removeListItem,
  removeListItems,
  updateListItem,
} from "@/lib/actions";
import { monthKeyToLabel } from "@/lib/dates";
import { estimateRows, formatEstimate } from "@/lib/estimate";
import { displayName, displayNameLine, useLanguage } from "@/lib/language";
import { matchesListQuery } from "@/lib/list-search";
import {
  formatPrice,
  formatQty,
  formatQtyWithSize,
  sizeOf,
  type UnitType,
} from "@/lib/units";
import type { ListDetailDTO, ListItemDTO, PriceHistoryDTO, ShopDTO } from "@/lib/types";

type DraftEditorProps = {
  list: ListDetailDTO;
  query: string;
  /** The ticked rows, or null when the list isn't in select mode. */
  selectedIds: ReadonlySet<number> | null;
  onSelectedChange: (ids: ReadonlySet<number> | null) => void;
  onFinalized: () => void;
};

export function DraftEditor({
  list,
  query,
  selectedIds,
  onSelectedChange,
  onFinalized,
}: DraftEditorProps) {
  const router = useRouter();
  const { language } = useLanguage();
  const [shopPickerFor, setShopPickerFor] = useState<ListItemDTO | null>(null);
  const [pickedShopId, setShopId] = useState<number | null | undefined>(undefined);
  // Moving the last item out of the filtered shop takes its chip away too;
  // fall back to every shop rather than an empty page with nothing selected.
  const shopId = list.items.some((item) => item.shopId === pickedShopId) ? pickedShopId : undefined;
  const [movePickerOpen, setMovePickerOpen] = useState(false);
  /** The one row whose shop / history / remove buttons are showing. */
  const [openRowId, setOpenRowId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [expandedItemId, setExpandedItemId] = useState<number | null>(null);
  const [historyByItem, setHistoryByItem] = useState<Record<number, PriceHistoryDTO[] | undefined>>({});

  const toggleHistory = (item: ListItemDTO) => {
    setExpandedItemId((current) => (current === item.id ? null : item.id));
    if (!(item.itemId in historyByItem)) {
      getItemPriceHistory(item.itemId).then((history) =>
        setHistoryByItem((prev) => ({ ...prev, [item.itemId]: history })),
      );
    }
  };

  const matches = useMemo(
    () => list.items.filter((item) => matchesListQuery(item, query)),
    [list.items, query],
  );

  // Every shop on the list keeps its chip; the counts follow the search.
  const shopOptions = useMemo(() => {
    const matched = new Set(matches.map((item) => item.id));
    const counts = new Map<number | null, { name: string; count: number }>();
    for (const item of list.items) {
      const key = item.shopId;
      const entry = counts.get(key) ?? { name: item.shopName ?? "Not set", count: 0 };
      if (matched.has(item.id)) entry.count += 1;
      counts.set(key, entry);
    }
    return [...counts.entries()]
      .map(([id, value]) => ({ id, name: value.name, count: value.count }))
      .sort((a, b) => {
        if (a.id === null) return 1;
        if (b.id === null) return -1;
        return a.name.localeCompare(b.name);
      });
  }, [list.items, matches]);

  const visibleItems = useMemo(
    () => (shopId === undefined ? matches : matches.filter((item) => item.shopId === shopId)),
    [matches, shopId],
  );

  // Optimistic quantity/unit keep the stepper responsive while the action runs.
  const [overrides, setOverrides] = useState<Record<number, { quantity: number; unitType: UnitType }>>({});
  const stateOf = (item: ListItemDTO) =>
    overrides[item.id] ?? { quantity: item.quantity, unitType: item.unitType };

  const changeQuantity = (item: ListItemDTO, quantity: number, unitType: UnitType) => {
    setOverrides((current) => ({ ...current, [item.id]: { quantity, unitType } }));
    startTransition(async () => {
      const result = await updateListItem({ listItemId: item.id, quantity, unitType });
      if (!result.ok) setError(result.error);
      router.refresh();
    });
  };

  const changeShop = (item: ListItemDTO, shopId: number | null) => {
    setShopPickerFor(null);
    startTransition(async () => {
      const result = await updateListItem({ listItemId: item.id, shopId });
      if (!result.ok) setError(result.error);
      router.refresh();
    });
  };

  const remove = (item: ListItemDTO) => {
    startTransition(async () => {
      const result = await removeListItem(item.id);
      if (!result.ok) setError(result.error);
      router.refresh();
    });
  };

  const estimateOf = (items: ListItemDTO[]) =>
    estimateRows(
      items.map((item) => ({
        ...stateOf(item),
        sizeValue: item.sizeValue,
        sizeUnit: item.sizeUnit,
        last: item,
      })),
    );

  const toggleRow = (item: ListItemDTO) => {
    setExpandedItemId(null);
    setOpenRowId((current) => (current === item.id ? null : item.id));
  };

  const toggleSelected = (ids: number[], selected: boolean) => {
    const next = new Set(selectedIds);
    for (const id of ids) {
      if (selected) next.add(id);
      else next.delete(id);
    }
    onSelectedChange(next);
  };

  // The bars that start these sit at the bottom of a long page, and their
  // messages at the top of it.
  const report = (message: { error?: string; notice?: string }) => {
    setError(message.error ?? null);
    setNotice(message.notice ?? null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const moveSelected = (target: number | null) => {
    setMovePickerOpen(false);
    const listItemIds = [...(selectedIds ?? [])];
    const shopName = list.shops.find((shop) => shop.id === target)?.name ?? "Not set";
    startTransition(async () => {
      const result = await moveListItems({ listId: list.id, listItemIds, shopId: target });
      if (!result.ok) {
        report({ error: result.error });
        return;
      }
      const { moved, skipped } = result.data;
      onSelectedChange(null);
      report({
        notice: `${moved} ${moved === 1 ? "item" : "items"} moved to ${shopName}.${
          skipped > 0 ? ` ${skipped} already listed there, so not moved.` : ""
        }`,
      });
      router.refresh();
    });
  };

  const removeSelected = () => {
    const listItemIds = [...(selectedIds ?? [])];
    const noun = listItemIds.length === 1 ? "item" : "items";
    if (!window.confirm(`Remove ${listItemIds.length} ${noun} from this list?`)) return;
    startTransition(async () => {
      const result = await removeListItems({ listId: list.id, listItemIds });
      if (!result.ok) {
        report({ error: result.error });
        return;
      }
      onSelectedChange(null);
      report({ notice: `${result.data.removed} ${noun} removed.` });
      router.refresh();
    });
  };

  const copyLastMonth = () => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await copyPreviousList({ listId: list.id });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const { copied, skipped, sourceName } = result.data;
      const items = copied === 1 ? "item" : "items";
      setNotice(
        copied === 0
          ? `Nothing to copy — every item from ${sourceName} is already on this list.`
          : `Copied ${copied} ${items} from ${sourceName}${skipped > 0 ? ` · ${skipped} already here` : ""}.`,
      );
      router.refresh();
    });
  };

  const finalize = () => {
    setError(null);
    const zeroCount = list.items.filter((item) => stateOf(item).quantity === 0).length;
    // Always asked, now that the button is in reach the whole time.
    const proceed = window.confirm(
      zeroCount > 0
        ? `${zeroCount} ${zeroCount === 1 ? "item is" : "items are"} still at 0 quantity and will be removed when you finalize. Continue?`
        : `Finalize ${list.name}?`,
    );
    if (!proceed) return;
    startTransition(async () => {
      const result = await finalizeList(list.id);
      if (!result.ok) {
        report({ error: result.error });
        return;
      }
      onFinalized();
      router.refresh();
    });
  };

  const byShop = groupByShop(visibleItems);

  return (
    <div className="space-y-5 pb-20">
      {selectedIds || query.trim() ? null : (
      <Link
        href={`/grocery/lists/${list.id}/add`}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-ios bg-ios-blue text-[17px] font-semibold text-white transition active:scale-[0.98]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
          <path
            d="M12 6v12M6 12h12"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
          />
        </svg>
        Add item
      </Link>
      )}

      {list.items.length > 0 ? (
        <ShopFilter
          options={shopOptions}
          value={shopId}
          onChange={setShopId}
          total={matches.length}
        />
      ) : null}

      {error ? (
        <p className="rounded-ios bg-ios-red-soft px-4 py-3 text-[14px] text-ios-red">{error}</p>
      ) : null}

      {notice ? (
        <p className="rounded-ios bg-ios-surface-2 px-4 py-3 text-[14px] text-ios-label-2 ring-1 ring-inset ring-ios-separator">
          {notice}
        </p>
      ) : null}

      {list.items.length === 0 ? (
        <div className="ios-card p-8 text-center">
          <p className="text-[17px] font-medium">Nothing on the list yet</p>
          <p className="mt-1 text-[15px] text-ios-label-2">
            Search your master list and set the quantity and shop for each item.
          </p>

          {list.copySource ? (
            <div className="mt-5 border-t border-ios-separator pt-5">
              <button
                type="button"
                onClick={copyLastMonth}
                disabled={pending}
                className="flex h-12 w-full items-center justify-center rounded-ios bg-ios-surface-2 text-[17px] font-semibold text-ios-blue ring-1 ring-inset ring-ios-separator transition active:scale-[0.98] disabled:opacity-50"
              >
                {pending ? "Copying…" : `Copy ${monthKeyToLabel(list.copySource.monthKey)}`}
              </button>
              <p className="mt-2 text-[13px] text-ios-label-2">
                Brings over all {list.copySource.itemCount} items from {list.copySource.name} with
                the same quantities and shops. Edit or remove anything you don&apos;t need.
              </p>
            </div>
          ) : null}
        </div>
      ) : visibleItems.length === 0 ? (
        <p className="ios-card p-6 text-center text-[15px] text-ios-label-2">
          {query.trim() ? `Nothing here matched “${query.trim()}”.` : "No items for this shop."}
        </p>
      ) : (
        <div className="space-y-5">
          {byShop.map(([shopName, items]) => {
            const cost = estimateOf(items);
            const ids = items.map((item) => item.id);
            const allSelected = selectedIds !== null && ids.every((id) => selectedIds.has(id));
            return (
            <section key={shopName}>
              <div className="flex items-baseline justify-between gap-3 px-1 pb-1.5 text-[13px] font-semibold">
                <p className="truncate uppercase tracking-wide text-ios-label-3">
                  {shopName} · {items.length}
                </p>
                {selectedIds ? (
                  <button
                    type="button"
                    onClick={() => toggleSelected(ids, !allSelected)}
                    className="flex-none text-ios-blue active:opacity-60"
                  >
                    {allSelected ? "Clear all" : "Select all"}
                  </button>
                ) : (
                  <p className="flex-none tabular-nums text-ios-label-2">
                    {cost.total > 0 ? `≈ ${formatEstimate(cost.total)}` : ""}
                    {cost.unpriced > 0 ? (
                      <span className="font-normal text-ios-label-3">
                        {cost.total > 0 ? " · " : ""}
                        {cost.unpriced} without price
                      </span>
                    ) : null}
                  </p>
                )}
              </div>
              <ul className="ios-card divide-y divide-ios-separator overflow-hidden">
                {items.map((item) => {
                  const name = displayName(item, language);
                  const size = sizeOf(item.sizeValue, item.sizeUnit);
                  const state = stateOf(item);
                  const open = openRowId === item.id;
                  const expanded = expandedItemId === item.id;
                  const history = historyByItem[item.itemId];
                  const names = (
                    <>
                      {/* One pill for the row — the size the stepper is
                          counting — rather than a suffix on each of the
                          two names. */}
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[16px] font-medium">{name.primary}</span>
                        <SizePill size={size} />
                      </span>
                      <span className="flex items-center gap-1 text-[13px] text-ios-label-2">
                        {state.quantity === 0 ? (
                          <span className="flex-none text-ios-orange">Check availability ·</span>
                        ) : null}
                        <span className="truncate">{name.secondary}</span>
                        {selectedIds ? null : (
                          <svg
                            viewBox="0 0 24 24"
                            className={`h-3 w-3 flex-none text-ios-blue transition-transform ${open ? "rotate-180" : ""}`}
                            aria-hidden
                          >
                            <path
                              d="M6 9l6 6 6-6"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                    </>
                  );

                  if (selectedIds) {
                    const selected = selectedIds.has(item.id);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={selected}
                          aria-label={item.nameEn}
                          onClick={() => toggleSelected([item.id], !selected)}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-ios-surface-2"
                        >
                          <span
                            className={`flex h-6 w-6 flex-none items-center justify-center rounded-full ${
                              selected
                                ? "bg-ios-blue text-white"
                                : "ring-2 ring-inset ring-ios-label-3"
                            }`}
                          >
                            {selected ? (
                              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                                <path
                                  d="M5 13l4.5 4.5L19 7"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            ) : null}
                          </span>
                          <span className="min-w-0 flex-1">{names}</span>
                          <span className="flex-none text-[15px] tabular-nums text-ios-label-2">
                            {formatQty(state.quantity, state.unitType)}
                          </span>
                        </button>
                      </li>
                    );
                  }

                  return (
                  <li key={item.id} className="px-4 py-1.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleRow(item)}
                        aria-expanded={open}
                        className="min-w-0 flex-1 py-1 text-left active:opacity-60"
                      >
                        {names}
                      </button>
                      <Stepper
                        value={state.quantity}
                        unit={state.unitType}
                        size="compact"
                        minOverride={0}
                        onBelowMin={() => remove(item)}
                        onChange={(quantity, unitType) => changeQuantity(item, quantity, unitType)}
                        quickTitle={name.primary}
                        aria-label={`Quantity for ${item.nameEn}`}
                      />
                    </div>

                    {open ? (
                    <div className="mb-1.5 mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShopPickerFor(item)}
                        className="h-8 rounded-full bg-ios-surface-2 px-3 text-[13px] font-medium text-ios-label-2 ring-1 ring-inset ring-ios-separator active:scale-95"
                      >
                        {item.shopName ?? "Pick shop"}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHistory(item)}
                        className="flex h-8 items-center gap-1 rounded-full bg-ios-surface-2 px-3 text-[13px] font-medium text-ios-blue ring-1 ring-inset ring-ios-separator active:scale-95"
                      >
                        Price history
                        <svg
                          viewBox="0 0 24 24"
                          className={`h-3 w-3 flex-none transition-transform ${expanded ? "rotate-180" : ""}`}
                          aria-hidden
                        >
                          <path
                            d="M6 9l6 6 6-6"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(item)}
                        disabled={pending}
                        className="h-8 rounded-full px-3 text-[13px] font-medium text-ios-red active:opacity-60"
                      >
                        Remove
                      </button>
                    </div>
                    ) : null}

                    {open && expanded ? (
                      <div className="mb-1.5 mt-2 rounded-ios bg-ios-surface-2 p-3 ring-1 ring-inset ring-ios-separator">
                        {history === undefined ? (
                          <p className="text-[13px] text-ios-label-2">Loading…</p>
                        ) : history.length === 0 ? (
                          <p className="text-[13px] text-ios-label-2">No purchases recorded yet.</p>
                        ) : (
                          <ul className="divide-y divide-ios-separator overflow-hidden rounded-ios bg-ios-surface">
                            {history.slice(0, 5).map((entry) => (
                              <li key={entry.id} className="flex items-center justify-between px-3 py-2">
                                <span className="text-[13px] font-medium tabular-nums">
                                  {formatPrice(entry.price)}
                                  <span className="ml-1.5 text-[12px] font-normal text-ios-label-2">
                                    for{" "}
                                    {formatQtyWithSize(
                                      entry.quantity,
                                      entry.unitType,
                                      sizeOf(entry.sizeValue, entry.sizeUnit),
                                    )}
                                  </span>
                                </span>
                                <span className="text-[12px] text-ios-label-3">
                                  {entry.listName ?? entry.shopName ?? ""}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </li>
                  );
                })}
              </ul>
            </section>
            );
          })}
        </div>
      )}

      {selectedIds ? (
        <BottomBar>
          <button
            type="button"
            onClick={removeSelected}
            disabled={pending || selectedIds.size === 0}
            className="h-10 flex-none rounded-full px-3 text-[15px] font-semibold text-ios-red active:opacity-60 disabled:opacity-40"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={() => setMovePickerOpen(true)}
            disabled={pending || selectedIds.size === 0}
            className="ml-auto h-10 flex-none rounded-full bg-ios-blue px-4 text-[14px] font-semibold text-white transition active:scale-95 disabled:opacity-40"
          >
            {pending ? "Saving…" : "Move to shop"}
          </button>
        </BottomBar>
      ) : list.items.length > 0 ? (
        <EstimateBar
          estimate={estimateOf(list.items)}
          action={
            <button
              type="button"
              onClick={finalize}
              disabled={pending}
              className="h-10 flex-none rounded-full bg-ios-blue px-4 text-[14px] font-semibold text-white transition active:scale-95 disabled:opacity-50"
            >
              Finalize
            </button>
          }
        />
      ) : null}

      <ShopPickerSheet
        open={shopPickerFor !== null}
        title="Shop by"
        subtitle={shopPickerFor ? displayNameLine(shopPickerFor, language) : undefined}
        shops={list.shops}
        current={shopPickerFor?.shopId}
        onClose={() => setShopPickerFor(null)}
        onPick={(target) => {
          if (shopPickerFor) changeShop(shopPickerFor, target);
        }}
      />
      <ShopPickerSheet
        open={movePickerOpen}
        title="Move to shop"
        subtitle={`${selectedIds?.size ?? 0} selected`}
        shops={list.shops}
        onClose={() => setMovePickerOpen(false)}
        onPick={moveSelected}
      />
    </div>
  );
}

function ShopPickerSheet({
  open,
  title,
  subtitle,
  shops,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  shops: ShopDTO[];
  /** The shop to tick; leave out when there isn't a single current one. */
  current?: number | null;
  onClose: () => void;
  onPick: (shopId: number | null) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
        <ul className="divide-y divide-ios-separator overflow-hidden rounded-ios bg-ios-surface-2">
          {shops.map((shop) => (
            <li key={shop.id}>
              <button
                type="button"
                onClick={() => onPick(shop.id)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[16px] active:bg-ios-separator/40"
              >
                {shop.name}
                {current === shop.id ? <Check /> : null}
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => onPick(null)}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[16px] text-ios-label-2 active:bg-ios-separator/40"
            >
              Not set
              {current === null ? <Check /> : null}
            </button>
          </li>
        </ul>
    </Sheet>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 text-ios-blue" aria-hidden>
      <path
        d="M5 13l4.5 4.5L19 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Groups rows by shop, keeping "Not set" last. */
export function groupByShop(items: ListItemDTO[]): [string, ListItemDTO[]][] {
  const grouped = new Map<string, ListItemDTO[]>();
  for (const item of items) {
    const key = item.shopName ?? "Not set";
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  return [...grouped.entries()].sort(([a], [b]) => {
    if (a === "Not set") return 1;
    if (b === "Not set") return -1;
    return a.localeCompare(b);
  });
}
