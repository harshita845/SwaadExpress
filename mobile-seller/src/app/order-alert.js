// Deep link from the native ringing card (modules/order-alert):
//   swaadexpress-seller://order-alert?action=accept|view|mute&orderId=<id>
// Accept takes the order as the Accept button of the new-order window does; View opens it; Mute
// stops the ring and opens the order list.
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { sellerApi } from "../api/seller";
import { refresh } from "../lib/events";
import { stopRing } from "../lib/ring";
import { useSession } from "../session";
import { Spinner, toast } from "../ui";
import { cancelNativeOrderAlert } from "../../modules/order-alert";

export default function OrderAlertRoute() {
  const { action, orderId } = useLocalSearchParams();
  const { status } = useSession();
  const done = useRef(false);
  useEffect(() => {
    if (status !== "in" || done.current) return;
    done.current = true;
    stopRing();
    if (orderId) cancelNativeOrderAlert(String(orderId));
    if (action === "accept" && orderId) {
      sellerApi.post(`/orders/${orderId}/accept`)
        .then(() => toast.success("Order accepted. Start packing"))
        .catch((err) => toast.error(err.message || "This order can no longer be accepted"))
        .finally(() => {
          refresh();
          router.replace(`/orders/${orderId}`);
        });
    } else if (action === "view" && orderId) router.replace(`/orders/${orderId}`);
    else router.replace("/orders");
  }, [status, action, orderId]);
  if (status === "out") return <Redirect href="/login" />;
  return <Spinner />;
}
