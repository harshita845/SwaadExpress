// Deep link from the native ringing card / notification (modules/order-alert):
//   swaadexpress-delivery://order-alert?action=accept|reject|view&orderId=<mongoId>
// The ring keeps going in the app until the offer is accepted / passed / taken. Accept / Reject run through the same acceptOffer() /
// passOffer() as the in-app offer card, once the offer is back in the app's queue (socket
// recovery / poll). If it never shows up, the offer is gone (taken or expired).
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { cancelNativeOrderAlert } from "../../modules/order-alert";
import { toast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { useDelivery } from "../context/DeliveryContext";
import { groceryJobs } from "../components/grocery/store";

const OFFER_WAIT_MS = 8000;

function isOrder(order, id) {
  if (!order || !id) return false;
  return [order._id, order.id, order.orderMongoId, order.orderId, order.order_id].some((v) => v && String(v) === String(id));
}

// Grocery offers ring with the same card (kind grocery_offer / grocery_return); they live in the
// grocery store, not in DeliveryContext.
function GroceryAlertRoute({ action, orderId }) {
  const { ready, isAuthenticated } = useAuth();
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    (async () => {
      if (isAuthenticated && (action === "accept" || action === "reject")) {
        await groceryJobs.load();
        const offer = groceryJobs.get().offers.find((job) => String(job.orderId) === String(orderId));
        if (!offer) {
          if (action === "accept") toast.error("This order is no longer available");
          cancelNativeOrderAlert(String(orderId));
        } else if (action === "accept") {
          // Opens the job screen once accepted.
          await groceryJobs.accept(offer).then(
            () => toast.success("Order accepted"),
            (err) => toast.error(err?.message || "This order is no longer available"),
          );
        } else {
          await groceryJobs.pass(offer);
        }
      }
      router.dismissTo("/");
    })();
  }, [ready, isAuthenticated, action, orderId]);
  return (
    <View style={styles.fill}>
      <ActivityIndicator size="large" color="#8C6914" />
    </View>
  );
}

export default function OrderAlertRoute() {
  const params = useLocalSearchParams();
  if (String(params.kind || "").startsWith("grocery_")) return <GroceryAlertRoute action={params.action} orderId={params.orderId} />;
  return <FoodAlertRoute />;
}

function FoodAlertRoute() {
  const { action, orderId } = useLocalSearchParams();
  const { ready, isAuthenticated } = useAuth();
  const { incomingOrders, visibleOffer, selectIncomingOrder, acceptOffer, passOffer } = useDelivery();
  const selected = useRef(false);
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    router.dismissTo("/");
  };

  useEffect(() => {
    if (ready && (!isAuthenticated || action === "view")) finish();
  }, [ready, isAuthenticated, action]);

  // Run the action once the offer is in the app's queue: bring it to the front first (acceptOffer
  // only accepts the visible offer), then act on it.
  const offer = (incomingOrders || []).find((o) => isOrder(o, orderId)) || null;
  useEffect(() => {
    if (!ready || !isAuthenticated || done.current || !offer || selected.current) return;
    if (action !== "accept" && action !== "reject") return;
    selected.current = true;
    selectIncomingOrder?.(offer);
  }, [ready, isAuthenticated, action, offer, selectIncomingOrder]);

  useEffect(() => {
    if (!ready || !isAuthenticated || done.current || !isOrder(visibleOffer, orderId)) return;
    if (action !== "accept" && action !== "reject") return;
    done.current = true;
    (async () => {
      try {
        if (action === "accept") {
          await acceptOffer(visibleOffer);
          toast.success("Order accepted");
        } else {
          await passOffer(visibleOffer);
        }
      } catch {
        // acceptOffer / passOffer already showed the reason
      }
      router.dismissTo("/");
    })();
  }, [ready, isAuthenticated, action, visibleOffer, orderId, acceptOffer, passOffer]);

  useEffect(() => {
    if (!ready || !isAuthenticated || (action !== "accept" && action !== "reject")) return undefined;
    const timer = setTimeout(() => {
      if (done.current) return;
      if (action === "accept") toast.error("This order is no longer available");
      // The offer never came back (taken / expired): stop ringing for it.
      cancelNativeOrderAlert(String(orderId));
      finish();
    }, OFFER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [ready, isAuthenticated, action, orderId]);

  return (
    <View style={styles.fill}>
      <ActivityIndicator size="large" color="#8C6914" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
});
