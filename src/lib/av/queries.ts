import "server-only";

import { prisma } from "../prisma";
import { monthKeyOf, shiftMonthKey } from "../dates";
import type { Prisma } from "@/generated/prisma/client";
import {
  avProductLabel,
  LOW_STOCK_AT,
  type AvCategoryDTO,
  type AvDashboardDTO,
  type AvLedgerRowDTO,
  type AvProductDTO,
  type AvPurchaseDTO,
  type AvCatalog,
  type AvSaleDTO,
  type AvStatementDTO,
  type AvStatementMonthDTO,
  type AvStatementSummaryDTO,
} from "./types";

const money = (value: Prisma.Decimal | number) => Math.round(Number(value) * 100) / 100;

const productInclude = { category: true } as const;
type ProductRow = Prisma.AvProductGetPayload<{ include: typeof productInclude }>;

export function toProductDTO(row: ProductRow): AvProductDTO {
  return {
    id: row.id,
    code: row.code,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    description: row.description,
    unit: row.unit,
    purchasePrice: money(row.purchasePrice),
    sellingPrice: money(row.sellingPrice),
    stockQty: row.stockQty,
    source: row.source,
    isActive: row.isActive,
  };
}

export const saleInclude = { items: { include: { product: { include: productInclude } }, orderBy: { id: "asc" } } } as const;
type SaleRow = Prisma.AvSaleGetPayload<{ include: typeof saleInclude }>;

export function toSaleDTO(row: SaleRow): AvSaleDTO {
  const items = row.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    code: item.product.code,
    categoryName: item.product.category.name,
    description: item.product.description,
    unit: item.product.unit,
    qty: item.qty,
    unitPrice: money(item.unitPrice),
    purchasePrice: money(item.purchasePrice),
    amount: money(Number(item.unitPrice) * item.qty),
  }));
  const subtotal = money(items.reduce((sum, item) => sum + item.amount, 0));
  const cost = items.reduce((sum, item) => sum + item.purchasePrice * item.qty, 0);
  return {
    id: row.id,
    billNo: row.billNo,
    soldAt: row.soldAt.toISOString(),
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    mode: row.mode,
    status: row.status,
    discount: money(row.discount),
    shipping: money(row.shipping),
    subtotal,
    total: money(row.total),
    profit: money(subtotal - cost - Number(row.discount)),
    note: row.note,
    items,
  };
}

const PRODUCT_ORDER = [{ category: { sortOrder: "asc" } }, { code: "asc" }] satisfies Prisma.AvProductOrderByWithRelationInput[];

export async function getAvCatalog(): Promise<AvCatalog> {
  const [categories, products, suppliers, last] = await Promise.all([
    prisma.avCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.avProduct.findMany({ include: productInclude, orderBy: PRODUCT_ORDER }),
    prisma.avSupplier.findMany({ orderBy: { name: "asc" } }),
    prisma.avLedgerEntry.findFirst({
      where: { kind: "PURCHASE" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { person: true, mode: true, at: true },
    }),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.id, name: c.name, codePrefix: c.codePrefix })),
    products: products.map(toProductDTO),
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name })),
    lastPurchase: { person: last?.person ?? null, mode: last?.mode ?? null, at: last?.at.toISOString() ?? null },
  };
}

export async function getAvSales(monthKey: string): Promise<AvSaleDTO[]> {
  const rows = await prisma.avSale.findMany({
    where: { monthKey },
    include: saleInclude,
    orderBy: [{ soldAt: "desc" }, { billNo: "desc" }],
  });
  return rows.map(toSaleDTO);
}

export async function getAvSale(id: number): Promise<AvSaleDTO | null> {
  const row = await prisma.avSale.findUnique({ where: { id }, include: saleInclude });
  return row ? toSaleDTO(row) : null;
}

/** Cash-book balance from every line before `before` (or all lines). */
async function balanceBefore(before?: Date): Promise<number> {
  const sum = await prisma.avLedgerEntry.aggregate({
    where: before ? { at: { lt: before } } : undefined,
    _sum: { received: true, sent: true },
  });
  return money(Number(sum._sum.received ?? 0) - Number(sum._sum.sent ?? 0));
}

/** First instant of a "YYYY-MM" month in India (stored dates are UTC). */
function monthStartIst(monthKey: string): Date {
  return new Date(`${monthKey}-01T00:00:00+05:30`);
}

export async function getAvStatement(monthKey: string): Promise<AvStatementDTO> {
  const start = monthStartIst(monthKey);
  const end = monthStartIst(shiftMonthKey(monthKey, 1));
  const [opening, rows] = await Promise.all([
    balanceBefore(start),
    prisma.avLedgerEntry.findMany({
      where: { at: { gte: start, lt: end } },
      include: { sale: { select: { billNo: true } }, _count: { select: { moves: true, extras: true } } },
      orderBy: [{ at: "asc" }, { id: "asc" }],
    }),
  ]);
  let balance = opening;
  let totalReceived = 0;
  let totalSent = 0;
  const out: AvLedgerRowDTO[] = rows.map((row) => {
    const received = money(row.received);
    const sent = money(row.sent);
    totalReceived += received;
    totalSent += sent;
    balance = money(balance + received - sent);
    return {
      id: row.id,
      at: row.at.toISOString(),
      kind: row.kind,
      person: row.person,
      mode: row.mode,
      received,
      sent,
      note: row.note,
      saleId: row.saleId,
      billNo: row.sale?.billNo ?? null,
      stockLines: row._count.moves,
      extraLines: row._count.extras,
      parentId: row.parentId,
      balance,
    };
  });
  return {
    monthKey,
    opening,
    rows: out,
    totalReceived: money(totalReceived),
    totalSent: money(totalSent),
    closing: balance,
  };
}

/** Figures for one month, or for all time when `monthKey` is null. */
export async function getAvDashboard(monthKey: string | null = monthKeyOf()): Promise<AvDashboardDTO> {
  const ledgerWhere: Prisma.AvLedgerEntryWhereInput = monthKey
    ? { at: { gte: monthStartIst(monthKey), lt: monthStartIst(shiftMonthKey(monthKey, 1)) } }
    : {};
  const [ledger, sales, pending, products, balance] = await Promise.all([
    prisma.avLedgerEntry.findMany({ where: ledgerWhere }),
    prisma.avSale.findMany({
      where: monthKey ? { monthKey } : {},
      include: saleInclude,
      orderBy: [{ soldAt: "desc" }, { billNo: "desc" }],
    }),
    prisma.avSale.aggregate({ where: { status: "PENDING" }, _sum: { total: true }, _count: true }),
    prisma.avProduct.findMany({ where: { isActive: true }, include: productInclude, orderBy: PRODUCT_ORDER }),
    balanceBefore(),
  ]);

  let salesReceived = 0;
  let cashIn = 0;
  let gpayIn = 0;
  let purchasesSent = 0;
  let returnsReceived = 0;
  for (const line of ledger) {
    const received = Number(line.received);
    if (line.kind === "SALE") {
      salesReceived += received;
      if (line.mode === "CASH") cashIn += received;
      if (line.mode === "GPAY") gpayIn += received;
    }
    if (line.kind === "PURCHASE") purchasesSent += Number(line.sent) - received;
    if (line.kind === "PURCHASE_RETURN") returnsReceived += received - Number(line.sent);
  }
  const saleDtos = sales.map(toSaleDTO);
  const productDtos = products.map(toProductDTO);

  return {
    monthKey,
    salesReceived: money(salesReceived),
    billCount: saleDtos.length,
    profit: money(saleDtos.reduce((sum, sale) => sum + sale.profit, 0)),
    cashIn: money(cashIn),
    gpayIn: money(gpayIn),
    purchasesSent: money(purchasesSent - returnsReceived),
    returnsReceived: money(returnsReceived),
    pendingTotal: money(Number(pending._sum.total ?? 0)),
    pendingCount: pending._count,
    balance,
    stockPieces: productDtos.reduce((sum, p) => sum + p.stockQty, 0),
    stockCost: money(productDtos.reduce((sum, p) => sum + p.stockQty * p.purchasePrice, 0)),
    stockRetail: money(productDtos.reduce((sum, p) => sum + p.stockQty * p.sellingPrice, 0)),
    lowStock: productDtos.filter((p) => p.stockQty <= LOW_STOCK_AT),
    recentSales: saleDtos.slice(0, 5),
  };
}

/** Every bill not yet paid, oldest first, whatever its month. */
export async function getAvPendingSales(): Promise<AvSaleDTO[]> {
  const rows = await prisma.avSale.findMany({ where: { status: "PENDING" }, include: saleInclude, orderBy: { soldAt: "asc" } });
  return rows.map(toSaleDTO);
}

/**
 * The cash book month by month from its first line, each month's opening
 * being the closing of the one before, with all-time totals.
 */
export async function getAvStatementSummary(): Promise<AvStatementSummaryDTO> {
  const groups = await prisma.avLedgerEntry.groupBy({
    by: ["monthKey"],
    _sum: { received: true, sent: true },
    _count: true,
    orderBy: { monthKey: "asc" },
  });
  let balance = 0;
  let totalReceived = 0;
  let totalSent = 0;
  const months: AvStatementMonthDTO[] = groups.map((group) => {
    const received = money(group._sum.received ?? 0);
    const sent = money(group._sum.sent ?? 0);
    const opening = balance;
    balance = money(balance + received - sent);
    totalReceived += received;
    totalSent += sent;
    return { monthKey: group.monthKey, opening, received, sent, closing: balance, lines: group._count };
  });
  return { months, opening: 0, totalReceived: money(totalReceived), totalSent: money(totalSent), closing: balance };
}

/** A saved purchase or purchase return, to open it again in the purchase form. */
export async function getAvPurchase(id: number): Promise<AvPurchaseDTO | null> {
  const row = await prisma.avLedgerEntry.findUnique({
    where: { id },
    include: {
      moves: { include: { product: { include: productInclude } }, orderBy: { id: "asc" } },
      extras: { orderBy: { id: "asc" } },
    },
  });
  if (!row || (row.kind !== "PURCHASE" && row.kind !== "PURCHASE_RETURN") || row.saleId) return null;
  const byProduct = new Map<number, AvPurchaseDTO["lines"][number]>();
  for (const move of row.moves) {
    const line = byProduct.get(move.productId) ?? {
      productId: move.productId,
      code: move.product.code,
      label: avProductLabel(toProductDTO(move.product)),
      qty: 0,
      cost: money(move.unitCost ?? move.product.purchasePrice),
    };
    line.qty += Math.abs(move.qtyChange);
    byProduct.set(move.productId, line);
  }
  return {
    id: row.id,
    kind: row.kind,
    at: row.at.toISOString(),
    person: row.person,
    mode: row.mode,
    note: row.note,
    amount: money(row.kind === "PURCHASE" ? row.sent : row.received),
    lines: [...byProduct.values()],
    expenses: row.extras.map((extra) => ({ id: extra.id, label: extra.note ?? "Expense", amount: money(extra.sent) })),
  };
}
