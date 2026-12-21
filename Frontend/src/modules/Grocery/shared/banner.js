/** Curated aesthetic banner card colours matching Backend starter home sections. */
export const BANNER_PALETTE = [
  { hex: "#F7E7C6", name: "Warm Champagne" },
  { hex: "#FADCD1", name: "Soft Peach" },
  { hex: "#D5EDE0", name: "Fresh Mint" },
  { hex: "#D8E8F8", name: "Sky Blue" },
  { hex: "#EEDBF2", name: "Soft Lavender" },
  { hex: "#D4EFF2", name: "Aqua Mist" },
]

/** Dark or light text, whichever can be read on this "#RRGGBB" background. */
export function inkOn(hex) {
  const n = parseInt(String(hex || "").slice(1), 16)
  if (!Number.isFinite(n)) return "#17130B"
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#17130B" : "#FFFFFF"
}

/** "Free delivery", "20% off up to ₹100" or "₹50 off". Works for coupons and sales. */
export function offerText({ type, discountType, value, discountValue, maxDiscount }, money) {
  const kind = type || discountType
  const amount = value ?? discountValue
  if (kind === "free_delivery") return "Free delivery"
  if (kind === "percent") return `${amount}% off${maxDiscount > 0 ? ` up to ${money(maxDiscount)}` : ""}`
  return `${money(amount)} off`
}
