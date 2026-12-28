// The server has its own names for the state of an order (ready_for_pickup, cancelled_by_restaurant, ...). The
// restaurant's order history, order details and notifications show these words for them.
// The same file is in the restaurant app: components/orders/orderState.js
const SHOWN_STATE = {
  ready_for_pickup: "ready",
  reached_pickup: "ready",
  picked_up: "out_for_delivery",
  reached_drop: "out_for_delivery",
  cancelled_by_restaurant: "rejected",
  cancelled_by_user: "cancelled",
  cancelled_by_admin: "cancelled",
};

const REFUSED = {
  cancelled_by_restaurant: { by: "restaurant", text: "Rejected by Restaurant" },
  cancelled_by_user: { by: "user", text: "Cancelled by customer" },
  cancelled_by_admin: { by: "admin", text: "Cancelled by admin" },
};

// The rows of the order list also carry a shortened `status`, so the server's own `orderStatus` comes first.
const serverState = (order) => String(order?.orderStatus || order?.status || "").toLowerCase();

/** "preparing", "ready", "out_for_delivery", "delivered", "rejected", "cancelled"; any other state as it came. */
export const shownOrderState = (order) => SHOWN_STATE[serverState(order)] || serverState(order);

/** The same as a label: "OUT FOR DELIVERY". */
export const orderStateLabel = (order) => shownOrderState(order).replace(/_/g, " ").toUpperCase();

/** Who ended the order: "restaurant", "user" or "admin"; empty while it goes on. */
export const orderCancelledBy = (order) => REFUSED[serverState(order)]?.by || "";

const cancelStep = (order) => {
  const steps = Array.isArray(order?.statusHistory) ? order.statusHistory : [];
  return [...steps].reverse().find((step) => String(step?.to || "").includes("cancel"));
};

/** When the order was ended; the server keeps that in its history. */
export const orderCancelledAt = (order) => cancelStep(order)?.at || null;

/** The reason given for it. The order list has it as a field, a single order only in its history. */
export const orderCancelReason = (order) => order?.cancellationReason || cancelStep(order)?.note || "";

/** "Rejected by Restaurant: Item not available"; empty while the order goes on. */
export function orderRefusalText(order) {
  const text = REFUSED[serverState(order)]?.text || "";
  const reason = orderCancelReason(order);
  return text && reason ? `${text}: ${reason}` : text;
}
