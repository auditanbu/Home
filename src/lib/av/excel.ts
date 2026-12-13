import "server-only";

import ExcelJS from "exceljs";

import { prisma } from "../prisma";
import { monthKeyToLabel } from "../dates";
import { getAvReports, getAvStatementSummary, saleInclude, toProductDTO, toSaleDTO } from "./queries";
import { avProductLabel, KIND_LABEL, marginPercent, MODE_LABEL, UNIT_LABEL } from "./types";

const INR_FORMAT = '"₹"#,##0.##;[Red]-"₹"#,##0.##';
const DATE_FORMAT = "dd-mmm-yyyy";
const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C1C1E" } };
const TOTAL_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F2F7" } };
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The India calendar day of a moment, as a timezone-free Excel date. */
function excelDay(date: Date): Date {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

type Column = { header: string; key: string; width: number; money?: boolean; date?: boolean };

/** A sheet with a dark header row, frozen under it, money and date columns formatted. */
function addSheet(book: ExcelJS.Workbook, name: string, columns: Column[], rows: Record<string, unknown>[], total?: Record<string, unknown>) {
  const sheet = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = HEADER_FILL;
  });
  for (const row of rows) sheet.addRow(row);
  if (total) {
    const row = sheet.addRow(total);
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { bold: true };
      cell.fill = TOTAL_FILL;
    });
  }
  columns.forEach((c, index) => {
    const column = sheet.getColumn(index + 1);
    if (c.money) column.numFmt = INR_FORMAT;
    if (c.date) column.numFmt = DATE_FORMAT;
  });
  if (rows.length > 0) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return sheet;
}

const sum = (rows: Record<string, unknown>[], key: string) =>
  Math.round(rows.reduce((total, row) => total + (Number(row[key]) || 0), 0) * 100) / 100;

/** Everything in AV Collections as one workbook. */
export async function buildAvWorkbook(): Promise<ExcelJS.Workbook> {
  const [ledger, summary, products, sales, reports] = await Promise.all([
    prisma.avLedgerEntry.findMany({ include: { sale: { select: { billNo: true } } }, orderBy: [{ at: "asc" }, { id: "asc" }] }),
    getAvStatementSummary(),
    prisma.avProduct.findMany({ include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { code: "asc" }] }),
    prisma.avSale.findMany({ include: saleInclude, orderBy: [{ soldAt: "asc" }, { billNo: "asc" }] }),
    getAvReports(),
  ]);

  const book = new ExcelJS.Workbook();
  book.creator = "AV Collections";
  book.created = new Date();

  // Statement: every line with its running balance.
  let balance = 0;
  const statementRows = ledger.map((line) => {
    const received = Number(line.received);
    const sent = Number(line.sent);
    balance = Math.round((balance + received - sent) * 100) / 100;
    return {
      date: excelDay(line.at),
      kind: KIND_LABEL[line.kind],
      person: line.person ?? "",
      mode: line.mode ? MODE_LABEL[line.mode] : "",
      received: received || null,
      sent: sent || null,
      balance,
      note: line.sale ? `Bill #${line.sale.billNo}` : (line.note ?? ""),
    };
  });
  addSheet(
    book,
    "Statement",
    [
      { header: "Date", key: "date", width: 13, date: true },
      { header: "Particulars", key: "kind", width: 16 },
      { header: "Person", key: "person", width: 24 },
      { header: "Mode", key: "mode", width: 9 },
      { header: "Received", key: "received", width: 12, money: true },
      { header: "Sent", key: "sent", width: 12, money: true },
      { header: "Balance", key: "balance", width: 13, money: true },
      { header: "Note", key: "note", width: 30 },
    ],
    statementRows,
    { kind: "Total", received: sum(statementRows, "received"), sent: sum(statementRows, "sent"), balance },
  );

  addSheet(
    book,
    "Month summary",
    [
      { header: "Month", key: "month", width: 12 },
      { header: "Opening", key: "opening", width: 13, money: true },
      { header: "Received", key: "received", width: 13, money: true },
      { header: "Sent", key: "sent", width: 13, money: true },
      { header: "Closing", key: "closing", width: 13, money: true },
      { header: "Lines", key: "lines", width: 8 },
    ],
    summary.months.map((m) => ({ ...m, month: monthKeyToLabel(m.monthKey) })),
    { month: "Total", opening: summary.opening, received: summary.totalReceived, sent: summary.totalSent, closing: summary.closing },
  );

  const stockRows = products.map((row) => {
    const p = toProductDTO(row);
    return {
      code: p.code,
      type: p.categoryName,
      description: p.description ?? "",
      unit: UNIT_LABEL[p.unit],
      purchase: p.purchasePrice,
      selling: p.sellingPrice,
      margin: marginPercent(p.purchasePrice, p.sellingPrice),
      qty: p.stockQty,
      cost: Math.round(p.stockQty * p.purchasePrice * 100) / 100,
      retail: Math.round(p.stockQty * p.sellingPrice * 100) / 100,
      source: p.source ?? "",
      status: p.isActive ? "" : "Hidden",
    };
  });
  addSheet(
    book,
    "Stock",
    [
      { header: "Code", key: "code", width: 9 },
      { header: "Type", key: "type", width: 13 },
      { header: "Description", key: "description", width: 26 },
      { header: "Sold as", key: "unit", width: 9 },
      { header: "Purchase", key: "purchase", width: 11, money: true },
      { header: "Selling", key: "selling", width: 11, money: true },
      { header: "Margin %", key: "margin", width: 10 },
      { header: "In stock", key: "qty", width: 9 },
      { header: "Value at cost", key: "cost", width: 14, money: true },
      { header: "Value at selling", key: "retail", width: 15, money: true },
      { header: "Bought from", key: "source", width: 14 },
      { header: "Status", key: "status", width: 9 },
    ],
    stockRows,
    { code: "Total", qty: sum(stockRows, "qty"), cost: sum(stockRows, "cost"), retail: sum(stockRows, "retail") },
  );

  const bills = sales.map(toSaleDTO);
  const billRows = bills.map((b) => ({
    billNo: b.billNo,
    date: excelDay(new Date(b.soldAt)),
    customer: b.customerName ?? "Walk-in",
    phone: b.customerPhone ?? "",
    mode: MODE_LABEL[b.mode],
    status: b.status === "PAID" ? "Paid" : "Pending",
    pieces: b.items.reduce((n, i) => n + i.qty, 0),
    subtotal: b.subtotal,
    discount: b.discount || null,
    shipping: b.shipping || null,
    total: b.total,
    profit: b.profit,
  }));
  addSheet(
    book,
    "Bills",
    [
      { header: "Bill no", key: "billNo", width: 8 },
      { header: "Date", key: "date", width: 13, date: true },
      { header: "Customer", key: "customer", width: 22 },
      { header: "Phone", key: "phone", width: 13 },
      { header: "Mode", key: "mode", width: 8 },
      { header: "Status", key: "status", width: 9 },
      { header: "Pieces", key: "pieces", width: 8 },
      { header: "Subtotal", key: "subtotal", width: 11, money: true },
      { header: "Discount", key: "discount", width: 10, money: true },
      { header: "Shipping", key: "shipping", width: 10, money: true },
      { header: "Total", key: "total", width: 11, money: true },
      { header: "Profit", key: "profit", width: 11, money: true },
    ],
    billRows,
    {
      customer: "Total",
      pieces: sum(billRows, "pieces"),
      subtotal: sum(billRows, "subtotal"),
      discount: sum(billRows, "discount"),
      shipping: sum(billRows, "shipping"),
      total: sum(billRows, "total"),
      profit: sum(billRows, "profit"),
    },
  );

  const itemRows = bills.flatMap((b) =>
    b.items.map((i) => ({
      billNo: b.billNo,
      date: excelDay(new Date(b.soldAt)),
      customer: b.customerName ?? "Walk-in",
      code: i.code,
      item: avProductLabel(i),
      qty: i.qty,
      price: i.unitPrice,
      amount: i.amount,
      cost: Math.round(i.purchasePrice * i.qty * 100) / 100,
      profit: Math.round((i.amount - i.purchasePrice * i.qty) * 100) / 100,
    })),
  );
  addSheet(
    book,
    "Bill items",
    [
      { header: "Bill no", key: "billNo", width: 8 },
      { header: "Date", key: "date", width: 13, date: true },
      { header: "Customer", key: "customer", width: 22 },
      { header: "Code", key: "code", width: 8 },
      { header: "Item", key: "item", width: 28 },
      { header: "Qty", key: "qty", width: 6 },
      { header: "Price", key: "price", width: 10, money: true },
      { header: "Amount", key: "amount", width: 11, money: true },
      { header: "Cost", key: "cost", width: 11, money: true },
      { header: "Profit", key: "profit", width: 11, money: true },
    ],
    itemRows,
    { customer: "Total", qty: sum(itemRows, "qty"), amount: sum(itemRows, "amount"), cost: sum(itemRows, "cost"), profit: sum(itemRows, "profit") },
  );

  const dueRows = reports.dues.map((d) => ({
    customer: d.name,
    phone: d.phone ?? "",
    bills: d.bills.map((b) => `#${b.billNo}`).join(", "),
    oldest: d.oldestDays,
    total: d.total,
  }));
  addSheet(
    book,
    "Customer dues",
    [
      { header: "Customer", key: "customer", width: 22 },
      { header: "Phone", key: "phone", width: 13 },
      { header: "Bills", key: "bills", width: 20 },
      { header: "Oldest (days)", key: "oldest", width: 13 },
      { header: "Due", key: "total", width: 12, money: true },
    ],
    dueRows,
    { customer: "Total", total: reports.duesTotal },
  );

  const supplierRows = reports.suppliers.map((s) => ({ ...s, lastAt: excelDay(new Date(s.lastAt)) }));
  addSheet(
    book,
    "Suppliers",
    [
      { header: "Supplier", key: "name", width: 22 },
      { header: "Purchases", key: "purchaseCount", width: 10 },
      { header: "Purchased", key: "purchases", width: 12, money: true },
      { header: "Courier/travel", key: "charges", width: 14, money: true },
      { header: "Returns", key: "returnCount", width: 9 },
      { header: "Refunded", key: "returns", width: 12, money: true },
      { header: "Net", key: "net", width: 12, money: true },
      { header: "Pcs in", key: "piecesIn", width: 8 },
      { header: "Pcs back", key: "piecesOut", width: 9 },
      { header: "Last", key: "lastAt", width: 13, date: true },
    ],
    supplierRows,
    {
      name: "Total",
      purchases: sum(supplierRows, "purchases"),
      charges: sum(supplierRows, "charges"),
      returns: sum(supplierRows, "returns"),
      net: sum(supplierRows, "net"),
    },
  );

  const profitColumns = (first: string): Column[] => [
    { header: first, key: "label", width: 28 },
    { header: "Qty sold", key: "qty", width: 9 },
    { header: "Sales", key: "revenue", width: 12, money: true },
    { header: "Cost", key: "cost", width: 12, money: true },
    { header: "Profit", key: "profit", width: 12, money: true },
  ];
  const profitTotal = (rows: Record<string, unknown>[]) => ({
    label: "Total (before discounts)",
    qty: sum(rows, "qty"),
    revenue: sum(rows, "revenue"),
    cost: sum(rows, "cost"),
    profit: sum(rows, "profit"),
  });
  addSheet(book, "Profit by type", profitColumns("Type"), reports.byCategory, profitTotal(reports.byCategory));
  const productRows = reports.topProducts.map((row) => ({ ...row, label: `${row.key} ${row.label}` }));
  addSheet(book, "Profit by item", profitColumns("Item"), productRows, profitTotal(productRows));

  addSheet(
    book,
    "Slow stock",
    [
      { header: "Code", key: "code", width: 9 },
      { header: "Item", key: "label", width: 28 },
      { header: "In stock", key: "stockQty", width: 9 },
      { header: "Value at cost", key: "valueAtCost", width: 14, money: true },
      { header: "Last sold", key: "lastSold", width: 13, date: true },
      { header: "Days idle", key: "idleDays", width: 10 },
    ],
    reports.slow.map((s) => ({ ...s, lastSold: s.lastSoldAt ? excelDay(new Date(s.lastSoldAt)) : "Never" })),
    { label: "Total", stockQty: reports.slow.reduce((n, s) => n + s.stockQty, 0), valueAtCost: sum(reports.slow, "valueAtCost") },
  );

  return book;
}
