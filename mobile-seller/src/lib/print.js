// Grocery/pos/receipt.js. The web prints from a hidden frame; the phone sends the same page to the
// Android print screen (expo-print), which also offers "Save as PDF" and Bluetooth printer apps.
import * as Print from "expo-print";
import { toast } from "../ui/Toast";
import { formatDateTime, money } from "./format";
import { MODES, sizeName } from "../pos/context";

const safe = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const PAPER = { "58mm": ["58mm", "48mm", "10px"], "80mm": ["80mm", "72mm", "12px"], A4: ["A4", "180mm", "13px"] };
const row = (label, value, strong) => `<tr class="${strong ? "strong" : ""}"><td colspan="2">${safe(label)}</td><td class="r">${safe(value)}</td></tr>`;

async function print(title, body, paper = "80mm") {
  const [size, width, font] = PAPER[paper] || PAPER["80mm"];
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${safe(title)}</title><style>
    @page{size:${size === "A4" ? "A4" : `${size} auto`};margin:${size === "A4" ? "15mm" : "2mm"}}
    body{width:${width};margin:0 auto;font:${font}/1.4 system-ui,sans-serif;color:#000}
    h1{font-size:1.4em;margin:0}p{margin:2px 0}.c{text-align:center}.r{text-align:right;white-space:nowrap}
    table{width:100%;border-collapse:collapse;margin:6px 0}td,th{padding:2px 0;vertical-align:top;text-align:left}th.r{text-align:right}
    .line{border-top:1px dashed #000}.strong td{font-weight:700;font-size:1.15em}.small{font-size:.85em}
  </style></head><body>${body}</body></html>`;
  try {
    await Print.printAsync({ html });
  } catch (err) {
    // Closing the print screen without printing is not a failure.
    if (!/did not complete|cancel/i.test(err?.message || "")) toast.error("Could not open printing", { description: err?.message });
  }
}

const shopHead = (shop) => `<div class="c"><h1>${safe(shop.shopName)}</h1>
  <p class="small">${safe([shop.address?.line, shop.address?.locality, shop.address?.city, shop.address?.pincode].filter(Boolean).join(", "))}</p>
  <p class="small">Phone ${safe(shop.phone)}${shop.gstin ? ` · GSTIN ${safe(shop.gstin)}` : ""}</p></div>`;

export function printBill(bill, shop, settings) {
  const gst = new Map();
  for (const i of bill.items) if (i.gstAmount > 0) gst.set(i.gstRate, (gst.get(i.gstRate) || 0) + i.gstAmount);
  const items = bill.items.map((i) => `<tr><td colspan="3">${safe(sizeName(i))}</td></tr>
    <tr class="small"><td>${i.quantity} x ${safe(money(i.price))}</td><td>${i.discount > 0 ? `less ${safe(money(i.discount))}` : ""}</td><td class="r">${safe(money(i.lineTotal))}</td></tr>`).join("");
  return print(bill.invoiceNumber, `${shopHead(shop)}
    <table class="line"><tr><td>${safe(bill.invoiceNumber)}</td><td class="r">${safe(formatDateTime(bill.billedAt))}</td></tr>
    <tr><td colspan="2">${safe([bill.customerName, bill.customerPhone].filter(Boolean).join(" · "))}</td></tr></table>
    ${bill.status === "cancelled" ? '<p class="c"><b>CANCELLED</b></p>' : ""}
    <table class="line">${items}</table>
    <table class="line">${row("Subtotal", money(bill.subtotal))}
      ${bill.billDiscount > 0 ? row("Discount", `-${money(bill.billDiscount)}`) : ""}
      ${bill.exchangeCredit > 0 ? row("Exchanged goods", `-${money(bill.exchangeCredit)}`) : ""}
      ${bill.roundOff ? row("Round off", money(bill.roundOff)) : ""}
      ${row(bill.total < 0 ? "To give back" : "Total", money(Math.abs(bill.total)), true)}
      ${bill.payments.map((p) => row(MODES[p.mode], money(p.amount))).join("")}</table>
    ${settings.showGst && gst.size ? `<table class="line small">${[...gst].map(([rate, amount]) => row(`GST ${rate}% included`, money(amount))).join("")}</table>` : ""}
    <p class="c line">${safe(settings.footerNote)}</p>`, settings.paperWidth);
}

/** The slip that goes into the bag of an online order. No prices: the customer's bill is in the app. */
export function printPackingSlip(order, shop) {
  return print(order.orderNumber, `${shopHead(shop)}
    <table class="line"><tr class="strong"><td>${safe(order.orderNumber)}</td></tr><tr><td>${safe(formatDateTime(order.createdAt))}</td></tr>
    <tr><td>${safe([order.customer.name, order.customer.area].filter(Boolean).join(", "))}</td></tr></table>
    <table class="line"><tr><th>Item</th><th class="r">Qty</th></tr>${order.items.map((i) => `<tr><td>${safe(sizeName(i))}</td><td class="r">${i.quantity}</td></tr>`).join("")}</table>
    ${order.instructions ? `<p class="line">Note: ${safe(order.instructions)}</p>` : ""}`);
}
