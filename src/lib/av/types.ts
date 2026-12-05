/**
 * AV Collections — shapes passed from the server to client components.
 * Decimals arrive as plain numbers (rupees) and dates as ISO strings.
 */

export type AvUnit = "SET" | "POCKET" | "PIECE";
export type AvPayMode = "CASH" | "GPAY" | "OTHER";
export type AvSaleStatus = "PAID" | "PENDING";
export type AvLedgerKind = "SALE" | "PURCHASE" | "OTHER";
export type AvMoveReason = "OPENING" | "PURCHASE" | "SALE" | "ADJUST";

export const AV_UNITS: AvUnit[] = ["SET", "PIECE", "POCKET"];
export const AV_MODES: AvPayMode[] = ["CASH", "GPAY", "OTHER"];

export const UNIT_LABEL: Record<AvUnit, string> = { SET: "Set", POCKET: "Pocket", PIECE: "No" };
export const MODE_LABEL: Record<AvPayMode, string> = { CASH: "Cash", GPAY: "G Pay", OTHER: "Other" };
export const KIND_LABEL: Record<AvLedgerKind, string> = { SALE: "Sales", PURCHASE: "Purchase", OTHER: "Others" };
export const REASON_LABEL: Record<AvMoveReason, string> = {
  OPENING: "Opening stock",
  PURCHASE: "Purchase",
  SALE: "Sale",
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
  /** Stock lines bought with this payment (purchases only). */
  stockLines: number;
  /** Running balance after this line, counting every line before it. */
  balance: number;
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
  monthKey: string;
  /** Money in from sales this month, from the cash book (bills and older sales alike). */
  salesReceived: number;
  billCount: number;
  /** Profit on this month's bills. */
  profit: number;
  cashIn: number;
  gpayIn: number;
  purchasesSent: number;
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
