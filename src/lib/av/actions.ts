"use server";

import { revalidatePath } from "next/cache";

import { isAdminSession } from "../admin";
import { prisma } from "../prisma";
import type { Prisma } from "@/generated/prisma/client";
import { toProductDTO } from "./queries";
import type { AvLedgerKind, AvMoveDTO, AvPayMode, AvProductDTO, AvSaleStatus, AvUnit } from "./types";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

type Tx = Prisma.TransactionClient;

/** Thrown inside a transaction to roll it back with a message for the user. */
class UserError extends Error {}

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function money(value: number): number {
  return Math.round(value * 100) / 100;
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "YYYY-MM" of a moment as read in India. */
function istMonthKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 7);
}

function parseDate(iso: string): Date | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function revalidateAv() {
  revalidatePath("/av", "layout");
}

async function guarded<T>(run: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  if (!(await isAdminSession())) return fail("Admin only.");
  try {
    return await run();
  } catch (error) {
    if (error instanceof UserError) return fail(error.message);
    throw error;
  }
}

/**
 * Takes `qty` out of a product's stock, refusing to go below zero. The
 * check and the decrement are one statement, so two bills saved at once
 * cannot both sell the last piece.
 */
async function takeStock(tx: Tx, productId: number, qty: number) {
  const updated = await tx.avProduct.updateMany({
    where: { id: productId, stockQty: { gte: qty } },
    data: { stockQty: { decrement: qty } },
  });
  if (updated.count === 0) {
    const product = await tx.avProduct.findUnique({ where: { id: productId } });
    if (!product) throw new UserError("A product on this bill no longer exists.");
    throw new UserError(`${product.code}: only ${product.stockQty} in stock.`);
  }
}

// ---------------------------------------------------------------- sales

export type SaleInput = {
  id?: number | null;
  /** UTC ISO datetime. */
  soldAt: string;
  customerName?: string | null;
  customerPhone?: string | null;
  mode: AvPayMode;
  status: AvSaleStatus;
  discount?: number;
  shipping?: number;
  note?: string | null;
  items: { productId: number; qty: number; unitPrice: number }[];
};

/** Puts a bill's pieces back on the shelf and removes its stock moves. */
async function restoreSaleStock(tx: Tx, saleId: number) {
  const items = await tx.avSaleItem.findMany({ where: { saleId } });
  for (const item of items) {
    await tx.avProduct.update({ where: { id: item.productId }, data: { stockQty: { increment: item.qty } } });
  }
  await tx.avStockMove.deleteMany({ where: { saleId } });
  await tx.avSaleItem.deleteMany({ where: { saleId } });
}

/**
 * Creates or rewrites a bill. Stock comes off each product, and a paid bill
 * gets its own Received line in the cash book; a pending one gets none until
 * it is marked paid. Editing a bill first puts its old items back, so the
 * stock check sees exactly what is available to it.
 */
export async function saveSale(input: SaleInput): Promise<ActionResult<{ id: number }>> {
  return guarded(async () => {
    const soldAt = parseDate(input.soldAt);
    if (!soldAt) return fail("Pick a date.");
    const lines = new Map<number, { qty: number; unitPrice: number }>();
    for (const item of input.items) {
      if (!Number.isInteger(item.qty) || item.qty <= 0) return fail("Quantities must be whole numbers.");
      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) return fail("Check the prices.");
      const existing = lines.get(item.productId);
      // The same product picked twice is one line of the combined quantity.
      lines.set(item.productId, {
        qty: (existing?.qty ?? 0) + item.qty,
        unitPrice: money(item.unitPrice),
      });
    }
    if (lines.size === 0) return fail("Add at least one item.");
    const discount = money(Math.max(0, input.discount ?? 0));
    const shipping = money(Math.max(0, input.shipping ?? 0));
    const subtotal = [...lines.values()].reduce((sum, line) => sum + line.qty * line.unitPrice, 0);
    const total = money(subtotal - discount + shipping);
    if (total < 0) return fail("The discount is more than the bill.");

    const id = await prisma.$transaction(async (tx) => {
      let saleId = input.id ?? null;
      const fields = {
        soldAt,
        monthKey: istMonthKey(soldAt),
        customerName: clean(input.customerName),
        customerPhone: clean(input.customerPhone),
        mode: input.mode,
        status: input.status,
        discount,
        shipping,
        total,
        note: clean(input.note),
      };
      let billNo: number;
      if (saleId) {
        const existing = await tx.avSale.findUnique({ where: { id: saleId } });
        if (!existing) throw new UserError("That bill no longer exists.");
        billNo = existing.billNo;
        await restoreSaleStock(tx, saleId);
        await tx.avSale.update({ where: { id: saleId }, data: fields });
      } else {
        const last = await tx.avSale.aggregate({ _max: { billNo: true } });
        billNo = (last._max.billNo ?? 0) + 1;
        saleId = (await tx.avSale.create({ data: { ...fields, billNo } })).id;
      }

      const products = await tx.avProduct.findMany({ where: { id: { in: [...lines.keys()] } } });
      const byId = new Map(products.map((p) => [p.id, p]));
      for (const [productId, line] of lines) {
        const product = byId.get(productId);
        if (!product) throw new UserError("A product on this bill no longer exists.");
        await takeStock(tx, productId, line.qty);
        await tx.avSaleItem.create({
          data: { saleId, productId, qty: line.qty, unitPrice: line.unitPrice, purchasePrice: product.purchasePrice },
        });
        await tx.avStockMove.create({
          data: { productId, qtyChange: -line.qty, reason: "SALE", at: soldAt, saleId, note: `Bill #${billNo}` },
        });
      }

      await syncSaleLedger(tx, saleId, soldAt);
      return saleId;
    });

    revalidateAv();
    return { ok: true, data: { id } };
  });
}

/** Keeps a bill's cash-book line in step: present and matching when paid, absent when pending. */
async function syncSaleLedger(tx: Tx, saleId: number, at: Date) {
  const sale = await tx.avSale.findUniqueOrThrow({ where: { id: saleId } });
  if (sale.status === "PENDING") {
    await tx.avLedgerEntry.deleteMany({ where: { saleId } });
    return;
  }
  const existing = await tx.avLedgerEntry.findUnique({ where: { saleId } });
  const data = {
    kind: "SALE" as const,
    person: sale.customerName ?? "Unknown",
    mode: sale.mode,
    received: sale.total,
    sent: 0,
    note: `Bill #${sale.billNo}`,
  };
  if (existing) {
    await tx.avLedgerEntry.update({ where: { id: existing.id }, data });
  } else {
    await tx.avLedgerEntry.create({ data: { ...data, at, monthKey: istMonthKey(at), saleId } });
  }
}

export async function deleteSale(id: number): Promise<ActionResult> {
  return guarded(async () => {
    await prisma.$transaction(async (tx) => {
      await restoreSaleStock(tx, id);
      await tx.avSale.delete({ where: { id } });
    });
    revalidateAv();
    return { ok: true };
  });
}

/** A pending bill is paid: its money enters the cash book today, by the mode it came in. */
export async function markSalePaid(id: number, mode: AvPayMode): Promise<ActionResult> {
  return guarded(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.avSale.update({ where: { id }, data: { status: "PAID", mode } });
      await syncSaleLedger(tx, id, new Date());
    });
    revalidateAv();
    return { ok: true };
  });
}

// ---------------------------------------------------------------- products

export type ProductInput = {
  id?: number | null;
  code: string;
  categoryId: number;
  description?: string | null;
  unit: AvUnit;
  purchasePrice: number;
  sellingPrice: number;
  source?: string | null;
  /** New products only — how many are on hand to start with. */
  openingQty?: number;
};

export async function saveProduct(input: ProductInput): Promise<ActionResult<{ product: AvProductDTO }>> {
  return guarded(async () => {
    const code = input.code.trim().toUpperCase();
    if (!code) return fail("Give it a code, e.g. E020.");
    if (!(input.purchasePrice >= 0) || !(input.sellingPrice >= 0)) return fail("Check the prices.");
    const clash = await prisma.avProduct.findUnique({ where: { code } });
    if (clash && clash.id !== input.id) return fail(`${code} is already used.`);
    const fields = {
      code,
      categoryId: input.categoryId,
      description: clean(input.description),
      unit: input.unit,
      purchasePrice: money(input.purchasePrice),
      sellingPrice: money(input.sellingPrice),
      source: clean(input.source),
    };
    let row;
    if (input.id) {
      row = await prisma.avProduct.update({ where: { id: input.id }, data: fields, include: { category: true } });
    } else {
      const qty = Math.max(0, Math.floor(input.openingQty ?? 0));
      row = await prisma.avProduct.create({
        data: {
          ...fields,
          stockQty: qty,
          moves: qty > 0 ? { create: { qtyChange: qty, reason: "OPENING" } } : undefined,
        },
        include: { category: true },
      });
    }
    revalidateAv();
    return { ok: true, data: { product: toProductDTO(row) } };
  });
}

/** Deletes a product that has never been sold; one on an old bill is hidden instead, so the bill still reads. */
export async function deleteProduct(id: number): Promise<ActionResult<{ hidden: boolean }>> {
  return guarded(async () => {
    const sold = await prisma.avSaleItem.count({ where: { productId: id } });
    if (sold > 0) {
      await prisma.avProduct.update({ where: { id }, data: { isActive: false } });
    } else {
      await prisma.avProduct.delete({ where: { id } });
    }
    revalidateAv();
    return { ok: true, data: { hidden: sold > 0 } };
  });
}

export async function restoreProduct(id: number): Promise<ActionResult> {
  return guarded(async () => {
    await prisma.avProduct.update({ where: { id }, data: { isActive: true } });
    revalidateAv();
    return { ok: true };
  });
}

/** Sets a product's stock to what was actually counted, recording the difference. */
export async function adjustStock(productId: number, countedQty: number, note?: string | null): Promise<ActionResult> {
  return guarded(async () => {
    if (!Number.isInteger(countedQty) || countedQty < 0) return fail("Stock must be a whole number, 0 or more.");
    await prisma.$transaction(async (tx) => {
      const product = await tx.avProduct.findUnique({ where: { id: productId } });
      if (!product) throw new UserError("That product no longer exists.");
      const change = countedQty - product.stockQty;
      if (change === 0) return;
      await tx.avProduct.update({ where: { id: productId }, data: { stockQty: countedQty } });
      await tx.avStockMove.create({
        data: { productId, qtyChange: change, reason: "ADJUST", note: clean(note) },
      });
    });
    revalidateAv();
    return { ok: true };
  });
}

export async function getProductMoves(productId: number): Promise<ActionResult<{ moves: AvMoveDTO[] }>> {
  return guarded(async () => {
    const rows = await prisma.avStockMove.findMany({
      where: { productId },
      include: { sale: { select: { billNo: true } } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: 100,
    });
    return {
      ok: true,
      data: {
        moves: rows.map((row) => ({
          id: row.id,
          at: row.at.toISOString(),
          qtyChange: row.qtyChange,
          reason: row.reason,
          note: row.note,
          billNo: row.sale?.billNo ?? null,
          saleId: row.saleId,
        })),
      },
    };
  });
}

export async function addCategory(name: string, codePrefix: string): Promise<ActionResult<{ id: number }>> {
  return guarded(async () => {
    const trimmed = name.trim();
    const prefix = codePrefix.trim().toUpperCase().replace(/[^A-Z]/g, "");
    if (!trimmed) return fail("Give the category a name.");
    if (!prefix) return fail("Give it code letters, e.g. NK for necklaces.");
    if (await prisma.avCategory.findUnique({ where: { name: trimmed } })) return fail(`${trimmed} already exists.`);
    const last = await prisma.avCategory.aggregate({ _max: { sortOrder: true } });
    const row = await prisma.avCategory.create({
      data: { name: trimmed, codePrefix: prefix, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
    revalidateAv();
    return { ok: true, data: { id: row.id } };
  });
}

export async function addSupplier(name: string): Promise<ActionResult<{ id: number; name: string }>> {
  return guarded(async () => {
    const trimmed = name.trim();
    if (!trimmed) return fail("Give the supplier a name.");
    if (await prisma.avSupplier.findUnique({ where: { name: trimmed } })) return fail(`${trimmed} already exists.`);
    const row = await prisma.avSupplier.create({ data: { name: trimmed } });
    revalidateAv();
    return { ok: true, data: { id: row.id, name: row.name } };
  });
}

// ---------------------------------------------------------------- cash book

export type PurchaseInput = {
  at: string;
  person?: string | null;
  mode?: AvPayMode | null;
  /** What was paid. Defaults to the lines' quantity times their cost. */
  amount?: number | null;
  note?: string | null;
  /** Stock bought with this payment; may be empty for a payment alone. */
  lines: { productId: number; qty: number; purchasePrice?: number | null }[];
  /** New pieces bought with this payment: each becomes a product with its own code. */
  newItems?: {
    categoryId: number;
    code: string;
    description?: string | null;
    qty: number;
    purchasePrice: number;
    sellingPrice: number;
    /** How it is counted and sold: No (piece), Set or Pocket. Defaults to piece. */
    unit?: AvUnit;
  }[];
  /** Courier, travel and the like: each is written to the cash book as its own "Others" line. */
  expenses?: { label: string; amount: number }[];
};

/** A purchase: money out in the cash book, and the pieces it bought into stock. */
export async function savePurchase(input: PurchaseInput): Promise<ActionResult> {
  return guarded(async () => {
    const at = parseDate(input.at);
    if (!at) return fail("Pick a date.");
    for (const line of input.lines) {
      if (!Number.isInteger(line.qty) || line.qty <= 0) return fail("Quantities must be whole numbers.");
    }
    const newItems = (input.newItems ?? []).map((item) => ({ ...item, code: item.code.trim().toUpperCase() }));
    const seen = new Set<string>();
    for (const item of newItems) {
      if (!item.code) return fail("Give every new item a code, e.g. C022.");
      if (seen.has(item.code)) return fail(`${item.code} is on this purchase twice.`);
      seen.add(item.code);
      if (!Number.isInteger(item.qty) || item.qty <= 0) return fail("Quantities must be whole numbers.");
      if (!(item.purchasePrice >= 0) || !(item.sellingPrice >= 0)) return fail(`${item.code}: check the prices.`);
    }
    const expenses = (input.expenses ?? []).map((e) => ({ label: clean(e.label) ?? "Expense", amount: money(e.amount) }));
    for (const expense of expenses) {
      if (!(expense.amount > 0)) return fail(`${expense.label}: enter the amount.`);
    }
    const hasStock = newItems.length > 0 || input.lines.length > 0;
    if (!hasStock && expenses.length === 0) return fail("Add an item or an expense.");
    const person = clean(input.person);
    const mode = input.mode ?? null;
    const monthKey = istMonthKey(at);
    await prisma.$transaction(async (tx) => {
      let worked = 0;
      for (const item of newItems) {
        const clash = await tx.avProduct.findUnique({ where: { code: item.code } });
        if (clash) throw new UserError(`${item.code} is already used.`);
        const category = await tx.avCategory.findUnique({ where: { id: item.categoryId } });
        if (!category) throw new UserError(`${item.code}: pick a category.`);
        worked += item.purchasePrice * item.qty;
      }
      for (const line of input.lines) {
        const product = await tx.avProduct.findUnique({ where: { id: line.productId } });
        if (!product) throw new UserError("A product on this purchase no longer exists.");
        const cost = line.purchasePrice ?? Number(product.purchasePrice);
        worked += cost * line.qty;
      }
      // A name typed on a purchase always lands in the "Bought from" list.
      if (person) await tx.avSupplier.upsert({ where: { name: person }, update: {}, create: { name: person } });
      if (hasStock) {
        const amount = money(input.amount ?? worked);
        if (!(amount > 0)) throw new UserError("Enter the purchase price.");
        const entry = await tx.avLedgerEntry.create({
          data: { at, monthKey, kind: "PURCHASE", person, mode, received: 0, sent: amount, note: clean(input.note) },
        });
        for (const line of input.lines) {
          await tx.avProduct.update({
            where: { id: line.productId },
            data: {
              stockQty: { increment: line.qty },
              ...(line.purchasePrice != null && line.purchasePrice >= 0 ? { purchasePrice: money(line.purchasePrice) } : {}),
            },
          });
          await tx.avStockMove.create({
            data: { productId: line.productId, qtyChange: line.qty, reason: "PURCHASE", at, ledgerEntryId: entry.id },
          });
        }
        for (const item of newItems) {
          await tx.avProduct.create({
            data: {
              code: item.code,
              categoryId: item.categoryId,
              description: clean(item.description),
              purchasePrice: money(item.purchasePrice),
              sellingPrice: money(item.sellingPrice),
              unit: item.unit ?? "PIECE",
              source: person,
              stockQty: item.qty,
              moves: { create: { qtyChange: item.qty, reason: "PURCHASE", at, ledgerEntryId: entry.id } },
            },
          });
        }
      }
      for (const expense of expenses) {
        await tx.avLedgerEntry.create({
          data: { at, monthKey, kind: "OTHER", person, mode, received: 0, sent: expense.amount, note: expense.label },
        });
      }
    });
    revalidateAv();
    return { ok: true };
  });
}

export type LedgerInput = {
  id?: number | null;
  at: string;
  kind: AvLedgerKind;
  person?: string | null;
  mode?: AvPayMode | null;
  received?: number;
  sent?: number;
  note?: string | null;
};

/** A plain cash-book line — a sale without a bill, a payment, a plastic box. */
export async function saveLedgerEntry(input: LedgerInput): Promise<ActionResult> {
  return guarded(async () => {
    const at = parseDate(input.at);
    if (!at) return fail("Pick a date.");
    const received = money(Math.max(0, input.received ?? 0));
    const sent = money(Math.max(0, input.sent ?? 0));
    if (received === 0 && sent === 0) return fail("Enter an amount received or sent.");
    const data = {
      at,
      monthKey: istMonthKey(at),
      kind: input.kind,
      person: clean(input.person),
      mode: input.mode ?? null,
      received,
      sent,
      note: clean(input.note),
    };
    if (input.id) {
      const existing = await prisma.avLedgerEntry.findUnique({ where: { id: input.id } });
      if (!existing) return fail("That line no longer exists.");
      if (existing.saleId) return fail("This line belongs to a bill — edit the bill instead.");
      await prisma.avLedgerEntry.update({ where: { id: input.id }, data });
    } else {
      await prisma.avLedgerEntry.create({ data });
    }
    revalidateAv();
    return { ok: true };
  });
}

/** Removes a cash-book line; a purchase's stock goes back out with it. */
export async function deleteLedgerEntry(id: number): Promise<ActionResult> {
  return guarded(async () => {
    await prisma.$transaction(async (tx) => {
      const entry = await tx.avLedgerEntry.findUnique({ where: { id }, include: { moves: true } });
      if (!entry) return;
      if (entry.saleId) throw new UserError("This line belongs to a bill — delete the bill instead.");
      for (const move of entry.moves) {
        if (move.qtyChange > 0) await takeStock(tx, move.productId, move.qtyChange);
      }
      await tx.avStockMove.deleteMany({ where: { ledgerEntryId: id } });
      await tx.avLedgerEntry.delete({ where: { id } });
    });
    revalidateAv();
    return { ok: true };
  });
}
