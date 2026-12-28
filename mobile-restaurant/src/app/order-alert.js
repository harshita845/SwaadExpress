// Deep link from the native ringing card / notification (modules/order-alert):
//   swaadexpress-restaurant://order-alert?action=accept|view&orderId=<mongoId>
// The ring keeps going in the app until the order is accepted / rejected / muted. Accept goes through the in-app new-order popup's own
// acceptNewOrder() once that popup shows the order (same flow as tapping Accept in the app);
// if the popup does not show it in time, the order is accepted directly through the API.
// dismissTo goes back to the app that is already open; replace would put a second one on top of it, and
// the first would keep running out of sight.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { cancelNativeOrderAlert } from "../../modules/order-alert";
import { acceptOrder as apiAcceptOrder } from "../api/orders";
import { toast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { isUnknownOrder, useRestaurantNotifications } from "../context/RestaurantNotificationsContext";
import { toNativePath } from "../navigation/links";

const POPUP_WAIT_MS = 6000;

function isOrder(order, id) {
  if (!order || !id) return false;
  return [order._id, order.id, order.orderMongoId, order.orderId, order.order_id].some((v) => v && String(v) === String(id));
}

export default function OrderAlertRoute() {
  const { action, orderId } = useLocalSearchParams();
  const { ready, isAuthenticated } = useAuth();
  const { popupOrder, acceptNewOrder, refreshNow } = useRestaurantNotifications();
  const done = useRef(false);
  const orderPath = toNativePath(`/restaurant/orders/${orderId}`) || "/";

  const finish = (path) => {
    if (done.current) return;
    done.current = true;
    router.dismissTo(path);
  };

  // Not logged in: the normal entry flow decides where to go.
  useEffect(() => {
    if (ready && !isAuthenticated) finish("/");
  }, [ready, isAuthenticated]);

  // View: straight to the order.
  useEffect(() => {
    if (!ready || !isAuthenticated || action === "accept") return;
    finish(orderPath);
  }, [ready, isAuthenticated, action, orderPath]);

  // Accept via the popup as soon as it shows this order.
  useEffect(() => {
    if (!ready || !isAuthenticated || action !== "accept" || done.current) return;
    if (isOrder(popupOrder, orderId)) {
      done.current = true;
      acceptNewOrder(null)
        .then(() => {
          toast.success("Order accepted");
          router.dismissTo(orderPath);
        })
        .catch((err) => {
          toast.error(err?.message || "Could not accept this order");
          router.dismissTo(isUnknownOrder(err) ? "/" : orderPath);
        });
    }
  }, [ready, isAuthenticated, action, popupOrder, orderId, acceptNewOrder, orderPath]);

  // ...or directly through the API if the popup does not get there in time.
  useEffect(() => {
    if (!ready || !isAuthenticated || action !== "accept") return undefined;
    refreshNow?.();
    const timer = setTimeout(async () => {
      if (done.current) return;
      done.current = true;
      let path = orderPath;
      try {
        await apiAcceptOrder(String(orderId), null);
        toast.success("Order accepted");
      } catch (err) {
        toast.error(err?.message || "This order can no longer be accepted");
        if (isUnknownOrder(err)) path = "/"; // there is no page for it here
      }
      // Accepted, or no longer acceptable: either way stop ringing for it.
      cancelNativeOrderAlert(String(orderId));
      router.dismissTo(path);
    }, POPUP_WAIT_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, isAuthenticated, action, orderId]);

  return (
    <View style={styles.fill}>
      <ActivityIndicator size="large" color="#8C6914" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FAF8F3" },
});
