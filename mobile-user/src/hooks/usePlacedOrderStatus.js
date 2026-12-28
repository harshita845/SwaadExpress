// The server's status of an order the customer has just placed, while the "Order Placed!" view is open.
// It arrives with the live updates. An answer given while the app or the connection was away isn't sent again,
// so the order is asked for when either comes back, and every 15 s while there is no connection.
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { getOrderDetails } from "../api/orders";
import { useNotificationEvent, useUserNotifications } from "../context/UserNotificationContext";

const UNANSWERED = new Set(["", "created", "pending", "placed"]);
export const isOrderCancelled = (status) => status.startsWith("cancel") || status === "dead";
export const isOrderAccepted = (status) => !UNANSWERED.has(status) && !isOrderCancelled(status);

/** Returns "" until the server has said something about this order. */
export default function usePlacedOrderStatus(orderId) {
  const { isConnected } = useUserNotifications();
  const [known, setKnown] = useState({ orderId: null, status: "" });

  useNotificationEvent("orderStatusNotification", (detail = {}) => {
    const isThisOrder = [detail.orderMongoId, detail.orderId].some((id) => id && String(id) === String(orderId));
    if (isThisOrder && detail.orderStatus) setKnown({ orderId, status: String(detail.orderStatus) });
  });

  useEffect(() => {
    if (!orderId) return undefined;
    let isCurrent = true;
    const ask = async () => {
      if (AppState.currentState !== "active") return;
      try {
        const res = await getOrderDetails(orderId, { force: true });
        const status = String((res?.data?.order || res?.data)?.orderStatus || "");
        // An answer that was on its way when the restaurant decided must not undo the decision.
        if (isCurrent && !UNANSWERED.has(status)) setKnown({ orderId, status });
      } catch {
        // Asked again when the app or the connection comes back.
      }
    };
    ask();
    const sub = AppState.addEventListener("change", ask);
    const timer = isConnected ? null : setInterval(ask, 15000);
    return () => {
      isCurrent = false;
      sub.remove();
      clearInterval(timer);
    };
  }, [orderId, isConnected]);

  return known.orderId === orderId ? known.status : "";
}
