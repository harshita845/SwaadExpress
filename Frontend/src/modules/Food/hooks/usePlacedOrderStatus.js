// The server's status of an order the customer has just placed, while the "Order Placed!" view is open.
// It arrives with the live updates. An answer given while the page or the connection was away isn't sent again,
// so the order is asked for when either comes back, and every 15 s while there is no connection.
// Same as mobile-user/src/hooks/usePlacedOrderStatus.js.
import { useEffect, useState } from "react";
import { orderAPI } from "@food/api";
import { useUserNotifications } from "@food/hooks/useUserNotifications";

const UNANSWERED = new Set(["", "created", "pending", "placed"]);
export const isOrderCancelled = (status) => status.startsWith("cancel") || status === "dead";
export const isOrderAccepted = (status) => !UNANSWERED.has(status) && !isOrderCancelled(status);

/** Returns "" until the server has said something about this order. */
export default function usePlacedOrderStatus(orderId) {
  const { isConnected } = useUserNotifications();
  const [known, setKnown] = useState({ orderId: null, status: "" });

  useEffect(() => {
    if (!orderId) return undefined;
    const onStatus = ({ detail = {} }) => {
      const isThisOrder = [detail.orderMongoId, detail.orderId].some((id) => id && String(id) === String(orderId));
      if (isThisOrder && detail.orderStatus) setKnown({ orderId, status: String(detail.orderStatus) });
    };
    window.addEventListener("orderStatusNotification", onStatus);
    return () => window.removeEventListener("orderStatusNotification", onStatus);
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return undefined;
    let isCurrent = true;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await orderAPI.getOrderDetails(orderId, { force: true });
        const status = String((res?.data?.data?.order || res?.data?.data)?.orderStatus || "");
        // An answer that was on its way when the restaurant decided must not undo the decision.
        if (isCurrent && !UNANSWERED.has(status)) setKnown({ orderId, status });
      } catch {
        // Asked again when the page or the connection comes back.
      }
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    const timer = isConnected ? null : setInterval(ask, 15000);
    return () => {
      isCurrent = false;
      document.removeEventListener("visibilitychange", ask);
      clearInterval(timer);
    };
  }, [orderId, isConnected]);

  return known.orderId === orderId ? known.status : "";
}
