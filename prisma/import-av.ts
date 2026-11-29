/**
 * Imports AV Collections data from prisma/data/av-collections.json, which was
 * extracted from "AV_Collections_Sales.xlsx":
 *
 *   Stock Report -> AvCategory + AvProduct (Purchase Qty becomes the opening
 *                   stock; formulas like =32/6 are already evaluated)
 *   Statement    -> AvLedgerEntry (the cash book; the "Puchase" typo is read
 *                   as Purchase, and the remark column becomes the note)
 *
 * Usage: npm run db:import-av
 *        npx tsx prisma/import-av.ts --if-empty   (only into an empty module; run on every boot)
 *
 * Safe to re-run. A product already in the app keeps its stock (it has had
 * sales since) and only has its prices and description refreshed. Statement
 * lines are matched on date, kind, person and amounts, so re-running adds
 * only lines that are not there yet. Historical sales in the Statement carry
 * no item detail, so they are cash-book lines only — they do not touch stock.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { AvLedgerKind, AvPayMode, AvUnit } from "../src/generated/prisma/enums.js";
import { createScriptClient } from "./master-import.js";

export type AvData = {
  categories: { name: string; codePrefix: string }[];
  products: {
    code: string;
    category: string;
    qty: number;
    unit: AvUnit;
    purchasePrice: number;
    sellingPrice: number;
    source: string | null;
    description: string | null;
  }[];
  ledger: {
    date: string;
    kind: AvLedgerKind;
    person: string | null;
    mode: AvPayMode | null;
    received: number;
    sent: number;
    note: string | null;
  }[];
};

/** A date-only row is pinned to noon in India, so it never slips a day in either timezone. */
function noonIst(date: string): Date {
  return new Date(`${date}T12:00:00+05:30`);
}

export async function importAvCollections(prisma: PrismaClient, data: AvData) {
  let sortOrder = 0;
  const categoryIds = new Map<string, number>();
  for (const category of data.categories) {
    const row = await prisma.avCategory.upsert({
      where: { name: category.name },
      update: { codePrefix: category.codePrefix },
      create: { name: category.name, codePrefix: category.codePrefix, sortOrder: sortOrder++ },
    });
    categoryIds.set(category.name, row.id);
  }

  let createdProducts = 0;
  for (const product of data.products) {
    const categoryId = categoryIds.get(product.category);
    if (!categoryId) throw new Error(`Unknown category ${product.category} for ${product.code}`);
    const fields = {
      categoryId,
      unit: product.unit,
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      source: product.source,
      description: product.description,
    };
    const existing = await prisma.avProduct.findUnique({ where: { code: product.code } });
    if (existing) {
      await prisma.avProduct.update({ where: { id: existing.id }, data: fields });
      continue;
    }
    await prisma.avProduct.create({
      data: {
        ...fields,
        code: product.code,
        stockQty: product.qty,
        moves: { create: { qtyChange: product.qty, reason: "OPENING", note: "Imported from Stock Report" } },
      },
    });
    createdProducts++;
  }

  // Two identical lines on one day are real (two ₹80 G Pay sales), so lines
  // are counted per key rather than de-duplicated.
  const keyOf = (at: Date, kind: string, person: string | null, received: number, sent: number) =>
    `${at.toISOString()}|${kind}|${person ?? ""}|${received.toFixed(2)}|${sent.toFixed(2)}`;
  const existingCounts = new Map<string, number>();
  for (const row of await prisma.avLedgerEntry.findMany({ where: { saleId: null } })) {
    const key = keyOf(row.at, row.kind, row.person, Number(row.received), Number(row.sent));
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }
  let createdLines = 0;
  for (const line of data.ledger) {
    const at = noonIst(line.date);
    const key = keyOf(at, line.kind, line.person, line.received, line.sent);
    const seen = existingCounts.get(key) ?? 0;
    if (seen > 0) {
      existingCounts.set(key, seen - 1);
      continue;
    }
    await prisma.avLedgerEntry.create({
      data: {
        at,
        monthKey: line.date.slice(0, 7),
        kind: line.kind,
        person: line.person,
        mode: line.mode,
        received: line.received,
        sent: line.sent,
        note: line.note,
      },
    });
    createdLines++;
  }

  return { categories: data.categories.length, createdProducts, createdLines };
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const data = JSON.parse(await readFile(join(here, "data", "av-collections.json"), "utf8")) as AvData;
  const prisma = createScriptClient();
  try {
    // --if-empty: the boot-time form (docker-entrypoint.sh). Loads the
    // spreadsheet only into a module that has never held any data, so it runs
    // once on the first deploy and never again — later deletions stay deleted.
    if (process.argv.includes("--if-empty")) {
      const [products, lines] = await Promise.all([prisma.avProduct.count(), prisma.avLedgerEntry.count()]);
      if (products > 0 || lines > 0) {
        console.log("AV Collections: data already present, import skipped.");
        return;
      }
    }
    const result = await importAvCollections(prisma, data);
    console.log(
      `AV Collections: ${result.categories} categories, ${result.createdProducts} new products, ${result.createdLines} new statement lines.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
