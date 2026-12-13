/**
 * AV Collections — shapes passed from the server to client components.
 * Decimals arrive as plain numbers (rupees) and dates as ISO strings.
 */

export type AvUnit = "SET" | "POCKET" | "PIECE";
export type AvPayMode = "CASH" | "GPAY" | "OTHER";
export type AvSaleStatus = "PAID" | "PENDING";
export type AvLedgerKind = "SALE" | "PURCHASE" | "PURCHASE_RETURN" | "OTHER";
export type AvMoveReason = "OPENING" | "PURCHASE" | "SALE" | "RETURN" | "ADJUST";

export const AV_UNITS: AvUnit[] = ["SET", "PIECE", "POCKET"];
export const AV_MODES: AvPayMode[] = ["CASH", "GPAY", "OTHER"];

export const UNIT_LABEL: Record<AvUnit, string> = { SET: "Set", POCKET: "Pocket", PIECE: "No" };
export const MODE_LABEL: Record<AvPayMode, string> = { CASH: "Cash", GPAY: "G Pay", OTHER: "Other" };
export const KIND_LABEL: Record<AvLedgerKind, string> = {
  SALE: "Sales",
  PURCHASE: "Purchase",
  PURCHASE_RETURN: "Purchase return",
  OTHER: "Others",
};
export const REASON_LABEL: Record<AvMoveReason, string> = {
  OPENING: "Opening stock",
  PURCHASE: "Purchase",
  SALE: "Sale",
  RETURN: "Returned to supplier",
  ADJUST: "Adjustment",
};

/** A product at or below this many pieces is flagged as running low. */
export const LOW_STOCK_AT = 1;

export type AvCategoryDTO = { id: number; name: string; codePrefix: string };

export type AvProductDTO = {
  id: number;
  code: string;
  categoryId: number;
  categoryName: string;
  description: string | null;
  unit: AvUnit;
  purchasePrice: number;
  sellingPrice: number;
  stockQty: number;
  source: string | null;
  isActive: boolean;
};

export type AvSaleItemDTO = {
  id: number;
  productId: number;
  code: string;
  categoryName: string;
  description: string | null;
  unit: AvUnit;
  qty: number;
  unitPrice: number;
  purchasePrice: number;
  amount: number;
};

export type AvSaleDTO = {
  id: number;
  billNo: number;
  soldAt: string;
  customerName: string | null;
  customerPhone: string | null;
  mode: AvPayMode;
  status: AvSaleStatus;
  discount: number;
  shipping: number;
  /** Sum of the item lines, before discount and shipping. */
  subtotal: number;
  total: number;
  /** Items at selling price less their cost, less the discount. */
  profit: number;
  note: string | null;
  items: AvSaleItemDTO[];
};

export type AvLedgerRowDTO = {
  id: number;
  at: string;
  kind: AvLedgerKind;
  person: string | null;
  mode: AvPayMode | null;
  received: number;
  sent: number;
  note: string | null;
  saleId: number | null;
  billNo: number | null;
  /** Stock lines bought (or sent back) with this line: purchases and returns only. */
  stockLines: number;
  /** Courier/travel lines saved with this purchase or return. */
  extraLines: number;
  /** For a courier/travel line saved with a purchase: that purchase line. */
  parentId: number | null;
  /** Running balance after this line, counting every line before it. */
  balance: number;
};

/** One month of the cash book, for the all-time summary. */
export type AvStatementMonthDTO = {
  monthKey: string;
  opening: number;
  received: number;
  sent: number;
  closing: number;
  lines: number;
};

/** Every month from the first line on, with all-time totals. */
export type AvStatementSummaryDTO = {
  months: AvStatementMonthDTO[];
  /** Balance before the first line: always 0, the book starts empty. */
  opening: number;
  totalReceived: number;
  totalSent: number;
  closing: number;
};

export type AvStatementDTO = {
  monthKey: string;
  opening: number;
  rows: AvLedgerRowDTO[];
  totalReceived: number;
  totalSent: number;
  closing: number;
};

export type AvDashboardDTO = {
  /** Null for all-time totals. */
  monthKey: string | null;
  /** Money in from sales this month, from the cash book (bills and older sales alike). */
  salesReceived: number;
  billCount: number;
  /** Profit on this month's bills. */
  profit: number;
  cashIn: number;
  gpayIn: number;
  /** Paid for purchases, less refunds on purchase returns. */
  purchasesSent: number;
  returnsReceived: number;
  pendingTotal: number;
  pendingCount: number;
  balance: number;
  stockPieces: number;
  stockCost: number;
  stockRetail: number;
  lowStock: AvProductDTO[];
  recentSales: AvSaleDTO[];
};

export type AvMoveDTO = {
  id: number;
  at: string;
  qtyChange: number;
  reason: AvMoveReason;
  note: string | null;
  billNo: number | null;
  saleId: number | null;
};

export function avProductLabel(product: { categoryName: string; description: string | null }): string {
  return product.description?.trim() ? `${product.categoryName} - ${product.description.trim()}` : product.categoryName;
}

/** Whole rupees when there are no paise, two places otherwise — ₹1,680 or ₹5.33. */
export function inr(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const whole = Number.isInteger(rounded);
  const digits = Math.abs(rounded).toLocaleString("en-IN", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `−₹${digits}` : `₹${digits}`;
}

/** Selling price over purchase price, as the Excel's margin column: 30 on 10 is 200%. */
export function marginPercent(purchasePrice: number, sellingPrice: number): number | null {
  if (purchasePrice <= 0) return null;
  return Math.round((sellingPrice / purchasePrice - 1) * 100);
}

/** The selling price that gives a margin: 50% on 100 is 150. */
export function sellingFromMargin(purchasePrice: number, margin: number): number {
  return Math.round(purchasePrice * (1 + margin / 100) * 100) / 100;
}

/**
 * Next free code in a category: E019 is followed by E020. `taken` holds codes
 * not saved yet — the other new pieces on the same purchase — so two new
 * chains get C022 and C023, not C022 twice.
 */
export function suggestCode(prefix: string, products: { code: string }[], taken: string[] = []): string {
  let highest = 0;
  let width = 3;
  for (const code of [...products.map((p) => p.code), ...taken]) {
    const match = code.match(/^([A-Z]+)(\d+)$/);
    if (match && match[1] === prefix) {
      highest = Math.max(highest, Number(match[2]));
      width = Math.max(width, match[2].length);
    }
  }
  return `${prefix}${String(highest + 1).padStart(width, "0")}`;
}

export type AvSupplierDTO = { id: number; name: string };

/** The last purchase entered, so the next one starts from the same supplier, date and payment. */
export type AvPurchaseDefaultsDTO = { person: string | null; mode: AvPayMode | null; at: string | null };

export type AvCatalog = {
  categories: AvCategoryDTO[];
  products: AvProductDTO[];
  suppliers: AvSupplierDTO[];
  lastPurchase: AvPurchaseDefaultsDTO;
};

/** A purchase or purchase return as saved, to open it again for editing. */
export type AvPurchaseDTO = {
  id: number;
  kind: "PURCHASE" | "PURCHASE_RETURN";
  at: string;
  person: string | null;
  mode: AvPayMode | null;
  note: string | null;
  /** Paid (purchase) or refunded (return). */
  amount: number;
  /** One line per product, quantity always positive; cost is the price per piece. */
  lines: { productId: number; code: string; label: string; qty: number; cost: number }[];
  expenses: { id: number; label: string; amount: number }[];
};

/** A customer with bills not yet paid. */
export type AvDueDTO = {
  name: string;
  phone: string | null;
  bills: { id: number; billNo: number; soldAt: string; total: number }[];
  total: number;
  /** Days since the oldest unpaid bill. */
  oldestDays: number;
};

/** Everything bought from (and sent back to) one supplier, all time. */
export type AvSupplierSummaryDTO = {
  name: string;
  purchases: number;
  purchaseCount: number;
  returns: number;
  returnCount: number;
  /** Courier and travel saved with their purchases and returns. */
  charges: number;
  /** Purchases + charges − returns: what the supplier has cost in all. */
  net: number;
  piecesIn: number;
  piecesOut: number;
  lastAt: string;
};

export type AvProfitRowDTO = { key: string; label: string; qty: number; revenue: number; cost: number; profit: number };

export type AvSlowItemDTO = {
  id: number;
  code: string;
  label: string;
  stockQty: number;
  valueAtCost: number;
  /** Last sale, or null if never sold. */
  lastSoldAt: string | null;
  /** Days since the last sale, or since it came into stock if never sold. */
  idleDays: number;
};

export type AvReportsDTO = {
  dues: AvDueDTO[];
  duesTotal: number;
  suppliers: AvSupplierSummaryDTO[];
  byCategory: AvProfitRowDTO[];
  /** Best sellers by profit. */
  topProducts: AvProfitRowDTO[];
  /** Bill discounts, taken off the item profit. */
  discounts: number;
  totalProfit: number;
  slow: AvSlowItemDTO[];
  slowDays: number;
};
