import type { ListItemDTO } from "./types";
import { estimateCost, sizeOf, type UnitType } from "./units";

type LastPaid = Pick<
  ListItemDTO,
  | "lastPrice"
  | "lastPriceQuantity"
  | "lastPriceUnitType"
  | "lastPriceSizeValue"
  | "lastPriceSizeUnit"
>;

export type EstimateRow = {
  quantity: number;
  unitType: UnitType;
  sizeValue: number | null | undefined;
  sizeUnit: UnitType | null | undefined;
  /** Undefined when nothing is known about the item. */
  last: LastPaid | undefined;
};

export type Estimate = {
  total: number;
  itemCount: number;
  /** On the list at quantity 0, so not in the total yet. */
  toCheck: number;
  /** Have a quantity but no usable last price, so not in the total either. */
  unpriced: number;
};

/** What a set of rows would cost at last-paid prices, and what that leaves out. */
export function estimateRows(rows: EstimateRow[]): Estimate {
  const result: Estimate = { total: 0, itemCount: rows.length, toCheck: 0, unpriced: 0 };
  for (const { quantity, unitType, sizeValue, sizeUnit, last } of rows) {
    if (quantity === 0) {
      result.toCheck += 1;
      continue;
    }
    const cost = last
      ? estimateCost(
          { quantity, unit: unitType, size: sizeOf(sizeValue, sizeUnit) },
          {
            price: last.lastPrice,
            quantity: last.lastPriceQuantity,
            unit: last.lastPriceUnitType,
            size: sizeOf(last.lastPriceSizeValue, last.lastPriceSizeUnit),
          },
        )
      : null;
    if (cost === null) result.unpriced += 1;
    else result.total += cost;
  }
  return result;
}

/** "₹1,308" — whole rupees; paise would claim a precision an estimate lacks. */
export function formatEstimate(total: number): string {
  return `₹${Math.round(total).toLocaleString("en-IN")}`;
}
