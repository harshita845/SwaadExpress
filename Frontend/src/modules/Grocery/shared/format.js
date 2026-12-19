/** Words, colours and number formats used on every grocery page. */

const plain = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 })
const paise = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** ₹450, ₹430.50: paise are written only when there are some. */
export const money = (value) => {
  const amount = Math.round((Number(value) || 0) * 100) / 100
  return `${amount < 0 ? "-" : ""}₹${(Number.isInteger(amount) ? plain : paise).format(Math.abs(amount))}`
}
export const count = (value) => plain.format(Number(value) || 0)

const dateTime = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })
const dateOnly = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
export const formatDateTime = (value) => (value ? dateTime.format(new Date(value)) : "-")
export const formatDate = (value) => (value ? dateOnly.format(new Date(value)) : "-")

const IST_MS = 5.5 * 60 * 60 * 1000
/** "2026-12-17" in India, for date inputs and report filters. */
export const dayKey = (date = new Date()) => new Date(new Date(date).getTime() + IST_MS).toISOString().slice(0, 10)
export const daysAgo = (n) => dayKey(Date.now() - n * 24 * 60 * 60 * 1000)
/** The value a datetime-local input needs, and back. Both are India time on any computer. */
export const toLocalInput = (value) => (value ? new Date(new Date(value).getTime() + IST_MS).toISOString().slice(0, 16) : "")
export const fromLocalInput = (text) => (text ? new Date(`${text}:00+05:30`).toISOString() : "")

/** label and tone for every status; tones are drawn by <Pill>. */
export const STATUS = {
  payment_pending: ["Payment pending", "gray"],
  placed: ["New", "gold"],
  accepted: ["Packing", "amber"],
  packed: ["Packed", "amber"],
  out_for_delivery: ["Out for delivery", "bronze"],
  delivered: ["Delivered", "green"],
  cancelled: ["Cancelled", "red"],
  // returns
  requested: ["Return requested", "gold"],
  pickup_assigned: ["Pickup assigned", "bronze"],
  picked_up: ["Picked up", "bronze"],
  dropped: ["At the shop", "amber"],
  disputed: ["Disputed", "red"],
  refunded: ["Refunded", "green"],
  // people, products, money, support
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
}
export const ORDER_STATUSES = ["placed", "accepted", "packed", "out_for_delivery", "delivered", "cancelled", "payment_pending"]
export const PAYMENT = { cod: "Cash on delivery", online: "Paid online", wallet: "Wallet" }
/** 'approved' on a return means a rider is being looked for, not that it is finished. */
export const returnLabel = (status) => ({ approved: ["Looking for a rider", "amber"], rejected: ["Return refused", "red"] })[status] || STATUS[status]
