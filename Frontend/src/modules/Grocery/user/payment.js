import { initRazorpayPayment } from "@food/utils/razorpay"

/** Opens the Razorpay window. Gives back the payment, or null when the customer closed it. */
export function openPayment({ razorpay, orders }) {
  return new Promise((resolve, reject) => {
    initRazorpayPayment({
      key: razorpay.key, amount: razorpay.amount, currency: razorpay.currency, order_id: razorpay.orderId, name: razorpay.name,
      description: `Grocery order ${orders.map((o) => o.orderNumber).join(", ")}`.slice(0, 250),
      prefill: razorpay.prefill,
      handler: (r) => resolve({ paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      onClose: () => resolve(null),
    }).catch(reject)
  })
}

/** One key per attempt: pressing Pay twice, or a retry after a lost connection, makes one order. */
export const newKey = () => `web-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`}`
