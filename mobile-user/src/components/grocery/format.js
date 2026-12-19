// Money, dates and order wording, as on the web (Grocery/shared/format.js, Grocery/user/status.js).
// Dates are always shown in India time, whatever the phone is set to.

function group(n) {
  // 1234567 -> 12,34,567 (Indian grouping)
  const s = String(n);
  if (s.length <= 3) return s;
  const last = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last}`;
}

/** ₹450, ₹430.50: paise are written only when there are some. */
export function money(value) {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  const abs = Math.abs(amount);
  const rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);
  const text = paise ? `${group(rupees)}.${String(paise).padStart(2, "0")}` : group(rupees);
  return `${amount < 0 ? "-" : ""}₹${text}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_MS = 5.5 * 60 * 60 * 1000;

function parts(value) {
  const d = new Date(new Date(value).getTime() + IST_MS);
  return { day: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

/** 17 Dec 2026 */
export function formatDate(value) {
  if (!value) return "-";
  const p = parts(value);
  return `${String(p.day).padStart(2, "0")} ${MONTHS[p.month]} ${p.year}`;
}

/** 4:05 pm */
export function formatTime(value) {
  if (!value) return "-";
  const p = parts(value);
  const h = p.hour % 12 || 12;
  return `${h}:${String(p.minute).padStart(2, "0")} ${p.hour < 12 ? "am" : "pm"}`;
}

/** 17 Dec 2026, 4:05 pm */
export const formatDateTime = (value) => (value ? `${formatDate(value)}, ${formatTime(value)}` : "-");

/** "Free delivery", "20% off up to ₹100" or "₹50 off". Works for coupons and sales. */
export function offerText({ type, discountType, value, discountValue, maxDiscount }) {
  const kind = type || discountType;
  const amount = value ?? discountValue;
  if (kind === "free_delivery") return "Free delivery";
  if (kind === "percent") return `${amount}% off${maxDiscount > 0 ? ` up to ${money(maxDiscount)}` : ""}`;
  return `${money(amount)} off`;
}

export const PAYMENT = { cod: "Cash on delivery", online: "Paid online", wallet: "Wallet" };
export const TICKET_STATUS = { open: "Open", in_progress: "In progress", closed: "Closed" };

/** Order and return states in the customer's words. */
export const ORDER_WORDS = {
  payment_pending: ["Waiting for payment", "Your order is sent to the shop once the payment arrives."],
  placed: ["Waiting for the shop", "The shop will accept your order in a moment."],
  accepted: ["Packing your order", "The shop is putting your items together."],
  packed: ["Packed", "Your order is ready for the rider."],
  out_for_delivery: ["On the way", "Your rider is bringing your order."],
  delivered: ["Delivered", "We hope you like it."],
  cancelled: ["Cancelled", ""],
};
export const STEPS = ["placed", "accepted", "packed", "out_for_delivery", "delivered"];
export const RETURN_WORDS = {
  requested: "Return requested. The shop will check it soon.",
  approved: "Return approved. We are finding a rider to collect it.",
  pickup_assigned: "A rider is coming to collect your return.",
  picked_up: "The rider has your return and is taking it to the shop.",
  dropped: "The shop has your return and is checking it.",
  disputed: "Our team is looking at this return.",
  refunded: "Return finished. The money is in your wallet.",
  rejected: "The return was not accepted.",
};
export const isLive = (status) => ["payment_pending", "placed", "accepted", "packed", "out_for_delivery"].includes(status);
/** Text colour of a status: green when delivered, red when cancelled, gold otherwise. */
export const statusColor = (status, isDark) =>
  status === "delivered" ? (isDark ? "#48c479" : "#067647") : status === "cancelled" ? (isDark ? "#f87171" : "#dc2626") : isDark ? "#F3D27A" : "#8C6914";
