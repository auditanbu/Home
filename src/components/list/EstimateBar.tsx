"use client";

import { formatEstimate, type Estimate } from "@/lib/estimate";

/** A bar pinned above the tab bar, the same way ListSearchBar is. */
export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 z-20 border-t border-ios-separator bg-ios-bg/90 px-4 pt-2 backdrop-blur-xl md:left-64"
      style={{
        bottom: "var(--tab-bar-height)",
        paddingBottom: "calc(0.5rem + var(--bottom-bar-safe))",
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3">{children}</div>
    </div>
  );
}

/**
 * What the list would cost at last-paid prices, beside the page's next step.
 * Says what the figure leaves out, so a low total is never mistaken for a
 * complete one.
 */
export function EstimateBar({ estimate, action }: { estimate: Estimate; action: React.ReactNode }) {
  const { total, itemCount, toCheck, unpriced } = estimate;
  const detail = [
    `${itemCount} ${itemCount === 1 ? "item" : "items"}`,
    toCheck > 0 ? `${toCheck} to check` : null,
    unpriced > 0 ? `${unpriced} without price` : null,
  ].filter(Boolean);

  return (
    <BottomBar>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[20px] font-bold tabular-nums">
          {formatEstimate(total)}
          <span className="ml-1.5 text-[13px] font-medium text-ios-label-2">estimated</span>
        </p>
        <p className="truncate text-[12px] text-ios-label-2">{detail.join(" · ")}</p>
      </div>
      {action}
    </BottomBar>
  );
}
