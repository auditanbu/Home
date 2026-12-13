import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { formatIsoDate } from "../dates";
import { avProductLabel, inr, MODE_LABEL, UNIT_LABEL, type AvDueDTO, type AvSaleDTO } from "./types";

export const SHOP_NAME = "AV Collections";
export const SHOP_TAGLINE = "Fancy jewellery - earrings, chains, rings, bracelets";

/**
 * jsPDF's built-in fonts have no ₹ glyph, and the bill is all Latin text, so
 * it says "Rs." and stays crisp vector text rather than a captured image.
 */
function rs(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `Rs. ${rounded.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** A5 portrait — about the size of a printed shop bill, and easy to read on a phone. */
export function buildBillPdf(sale: AvSaleDTO): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
  const width = doc.internal.pageSize.getWidth();
  const margin = 10;

  doc.setFillColor(176, 38, 110);
  doc.rect(0, 0, width, 24, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(SHOP_NAME, margin, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(SHOP_TAGLINE, margin, 18);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("BILL", width - margin, 12, { align: "right" });

  doc.setTextColor(30);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`Bill No: ${sale.billNo}`, margin, 32);
  doc.text(`Date: ${formatIsoDate(sale.soldAt)}`, width - margin, 32, { align: "right" });
  doc.setFont("helvetica", "normal");
  let y = 38;
  if (sale.customerName || sale.customerPhone) {
    doc.text(`To: ${[sale.customerName, sale.customerPhone].filter(Boolean).join("  |  ")}`, margin, y);
    y += 6;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["#", "Item", "Qty", "Rate", "Amount"]],
    body: sale.items.map((item, index) => [
      String(index + 1),
      `${avProductLabel(item)}\n${item.code}`,
      `${item.qty} ${UNIT_LABEL[item.unit] === "No" ? "" : UNIT_LABEL[item.unit]}`.trim(),
      rs(item.unitPrice),
      rs(item.amount),
    ]),
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2, lineColor: [210, 210, 215], lineWidth: 0.2, textColor: 25 },
    headStyles: { fillColor: [40, 40, 45], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 16, halign: "center" },
      3: { cellWidth: 22, halign: "right" },
      4: { cellWidth: 26, halign: "right" },
    },
  });

  const lastY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const rows: [string, string, boolean][] = [["Subtotal", rs(sale.subtotal), false]];
  if (sale.discount > 0) rows.push(["Discount", `- ${rs(sale.discount)}`, false]);
  if (sale.shipping > 0) rows.push(["Shipping", rs(sale.shipping), false]);
  rows.push(["Total", rs(sale.total), true]);

  y = lastY + 7;
  for (const [label, value, bold] of rows) {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 10);
    doc.text(label, width - margin - 40, y, { align: "right" });
    doc.text(value, width - margin, y, { align: "right" });
    y += bold ? 7 : 5.5;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const paidLine = sale.status === "PAID" ? `Paid by ${MODE_LABEL[sale.mode]}` : "Payment pending";
  doc.setTextColor(sale.status === "PAID" ? 30 : 200, sale.status === "PAID" ? 130 : 60, sale.status === "PAID" ? 60 : 40);
  doc.text(paidLine, margin, lastY + 7);
  doc.setTextColor(30);
  if (sale.note) {
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(`Note: ${sale.note}`, width / 2), margin, lastY + 13);
  }

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(176, 38, 110);
  doc.text("Thank you for shopping with us!", width / 2, y + 10, { align: "center" });
  return doc;
}

export function billFileName(sale: AvSaleDTO): string {
  return `AV-Collections-Bill-${sale.billNo}.pdf`;
}

export function downloadBillPdf(sale: AvSaleDTO): void {
  buildBillPdf(sale).save(billFileName(sale));
}

/** The bill as a WhatsApp message. */
export function billMessage(sale: AvSaleDTO): string {
  const lines = [`*${SHOP_NAME}*`, `Bill No: ${sale.billNo}  |  ${formatIsoDate(sale.soldAt)}`];
  if (sale.customerName) lines.push(`To: ${sale.customerName}`);
  lines.push("");
  sale.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${avProductLabel(item)} (${item.code}) - ${item.qty} x ${inr(item.unitPrice)} = ${inr(item.amount)}`);
  });
  lines.push("");
  if (sale.discount > 0 || sale.shipping > 0) lines.push(`Subtotal: ${inr(sale.subtotal)}`);
  if (sale.discount > 0) lines.push(`Discount: -${inr(sale.discount)}`);
  if (sale.shipping > 0) lines.push(`Shipping: ${inr(sale.shipping)}`);
  lines.push(`*Total: ${inr(sale.total)}*`);
  lines.push(sale.status === "PAID" ? `Paid by ${MODE_LABEL[sale.mode]}` : "Payment pending");
  lines.push("", "Thank you for shopping with us!");
  return lines.join("\n");
}

/** A WhatsApp link with a message; Indian 10-digit numbers get the 91 country code that wa.me needs. */
export function whatsappTo(customerPhone: string | null, message: string): string {
  const text = encodeURIComponent(message);
  const digits = (customerPhone ?? "").replace(/\D/g, "");
  const phone = digits.length === 10 ? `91${digits}` : digits.length > 10 ? digits : "";
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function whatsappLink(sale: AvSaleDTO): string {
  return whatsappTo(sale.customerPhone, billMessage(sale));
}

/** A polite reminder of every unpaid bill a customer has. */
export function reminderMessage(due: AvDueDTO): string {
  const greeting = due.name === "Walk-in customer" ? "Hi" : `Hi ${due.name}`;
  const lines = [`*${SHOP_NAME}*`, `${greeting}, a gentle reminder of your pending payment:`, ""];
  for (const bill of due.bills) lines.push(`Bill No ${bill.billNo} (${formatIsoDate(bill.soldAt)}): ${inr(bill.total)}`);
  if (due.bills.length > 1) lines.push("", `*Total due: ${inr(due.total)}*`);
  lines.push("", "You can pay by G Pay or cash. Thank you!");
  return lines.join("\n");
}
