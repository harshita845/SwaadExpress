// Port of components/user/OrderTrackingCard.jsx: the floating "active order" card on Home.
// Picks the newest in-flight order from GET /food/orders (every 90 s while the app is in
// the foreground, as on web) merged with the device-local orders, patches it from socket
// order updates, counts down "arriving in", and opens the order on tap. An order the restaurant
// has not answered is "waiting", never "preparing"; a refused one says so until it is opened or closed.
import { router, useIsFocused } from "expo-router";
import { ChevronRight, CircleX, Clock, X } from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Easing, Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Rect } from "react-native-svg";
import { getOrderDetails, getOrders } from "../../api/orders";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrdersContext";
import { useNotificationEvent, useUserNotifications } from "../../context/UserNotificationContext";
import { useTheme } from "../../theme/ThemeContext";
import Text from "../ui/Text";
import { useFloatingBottom } from "./floating";
import { patchOrderFromSocketPayload, socketPayloadHasNewRider, socketPayloadNeedsRefetch } from "./orderSocketPatch";

const getOrderKey = (order) => order?.id || order?._id || order?.orderId || null;

const normalizeOrderToken = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");

const getOrderStatus = (order) =>
  normalizeOrderToken(order?.orderStatus || order?.status || order?.deliveryState?.status || order?.deliveryStatus || "");

const getOrderPhase = (order) => normalizeOrderToken(order?.deliveryState?.currentPhase || order?.currentPhase || "");

const ACTIVE_PHASES = new Set([
  "created",
  "confirmed",
  "preparing",
  "accepted",
  "ready",
  "ready_for_pickup",
  "reached_pickup",
  "picked_up",
  "out_for_delivery",
  "en_route_to_delivery",
  "at_pickup",
  "at_drop",
]);

const TERMINAL_STATUSES = new Set([
  "delivered",
  "cancelled",
  "canceled",
  "completed",
  "failed",
  "cancelled_by_user",
  "canceled_by_user",
  "cancelled_by_restaurant",
  "canceled_by_restaurant",
  "cancelled_by_admin",
  "canceled_by_admin",
  "dead",
]);

/** Refused by the restaurant or cancelled by the team; the customer's own cancellation needs no notice. */
const REFUSED_STATUSES = new Set([
  "cancelled",
  "canceled",
  "cancelled_by_restaurant",
  "canceled_by_restaurant",
  "cancelled_by_admin",
  "canceled_by_admin",
]);
const isRefusedOrder = (order) => REFUSED_STATUSES.has(getOrderStatus(order));

const placedAtOf = (order) => new Date(order?.createdAt || order?.orderDate || order?.date || 0).getTime() || 0;
/** The number the restaurant sees as well, e.g. "FOD-1234567". */
const numberOf = (order) => [order?.orderId, order?.order_id].find((v) => /^[A-Z]+-\d+$/.test(String(v || ""))) || "";

const LOCAL_GRACE_MS = 10 * 60 * 1000;

const WAITING_TEXT = "Waiting for the restaurant to accept";
const STATUS_TEXT = {
  created: WAITING_TEXT,
  pending: WAITING_TEXT,
  placed: WAITING_TEXT,
  confirmed: "Order confirmed",
  accepted: "Order confirmed",
  preparing: "Preparing your order",
  ready: "Ready for pickup",
  ready_for_pickup: "Ready for pickup",
  reached_pickup: "Delivery partner reached restaurant",
  at_pickup: "Delivery partner reached restaurant",
  picked_up: "On the way",
  out_for_delivery: "On the way",
  en_route_to_delivery: "On the way",
  reached_drop: "Arrived near you",
  at_drop: "Arrived near you",
  cancelled_by_restaurant: "Cancelled by the restaurant",
  canceled_by_restaurant: "Cancelled by the restaurant",
};
const getStatusText = (order) =>
  STATUS_TEXT[getOrderStatus(order)] ||
  (isRefusedOrder(order) ? "Order cancelled" : STATUS_TEXT[getOrderPhase(order)] || "Order placed");

const isActiveOrder = (order) => {
  if (!order) return false;
  const status = getOrderStatus(order);
  const phase = getOrderPhase(order);
  if (TERMINAL_STATUSES.has(status)) return false;
  if (["completed", "delivered", "cancelled", "canceled"].includes(phase)) return false;
  // Online-payment order whose payment never completed: nothing to track.
  const paymentMethod = normalizeOrderToken(order.payment?.method || order.paymentMethod);
  const paymentStatus = normalizeOrderToken(order.payment?.status || order.paymentStatus);
  if (paymentMethod === "razorpay" && (paymentStatus === "created" || paymentStatus === "failed")) return false;
  // Scheduled orders stay "confirmed" until the restaurant starts them; no live tracker yet.
  if (order.scheduledAt && (status === "confirmed" || status === "created" || status === "pending")) return false;
  if (!status && phase) return ACTIVE_PHASES.has(phase);
  if (!status) return false;
  return true;
};

const getTimeRemaining = (order) => {
  if (!order) return null;
  const orderTime = new Date(
    order.scheduledAt || order.createdAt || order.orderDate || order.created_at || order.date || Date.now(),
  );
  const isScheduled = !!order.scheduledAt;
  const estimatedMinutes = isScheduled
    ? 0
    : order.estimatedDeliveryTime || order.estimatedTime || order.estimated_delivery_time || 35;
  const deliveryTime = new Date(orderTime.getTime() + estimatedMinutes * 60000);
  return Math.max(0, Math.floor((deliveryTime - new Date()) / 60000));
};

const idsOf = (order) =>
  [order?.id, order?._id, order?.orderId, order?.orderMongoId].map((v) => String(v || "")).filter(Boolean);

function ordersFingerprint(orders) {
  if (!Array.isArray(orders) || orders.length === 0) return "";
  return orders.map((o) => `${getOrderKey(o)}:${getOrderStatus(o)}`).join("|");
}

function useLoop(duration, delay = 0, easing = Easing.inOut(Easing.ease)) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, duration, delay, easing]);
  return v;
}

function Steam({ delay, rise }) {
  const t = useLoop(1500, delay, Easing.out(Easing.ease));
  return (
    <Animated.View
      style={[
        styles.steam,
        {
          opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.8, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -rise[0], -rise[1]] }) },
            { scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.8, 1.2, 1] }) },
          ],
        },
      ]}
    />
  );
}

const CookingAnimation = memo(function CookingAnimation({ color }) {
  const wobble = useLoop(600);
  const flame = useLoop(600);
  return (
    <View style={styles.cook}>
      <View style={styles.steamRow}>
        <Steam delay={0} rise={[8, 12]} />
        <Steam delay={500} rise={[10, 15]} />
        <Steam delay={1000} rise={[8, 12]} />
      </View>
      <Animated.View
        style={{
          marginTop: 4,
          zIndex: 10,
          transform: [{ rotate: wobble.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-2deg", "2deg", "-2deg"] }) }],
        }}
      >
        <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M6 10h12v6a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-6z" />
          <Rect x="5" y="8" width="14" height="2" rx="1" />
          <Path d="M12 8V5" />
          <Path d="M11 5h2v2h-2z" fill={color} />
          <Path d="M19 9l3-1v2l-3 1" fill={color} strokeWidth={1} />
          <Path d="M5 10H3v2h2" />
        </Svg>
      </Animated.View>
      <Animated.View
        style={[
          styles.flameWrap,
          {
            opacity: flame.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.4, 0.8, 0.4] }),
            transform: [{ scaleX: flame.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.8, 1.2, 0.8] }) }],
          },
        ]}
      >
        <View style={[styles.flame, { backgroundColor: color }]} />
      </Animated.View>
    </View>
  );
});

/** Render as the last child of Home's root. hasBottomNav: web bottom-20 above the nav, else bottom-6. */
function OrderTrackingCard({ hasBottomNav = true }) {
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();
  const { orders: contextOrders, hydrated } = useOrders();
  const { isConnected } = useUserNotifications();
  const isFocused = useIsFocused();
  const bottom = useFloatingBottom(hasBottomNav ? 80 : 24, hasBottomNav);
  const [timeRemaining, setTimeRemaining] = useState(null);
  const [apiOrders, setApiOrders] = useState([]);
  const [fetchedAt, setFetchedAt] = useState(0);
  const hasFetchedApi = fetchedAt > 0;
  const [activeOrderOverride, setActiveOrderOverride] = useState(null);
  const [invalidOrderIds, setInvalidOrderIds] = useState(() => new Set());
  const [dismissedKey, setDismissedKey] = useState(null);
  const [shownKey, setShownKey] = useState(null); // the order this card showed last
  const overrideAtRef = useRef(0);
  const verifiedKeysRef = useRef(new Map()); // key -> last check time
  const lastRefreshRef = useRef(0);
  const lastApiFingerprintRef = useRef("");
  const activeOrderKeyRef = useRef("");
  const activeOrderSnapshotRef = useRef(null);
  const [slide] = useState(() => new Animated.Value(100));

  // A live update of one order; it counts until the order list is loaded again.
  const applyOverride = useCallback((next) => {
    overrideAtRef.current = Date.now();
    setActiveOrderOverride(next);
  }, []);

  const fetchOrders = useCallback(async () => {
    // Logged out: the web request always fails with 401; skip it.
    if (!isAuthenticated) {
      setFetchedAt(Date.now());
      return;
    }
    const startedAt = Date.now();
    try {
      const res = await getOrders({ limit: 10, page: 1 });
      const body = res?.data;
      let nextOrders = [];
      if (Array.isArray(body?.orders)) nextOrders = body.orders;
      else if (Array.isArray(body?.data)) nextOrders = body.data;
      else if (Array.isArray(body?.docs)) nextOrders = body.docs;
      else if (Array.isArray(body)) nextOrders = body;
      const fp = ordersFingerprint(nextOrders);
      if (fp !== lastApiFingerprintRef.current) {
        lastApiFingerprintRef.current = fp;
        setApiOrders(nextOrders);
      }
      // The list knows changes this phone missed (no connection, app in the background).
      setActiveOrderOverride((prev) => {
        const listed = prev && nextOrders.some((o) => getOrderKey(o) === getOrderKey(prev));
        return listed && overrideAtRef.current < startedAt ? null : prev;
      });
    } catch {
      if (lastApiFingerprintRef.current !== "") {
        lastApiFingerprintRef.current = "";
        setApiOrders([]);
      }
    } finally {
      setFetchedAt(Date.now());
    }
  }, [isAuthenticated]);

  // Every 90 s, and at once when the app, this screen or the connection comes back: a refusal in between
  // must not leave an old text on the card. Without a live connection an open order is asked for every 15 s.
  const liveRef = useRef(false);
  const wasLiveRef = useRef(false);
  useEffect(() => {
    if (!isFocused) return undefined;
    let askedAt = Date.now();
    fetchOrders();
    const interval = setInterval(() => {
      if (AppState.currentState !== "active") return;
      const every = !liveRef.current && activeOrderKeyRef.current ? 15000 : 90000;
      if (Date.now() - askedAt < every - 1000) return;
      askedAt = Date.now();
      fetchOrders();
    }, 15000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") fetchOrders();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [fetchOrders, isFocused]);
  useEffect(() => {
    const isBack = isConnected && !liveRef.current && wasLiveRef.current;
    liveRef.current = isConnected;
    if (isConnected) wasLiveRef.current = true;
    if (isBack) fetchOrders();
  }, [fetchOrders, isConnected]);

  // Web listened for the "order-placed" window event; natively a new local order
  // (useOrders().upsertOrder after checkout) triggers the same refresh. Orders read from the phone at the
  // start are not new ones.
  const contextCountRef = useRef(null);
  useEffect(() => {
    if (!hydrated) return;
    if (contextCountRef.current !== null && contextOrders.length > contextCountRef.current) fetchOrders();
    contextCountRef.current = contextOrders.length;
  }, [contextOrders.length, fetchOrders, hydrated]);

  const uniqueOrders = useMemo(() => {
    const isMongoObjectId = (value) => /^[a-f0-9]{24}$/i.test(String(value || ""));
    const serverKeys = new Set((apiOrders || []).flatMap(idsOf));
    const seen = new Set();
    // The server is the source of truth: a locally saved order only counts while the server list doesn't
    // have it yet (placed moments ago). An old copy must not bring a finished order back on screen.
    const localOrders = (contextOrders || []).filter((order) => {
      if (idsOf(order).some((id) => serverKeys.has(id))) return false;
      const placedAt = new Date(order?.createdAt || order?.orderDate || order?.date || 0).getTime();
      return Number.isFinite(placedAt) && fetchedAt - placedAt < LOCAL_GRACE_MS;
    });
    return [...apiOrders, ...localOrders].filter((order) => {
      const key = getOrderKey(order);
      if (!key || seen.has(key)) return false;
      if (invalidOrderIds.has(key)) return false;
      // After the first API sync, ignore stale local Mongo ids the server no longer has.
      if (hasFetchedApi && isMongoObjectId(key) && !serverKeys.has(String(key))) return false;
      seen.add(key);
      return true;
    });
  }, [contextOrders, apiOrders, invalidOrderIds, fetchedAt, hasFetchedApi]);

  const overrideKey = getOrderKey(activeOrderOverride);
  const currentOrders = useMemo(
    () => (overrideKey ? uniqueOrders.map((o) => (getOrderKey(o) === overrideKey ? activeOrderOverride : o)) : uniqueOrders),
    [uniqueOrders, overrideKey, activeOrderOverride],
  );
  const activeOrder = useMemo(() => currentOrders.find(isActiveOrder) || null, [currentOrders]);
  const activeKey = getOrderKey(activeOrder);
  // The order on this card was refused: say so until it is opened or closed, also when an older order is still
  // open. Otherwise that one's "Preparing your order" reads as if the refused order went on.
  const shownOrder = shownKey ? currentOrders.find((o) => getOrderKey(o) === shownKey) : null;
  const isAnnounced = isRefusedOrder(shownOrder) && dismissedKey !== shownKey && placedAtOf(activeOrder) <= placedAtOf(shownOrder);
  const cardOrder = isAnnounced ? shownOrder : activeOrder;
  if (!isAnnounced && activeKey && activeKey !== shownKey) setShownKey(activeKey);
  const hasOtherOpen = currentOrders.some((o) => o !== cardOrder && isActiveOrder(o));

  useEffect(() => {
    activeOrderKeyRef.current = String(getOrderKey(activeOrder) || "");
    activeOrderSnapshotRef.current = activeOrder;
  }, [activeOrder]);

  const markInvalid = useCallback((key) => {
    setInvalidOrderIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  useNotificationEvent("orderStatusNotification", async (detail = {}) => {
    const incomingKey = String(detail?.orderMongoId || detail?.orderId || "").trim();
    const currentKey = activeOrderKeyRef.current;
    if (!incomingKey) return;
    if (incomingKey !== currentKey) {
      await fetchOrders(); // another order of this customer, maybe placed on another device
      if (isRefusedOrder(detail)) setShownKey(incomingKey);
      return;
    }

    applyOverride(patchOrderFromSocketPayload(activeOrderSnapshotRef.current || {}, detail));

    if (!socketPayloadNeedsRefetch(detail, detail?.orderStatus)) return;
    const now = Date.now();
    if (!socketPayloadHasNewRider(detail) && now - lastRefreshRef.current < 30000) return;
    lastRefreshRef.current = now;
    try {
      const res = await getOrderDetails(incomingKey, { force: true });
      const fresh = res?.data?.order || res?.data || null;
      if (fresh) applyOverride(fresh);
    } catch (error) {
      if (error?.status === 404 || error?.status === 400) markInvalid(incomingKey);
    }
  });

  useEffect(() => {
    if (!activeOrder) {
      setTimeRemaining((prev) => (prev !== null ? null : prev));
      return undefined;
    }
    const tick = () => {
      const next = getTimeRemaining(activeOrder);
      setTimeRemaining((prev) => (prev === next ? prev : next));
    };
    tick();
    const interval = setInterval(tick, 60000);
    return () => clearInterval(interval);
  }, [activeOrder]);

  // An active order that is not in the server list: ask for that one order. Finished or unknown -> hide.
  useEffect(() => {
    const key = getOrderKey(activeOrder);
    if (!key || invalidOrderIds.has(key)) return;
    if (apiOrders.some((o) => getOrderKey(o) === key)) return;
    if (Date.now() - (verifiedKeysRef.current.get(key) || 0) < 20000) return;
    verifiedKeysRef.current.set(key, Date.now());
    getOrderDetails(key)
      .then((res) => {
        const fresh = res?.data?.order || res?.data || null;
        if (!fresh) return;
        if (isActiveOrder(fresh)) applyOverride(fresh);
        else markInvalid(key);
      })
      .catch((error) => {
        if (error?.status === 404 || error?.status === 400) markInvalid(key);
      });
  }, [activeOrder, apiOrders, applyOverride, invalidOrderIds, markInvalid]);

  // Only what the server has confirmed: in its list, or answered when asked directly.
  const currentOrderKey = getOrderKey(cardOrder);
  const isConfirmed =
    hasFetchedApi && (apiOrders.some((o) => getOrderKey(o) === currentOrderKey) || overrideKey === currentOrderKey);
  const visible = Boolean(cardOrder) && isConfirmed && dismissedKey !== currentOrderKey;

  useEffect(() => {
    if (!visible) return;
    slide.setValue(100);
    Animated.spring(slide, { toValue: 0, damping: 25, stiffness: 200, useNativeDriver: true }).start();
  }, [visible, slide]);

  if (!visible) return null;

  // `restaurant` can be the populated restaurant object: never render it directly.
  const restaurantName =
    (typeof cardOrder.restaurant === "string" && cardOrder.restaurant) ||
    cardOrder.restaurantName ||
    cardOrder.restaurantId?.restaurantName ||
    cardOrder.restaurant?.restaurantName ||
    cardOrder.restaurant?.name ||
    "Restaurant";
  const statusText = getStatusText(cardOrder);
  const isRefused = isRefusedOrder(cardOrder);
  const isWaiting = statusText === WAITING_TEXT;

  const openOrder = () => {
    if (isRefused) setDismissedKey(currentOrderKey); // seen
    router.push(`/orders/${currentOrderKey}`);
  };

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          bottom,
          opacity: slide.interpolate({ inputRange: [0, 100], outputRange: [1, 0] }),
          transform: [{ translateY: slide }],
        },
      ]}
    >
      <Pressable onPress={openOrder} style={styles.card}>
        <LinearGradient
          colors={["rgba(251,247,235,0.5)", "rgba(255,255,255,0.4)", "rgba(255,255,255,0.8)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[StyleSheet.absoluteFill, styles.mesh]}
          pointerEvents="none"
        />
        <Pressable onPress={() => setDismissedKey(currentOrderKey)} style={styles.close} hitSlop={6} accessibilityLabel="Dismiss">
          <X size={14} color="#D4AF37" />
        </Pressable>

        <View style={styles.row}>
          {isRefused ? (
            <View style={[styles.cook, styles.cookRefused]}>
              <CircleX size={26} color="#e7000b" />
            </View>
          ) : isWaiting ? (
            <View style={styles.cook}>
              <Clock size={26} color={colors.primary} />
            </View>
          ) : (
            <CookingAnimation color={colors.primary} />
          )}
          <View style={styles.info}>
            <Text numberOfLines={1} style={styles.name}>
              {restaurantName}
            </Text>
            <View style={styles.statusRow}>
              <Text numberOfLines={1} style={[styles.status, isRefused && styles.statusRefused]}>
                {statusText}
              </Text>
              <ChevronRight size={14} color={colors.primary} />
            </View>
            {hasOtherOpen && numberOf(cardOrder) ? (
              <Text numberOfLines={1} style={styles.number}>
                {numberOf(cardOrder)}
              </Text>
            ) : null}
          </View>
          {isRefused || isWaiting ? null : (
            <LinearGradient
              colors={[colors.primary, "#D94E0A"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.eta, { boxShadow: `0px 10px 15px -3px ${colors.primary}33` }]}
            >
              <Text style={styles.etaLabel}>ARRIVING IN</Text>
              <Text style={styles.etaValue}>{timeRemaining !== null ? `${Math.max(1, timeRemaining)} min` : "--"}</Text>
            </LinearGradient>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default memo(OrderTrackingCard);

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, zIndex: 9999 },
  card: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(255,237,213,0.6)",
    boxShadow: "0px 8px 30px rgba(235,89,14,0.15)",
  },
  mesh: { borderRadius: 20, opacity: 0.6 },
  close: {
    position: "absolute",
    top: 8,
    right: 8,
    padding: 6,
    borderRadius: 9999,
    backgroundColor: "rgba(251,247,235,0.8)",
    zIndex: 20,
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 16, zIndex: 10 },
  info: { flex: 1, minWidth: 0, paddingRight: 16 },
  name: { color: "#101828", fontWeight: "700", fontSize: 16, letterSpacing: -0.4 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  status: { color: "#6a7282", fontWeight: "500", fontSize: 12, flexShrink: 1 },
  statusRefused: { color: "#e7000b", fontWeight: "600" },
  number: { marginTop: 2, color: "#99a1af", fontWeight: "500", fontSize: 11 },
  eta: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EEDBA0",
  },
  etaLabel: { color: "#FBF7EB", fontSize: 10, fontWeight: "700", letterSpacing: 0.5, opacity: 0.95, lineHeight: 12, marginBottom: 2 },
  etaValue: { color: "#ffffff", fontSize: 16, fontWeight: "900", lineHeight: 20 },
  cook: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#FBF7EB",
    borderWidth: 1,
    borderColor: "#F6EDCF",
    boxShadow: "0px 4px 15px rgba(235,89,14,0.15)",
  },
  cookRefused: { backgroundColor: "#fef2f2", borderColor: "#ffc9c9" },
  steamRow: { position: "absolute", top: -12, flexDirection: "row", gap: 6 },
  steam: { width: 6, height: 12, borderRadius: 3, backgroundColor: "rgba(212,175,55,0.6)" },
  flameWrap: { position: "absolute", bottom: 0, width: "100%", alignItems: "center" },
  flame: { width: 16, height: 4, borderRadius: 2, opacity: 0.8 },
});
