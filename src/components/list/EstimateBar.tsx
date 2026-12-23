"use client";

import Link from "next/link";

type EstimateBarProps = {
  listId: number;
  total: number;
  itemCount: number;
  /** On the list at quantity 0, so not in the total yet. */
  toCheck: number;
  /** Have a quantity but no usable last price, so not in the total either. */
  unpriced: number;
};

/**
 * What the list would cost at last-paid prices, pinned above the tab bar the
 * same way ListSearchBar is. Says what the figure leaves out, so a low total
 * is never mistaken for a complete one.
 */
export function EstimateBar({ listId, total, itemCount, toCheck, unpriced }: EstimateBarProps) {
  const detail = [
    `${itemCount} ${itemCount === 1 ? "item" : "items"}`,
    toCheck > 0 ? `${toCheck} to check` : null,
    unpriced > 0 ? `${unpriced} without price` : null,
  ].filter(Boolean);

  return (
    <div
      className="fixed inset-x-0 z-20 border-t border-ios-separator bg-ios-bg/90 px-4 pt-2 backdrop-blur-xl md:left-64"
      style={{
        bottom: "var(--tab-bar-height)",
        paddingBottom: "calc(0.5rem + var(--bottom-bar-safe))",
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-[20px] font-bold tabular-nums">
            ₹{Math.round(total).toLocaleString("en-IN")}
            <span className="ml-1.5 text-[13px] font-medium text-ios-label-2">estimated</span>
          </p>
          <p className="truncate text-[12px] text-ios-label-2">{detail.join(" · ")}</p>
        </div>
        <Link
          href={`/grocery/lists/${listId}`}
          className="flex h-10 flex-none items-center rounded-full bg-ios-blue px-4 text-[14px] font-semibold text-white transition active:scale-95"
        >
          Review list
        </Link>
      </div>
    </div>
  );
}
