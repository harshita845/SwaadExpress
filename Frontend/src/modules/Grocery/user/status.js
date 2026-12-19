/** Order and return states in the customer's words. */
export const ORDER_WORDS = {
  payment_pending: ["Waiting for payment", "Your order is sent to the shop once the payment arrives."],
  placed: ["Waiting for the shop", "The shop will accept your order in a moment."],
  accepted: ["Packing your order", "The shop is putting your items together."],
  packed: ["Packed", "Your order is ready for the rider."],
  out_for_delivery: ["On the way", "Your rider is bringing your order."],
  delivered: ["Delivered", "We hope you like it."],
  cancelled: ["Cancelled", ""],
}
export const STEPS = ["placed", "accepted", "packed", "out_for_delivery", "delivered"]
export const RETURN_WORDS = {
  requested: "Return requested. The shop will check it soon.",
  approved: "Return approved. We are finding a rider to collect it.",
  pickup_assigned: "A rider is coming to collect your return.",
  picked_up: "The rider has your return and is taking it to the shop.",
  dropped: "The shop has your return and is checking it.",
  disputed: "Our team is looking at this return.",
  refunded: "Return finished. The money is in your wallet.",
  rejected: "The return was not accepted.",
}
export const isLive = (status) => ["payment_pending", "placed", "accepted", "packed", "out_for_delivery"].includes(status)
export const statusTone = (status) => (status === "delivered" ? "text-[#067647] dark:text-[#48c479]" : status === "cancelled" ? "text-red-600 dark:text-red-400" : "text-[#8C6914] dark:text-[#F3D27A]")
