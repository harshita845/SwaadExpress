// Grocery/pos/math.js, unchanged. Bill arithmetic: the same steps and rounding as the server,
// which checks every bill again.
const paise = (value) => Math.round((Number(value) + Number.EPSILON) * 100) || 0;
export const round2 = (value) => paise(value) / 100;
export const add = (...values) => values.reduce((sum, v) => sum + paise(v), 0) / 100;
export const less = (a, b) => (paise(a) - paise(b)) / 100;

export const lineTotal = (line) => less(round2(Number(line.price || 0) * Number(line.quantity || 0)), Number(line.discount || 0));

/** What the goods taken back are worth: their price after the discounts of the old bill. */
export function exchangeValue(exchange) {
  if (!exchange) return 0;
  const { bill, items } = exchange;
  const net = bill.subtotal > 0 ? less(bill.subtotal, bill.billDiscount) / bill.subtotal : 0;
  return add(0, ...items.map(({ itemId, quantity }) => {
    const item = bill.items.find((i) => i._id === itemId);
    return round2((item.lineTotal * net * quantity) / item.quantity);
  }));
}

export function billTotals({ lines, billDiscount, exchange }, roundToRupee) {
  const subtotal = add(0, ...lines.map(lineTotal));
  const credit = exchangeValue(exchange);
  const exact = less(less(subtotal, Number(billDiscount || 0)), credit);
  const total = roundToRupee ? Math.round(exact) : exact;
  return { subtotal, credit, total, roundOff: less(total, exact), items: lines.reduce((sum, l) => sum + Number(l.quantity || 0), 0) };
}
