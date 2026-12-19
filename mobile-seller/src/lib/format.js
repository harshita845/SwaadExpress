// Words, colours and number formats used on every page: Grocery/shared/format.js. Dates are always
// India time; they are written out here so every phone shows the same text as the web.

/** 1234567.5 -> "12,34,567.5" (Indian grouping). */
function group(value, decimals) {
  const fixed = decimals === 2 ? Math.abs(value).toFixed(2) : String(Math.round(Math.abs(value) * 100) / 100);
  const [whole, fraction] = fixed.split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest ? `${rest},` : ""}${last3}${fraction ? `.${fraction}` : ""}`;
}

/** ₹450, ₹430.50: paise are written only when there are some. */
export const money = (value) => {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return `${amount < 0 ? "-" : ""}₹${group(amount, Number.isInteger(amount) ? 0 : 2)}`;
};
export const count = (value) => {
  const n = Math.round((Number(value) || 0) * 100) / 100;
  return `${n < 0 ? "-" : ""}${group(n, 0)}`;
};

const IST_MS = 5.5 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ist = (value) => new Date(new Date(value).getTime() + IST_MS);
const pad = (n) => String(n).padStart(2, "0");

/** "18 Dec 2026, 5:52 pm" */
export const formatDateTime = (value) => {
  if (!value) return "-";
  const d = ist(value);
  if (Number.isNaN(d.getTime())) return "-";
  const h = d.getUTCHours();
  return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${h % 12 || 12}:${pad(d.getUTCMinutes())} ${h < 12 ? "am" : "pm"}`;
};
/** "18 Dec 2026" */
export const formatDate = (value) => {
  if (!value) return "-";
  const d = ist(value);
  if (Number.isNaN(d.getTime())) return "-";
  return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
/** "18 Dec" for chart labels. */
export const shortDay = (date) => {
  const d = new Date(`${date}T12:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/** "2026-12-17" in India, for date fields and report filters. */
export const dayKey = (date = new Date()) => new Date(new Date(date).getTime() + IST_MS).toISOString().slice(0, 10);
export const daysAgo = (n) => dayKey(Date.now() - n * 24 * 60 * 60 * 1000);
/** The value a datetime-local input holds ("2026-12-17T09:30"), and back. Both are India time. */
export const toLocalInput = (value) => (value ? new Date(new Date(value).getTime() + IST_MS).toISOString().slice(0, 16) : "");
export const fromLocalInput = (text) => (text ? new Date(`${text}:00+05:30`).toISOString() : "");

/** label and tone for every status; tones are drawn by <Pill>. */
export const STATUS = {
  payment_pending: ["Payment pending", "gray"],
  placed: ["New", "gold"],
  accepted: ["Packing", "amber"],
  packed: ["Packed", "amber"],
  out_for_delivery: ["Out for delivery", "bronze"],
  delivered: ["Delivered", "green"],
  cancelled: ["Cancelled", "red"],
  requested: ["Return requested", "gold"],
  pickup_assigned: ["Pickup assigned", "bronze"],
  picked_up: ["Picked up", "bronze"],
  dropped: ["At the shop", "amber"],
  disputed: ["Disputed", "red"],
  refunded: ["Refunded", "green"],
  pending: ["Pending", "gold"],
  approved: ["Approved", "green"],
  rejected: ["Rejected", "red"],
  paid: ["Paid", "green"],
  collected: ["Collected", "green"],
  failed: ["Failed", "red"],
  open: ["Open", "gold"],
  in_progress: ["In progress", "amber"],
  closed: ["Closed", "gray"],
  draft: ["Draft", "gray"],
  published: ["Published", "green"],
  paused: ["Paused", "amber"],
  joined: ["Joined", "green"],
  declined: ["Declined", "gray"],
};
export const PAYMENT = { cod: "Cash on delivery", online: "Paid online", wallet: "Wallet" };
/** 'approved' on a return means a rider is being looked for, not that it is finished. */
export const returnLabel = (status) => ({ approved: ["Looking for a rider", "amber"], rejected: ["Return refused", "red"] })[status] || STATUS[status];
