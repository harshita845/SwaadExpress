import { useState, useEffect, useMemo, useRef, useCallback, memo } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, CircleX, Clock, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const CookingAnimation = memo(() => (
  <div className="relative w-12 h-12 flex items-center justify-center rounded-xl bg-orange-50 border border-orange-100 overflow-visible shadow-[0_4px_15px_rgba(235,89,14,0.15)] shrink-0">
    <div className="absolute -top-3 flex gap-1.5">
      {[0, 0.5, 1].map((delay) => (
        <div key={delay} style={{ animationDelay: `${delay}s` }} className="cook-steam w-1.5 h-3 bg-orange-400/60 rounded-full blur-[1px]" />
      ))}
    </div>
    <div className="cook-wobble relative z-10 mt-1">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary drop-shadow-sm">
        {/* Cooker Body */}
        <path d="M6 10h12v6a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-6z" />
        {/* Lid Rim */}
        <rect x="5" y="8" width="14" height="2" rx="1" />
        {/* Pressure Whistle (Top) */}
        <path d="M12 8V5" />
        <path d="M11 5h2v2h-2z" fill="currentColor" />
        {/* Main Handle (Right) */}
        <path d="M19 9l3-1v2l-3 1" fill="currentColor" strokeWidth="1" />
        {/* Sub Handle (Left) */}
        <path d="M5 10H3v2h2" />
      </svg>
    </div>
    {/* Flame below */}
    <div className="cook-flame absolute bottom-0 w-full flex justify-center z-0">
      <div className="w-4 h-1 bg-primary blur-[2px] rounded-full" />
    </div>
  </div>
));

import { useOrders } from "@food/context/OrdersContext";
import { orderAPI } from "@food/api";
import { isModuleAuthenticated } from "@food/utils/auth";
import {
  patchOrderFromSocketPayload,
  socketPayloadHasNewRider,
  socketPayloadNeedsRefetch,
} from "@food/utils/orderSocketPatch";
import { subscribeUserSocketConnection } from "@food/utils/userSocketManager";

const getOrderKey = (order) => order?.id || order?._id || order?.orderId || null;

const normalizeOrderToken = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");

const getOrderStatus = (order) =>
  normalizeOrderToken(
    order?.orderStatus || order?.status || order?.deliveryState?.status || order?.deliveryStatus || "",
  );

const getOrderPhase = (order) =>
  normalizeOrderToken(order?.deliveryState?.currentPhase || order?.currentPhase || "");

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

/** Orders that should show the live tracking strip (any in-flight order, not terminal). */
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

// An order the restaurant has not answered is "waiting", never "preparing" (same texts as the app).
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
  const paymentMethod = String(order?.payment?.method || order?.paymentMethod || "").toLowerCase();
  const paymentStatus = String(order?.payment?.status || order?.paymentStatus || "").toLowerCase();
  if (paymentMethod === "razorpay" && (paymentStatus === "created" || paymentStatus === "failed")) return false;

  // Don't show live tracker for scheduled orders that haven't started yet
  // They stay in 'confirmed' status until the restaurant starts preparing them.
  if (order.scheduledAt && (status === "confirmed" || status === "created" || status === "pending")) {
    return false;
  }

  // Some refresh payloads provide live phase but sparse status; keep tracking visible.
  if (!status && phase) return ACTIVE_PHASES.has(phase);
  if (!status) return false;
  return true;
};

const getTimeRemaining = (order) => {
  if (!order) return null;

  // Use scheduled time if available, fallback to creation time
  const orderTime = new Date(
    order.scheduledAt || order.createdAt || order.orderDate || order.created_at || order.date || Date.now(),
  );

  // For non-scheduled orders, we add the estimated delivery time to the creation time.
  // For scheduled orders, scheduledAt is already the target time.
  const isScheduled = !!order.scheduledAt;
  const estimatedMinutes = isScheduled 
    ? 0 
    : (order.estimatedDeliveryTime || order.estimatedTime || order.estimated_delivery_time || 35);

  const deliveryTime = new Date(orderTime.getTime() + estimatedMinutes * 60000);
  return Math.max(0, Math.floor((deliveryTime - new Date()) / 60000));
};

/** Cheap fingerprint so we skip setState when list content is unchanged (fewer re-renders). */
function ordersFingerprint(orders) {
  if (!Array.isArray(orders) || orders.length === 0) return "";
  return orders
    .map((o) => `${getOrderKey(o)}:${getOrderStatus(o)}`)
    .join("|");
}

function OrderTrackingCardInner({ hasBottomNav = true }) {
  const navigate = useNavigate();
  const { orders: contextOrders } = useOrders();
  const [timeRemaining, setTimeRemaining] = useState(null);
  const [apiOrders, setApiOrders] = useState([]);
  const [fetchedAt, setFetchedAt] = useState(0);
  const hasFetchedApi = fetchedAt > 0;
  const [activeOrderOverride, setActiveOrderOverride] = useState(null);
  const overrideAtRef = useRef(0);
  const [shownKey, setShownKey] = useState(null); // the order this card showed last
  const [dismissedKey, setDismissedKey] = useState(null);
  const lastRefreshRef = useRef(0);
  const lastApiFingerprintRef = useRef("");
  const activeOrderKeyRef = useRef("");
  const activeOrderSnapshotRef = useRef(null);
  const [invalidOrderIds, setInvalidOrderIds] = useState(new Set());

  // A live update of one order; it counts until the order list is loaded again.
  const applyOverride = useCallback((next) => {
    overrideAtRef.current = Date.now();
    setActiveOrderOverride(next);
  }, []);

  const fetchOrders = useCallback(async () => {
    const startedAt = Date.now();
    try {
      // Without a login there are no orders to ask for.
      const response = isModuleAuthenticated("user") ? await orderAPI.getOrders({ limit: 10, page: 1 }) : null;
      let nextOrders = [];

      if (response?.data?.success && response?.data?.data?.orders) {
        nextOrders = response.data.data.orders;
      } else if (response?.data?.orders) {
        nextOrders = response.data.orders;
      } else if (response?.data?.data?.data && Array.isArray(response.data.data.data)) {
        nextOrders = response.data.data.data;
      } else if (response?.data?.data?.docs && Array.isArray(response.data.data.docs)) {
        nextOrders = response.data.data.docs;
      } else if (response?.data?.data && Array.isArray(response.data.data)) {
        nextOrders = response.data.data;
      }

      const list = Array.isArray(nextOrders) ? nextOrders : [];
      const fp = ordersFingerprint(list);
      if (fp !== lastApiFingerprintRef.current) {
        lastApiFingerprintRef.current = fp;
        setApiOrders(list);
      }
      // The list knows changes this page missed (no connection, tab in the background).
      setActiveOrderOverride((prev) => {
        const listed = prev && list.some((o) => getOrderKey(o) === getOrderKey(prev));
        return listed && overrideAtRef.current < startedAt ? null : prev;
      });
    } catch (error) {
      if (error?.response?.status === 401) {
        localStorage.removeItem("user_accessToken");
        localStorage.removeItem("accessToken");
      }
      if (lastApiFingerprintRef.current !== "") {
        lastApiFingerprintRef.current = "";
        setApiOrders([]);
      }
    } finally {
      setFetchedAt(Date.now());
    }
  }, []);

  // Every 90 s, and at once when the live connection comes back: a refusal in between must not leave an old
  // text on the card. Without a live connection an open order is asked for every 15 s.
  useEffect(() => {
    let askedAt = Date.now();
    let isLive = false;
    let wasLive = false;
    const ask = () => {
      if (document.hidden) return;
      askedAt = Date.now();
      fetchOrders();
    };
    fetchOrders();
    const interval = setInterval(() => {
      const every = !isLive && activeOrderKeyRef.current ? 15000 : 90000;
      if (Date.now() - askedAt >= every - 1000) ask();
    }, 15000);
    const stopListening = subscribeUserSocketConnection((connected) => {
      const isBack = connected && !isLive && wasLive;
      isLive = connected;
      if (connected) wasLive = true;
      if (isBack) ask();
    });
    return () => {
      clearInterval(interval);
      stopListening();
    };
  }, [fetchOrders]);

  const uniqueOrders = useMemo(() => {
    const isMongoObjectId = (value) => /^[a-f0-9]{24}$/i.test(String(value || ""));
    const idsOf = (o) => [o?.id, o?._id, o?.orderId, o?.orderMongoId].map((v) => String(v || "")).filter(Boolean);
    const serverKeys = new Set();
    (apiOrders || []).forEach((o) => idsOf(o).forEach((id) => serverKeys.add(id)));
    const seen = new Set();

    // The server is the source of truth. A locally saved order (localStorage "userOrders") is only
    // used when the server doesn't know it yet: an order placed moments ago. Otherwise a stale
    // local copy ("preparing") would keep the tracker on screen after the order was delivered.
    const localOrders = (contextOrders || []).filter((order) => {
      const ids = idsOf(order);
      if (ids.some((id) => serverKeys.has(id))) return false;
      // Age check applies even before the server list arrives (or if that request hangs).
      const placedAt = new Date(order?.createdAt || order?.orderDate || order?.date || 0).getTime();
      return Number.isFinite(placedAt) && fetchedAt - placedAt < LOCAL_GRACE_MS;
    });

    return [...apiOrders, ...localOrders].filter((order) => {
      const key = getOrderKey(order);
      if (!key || seen.has(key)) {
        return false;
      }
      if (invalidOrderIds.has(key)) {
        return false;
      }
      // After first API sync, ignore stale local Mongo-like ids that are absent server-side.
      // This prevents repeated verification calls for already-deleted orders.
      if (
        hasFetchedApi &&
        isMongoObjectId(key) &&
        !serverKeys.has(String(key))
      ) {
        return false;
      }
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
    const key = String(getOrderKey(activeOrder) || "");
    activeOrderKeyRef.current = key;
    activeOrderSnapshotRef.current = activeOrder;
  }, [activeOrder]);

  useEffect(() => {
    const handleOrderStatusNotification = async (event) => {
      const detail = event?.detail || {};
      const incomingKey = String(detail?.orderMongoId || detail?.orderId || "").trim();
      const currentKey = activeOrderKeyRef.current;
      if (!incomingKey) return;
      if (incomingKey !== currentKey) {
        await fetchOrders(); // another order of this customer, maybe placed on another device
        if (isRefusedOrder(detail)) setShownKey(incomingKey);
        return;
      }

      applyOverride(patchOrderFromSocketPayload(activeOrderSnapshotRef.current || {}, detail));

      const needsRefetch = socketPayloadNeedsRefetch(detail, detail?.orderStatus);
      const now = Date.now();
      if (!needsRefetch) return;
      if (!socketPayloadHasNewRider(detail) && now - lastRefreshRef.current < 30000) return;
      lastRefreshRef.current = now;

      try {
        const response = await orderAPI.getOrderDetails(incomingKey, { force: true });
        const fresh = response?.data?.data?.order || response?.data?.order || response?.data?.data || null;
        if (fresh) applyOverride(fresh);
      } catch (error) {
        if (error?.response?.status === 404 || error?.response?.status === 400) {
          setInvalidOrderIds((prev) => {
            const next = new Set(prev);
            next.add(incomingKey);
            return next;
          });
        }
      }
    };

    const handleOrderPlaced = () => {
      fetchOrders();
    };

    window.addEventListener("orderStatusNotification", handleOrderStatusNotification);
    window.addEventListener("order-placed", handleOrderPlaced);

    return () => {
      window.removeEventListener("orderStatusNotification", handleOrderStatusNotification);
      window.removeEventListener("order-placed", handleOrderPlaced);
    };
  }, [applyOverride, fetchOrders]);

  useEffect(() => {
    if (!activeOrder) {
      setTimeRemaining((prev) => (prev !== null ? null : prev));
      return;
    }

    const tick = () => {
      const next = getTimeRemaining(activeOrder);
      setTimeRemaining((prev) => (prev === next ? prev : next));
    };

    tick();
    const interval = setInterval(tick, 60000);

    return () => clearInterval(interval);
  }, [activeOrder]);

  // Before showing an order that the server list didn't confirm (a local copy, or the list
  // request is slow/failed), ask the server for that one order. Terminal or unknown -> hide.
  const verifiedKeysRef = useRef(new Map()); // key -> last check time
  useEffect(() => {
    const key = String(getOrderKey(activeOrder) || "");
    if (!key || invalidOrderIds.has(key)) return;
    const idsOf = (o) => [o?.id, o?._id, o?.orderId, o?.orderMongoId].map((v) => String(v || "")).filter(Boolean);
    const activeIds = idsOf(activeOrder);
    const confirmedByList = apiOrders.some((o) => idsOf(o).some((id) => activeIds.includes(id)));
    if (confirmedByList) return;

    const lastCheck = verifiedKeysRef.current.get(key) || 0;
    if (Date.now() - lastCheck < 20000) return;
    verifiedKeysRef.current.set(key, Date.now());

    const markInvalid = () =>
      setInvalidOrderIds((prev) => {
        const next = new Set(prev);
        activeIds.forEach((id) => next.add(id));
        next.add(key);
        return next;
      });

    (async () => {
      // A local copy may carry a client-only id ("ORD-..."): try the server ids first.
      const candidates = [activeOrder?.orderMongoId, activeOrder?._id, activeOrder?.orderId, key]
        .map((v) => String(v || ""))
        .filter((v, i, arr) => v && arr.indexOf(v) === i && !/^ORD-/.test(v));
      if (!candidates.length) { markInvalid(); return; }
      for (const id of candidates) {
        try {
          const response = await orderAPI.getOrderDetails(id);
          const fresh = response?.data?.data?.order || response?.data?.order || response?.data?.data || null;
          if (!fresh) continue;
          if (!isActiveOrder(fresh)) markInvalid();
          else applyOverride(fresh);
          return;
        } catch (error) {
          const status = error?.response?.status;
          if (status === 404 || status === 400) continue;
          return; // network/server hiccup: keep showing, re-check later
        }
      }
      markInvalid();
    })();
  }, [activeOrder, apiOrders, applyOverride, invalidOrderIds]);

  // Coming back to the tab or online again: refresh the order list so a delivered/cancelled order disappears.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchOrders();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [fetchOrders]);

  // Only show what the server has confirmed: an order present in the server list, or one the
  // server returned as still active when asked directly (activeOrderOverride). A copy saved in the
  // browser is never shown on its own, so a reload can't flash a stale "Preparing your order"
  // for an order that was delivered while the list was still loading.
  const currentOrderKey = getOrderKey(cardOrder);
  const isConfirmed =
    hasFetchedApi &&
    (overrideKey === currentOrderKey ||
      apiOrders.some((o) => [o?.id, o?._id, o?.orderId, o?.orderMongoId].some((v) => v && String(v) === String(currentOrderKey))));
  if (!cardOrder || !isConfirmed || dismissedKey === currentOrderKey) {
    return null;
  }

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
    navigate(`/food/user/orders/${currentOrderKey}`);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className={`fixed ${hasBottomNav ? "bottom-20" : "bottom-6"} md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-[400px] z-[9999]`}
      >
        <div
          onClick={openOrder}
          className="relative bg-white/95 backdrop-blur-xl rounded-[20px] p-4 shadow-[0_8px_30px_rgba(235,89,14,0.15)] border border-orange-100/60 overflow-visible cursor-pointer group"
        >
          {/* Subtle gradient background mesh */}
          <div className="absolute inset-0 bg-gradient-to-r from-orange-50/50 via-white/40 to-white/80 opacity-60 pointer-events-none rounded-[20px]" />
          
          <button 
             onClick={(e) => { e.stopPropagation(); setDismissedKey(currentOrderKey); }}
             className="absolute top-2 right-2 p-1.5 rounded-full bg-orange-50/80 text-orange-400 hover:text-#5E4710 hover:bg-orange-100/80 transition-colors z-20 shadow-sm"
          >
            <X className="w-3.5 h-3.5 pointer-events-none" />
          </button>

          <div className="flex items-center gap-4 relative z-10 w-full">
            {isRefused ? (
              <div className="w-12 h-12 flex items-center justify-center rounded-xl bg-red-50 border border-red-200 shrink-0">
                <CircleX className="w-[26px] h-[26px] text-red-600" />
              </div>
            ) : isWaiting ? (
              <div className="w-12 h-12 flex items-center justify-center rounded-xl bg-orange-50 border border-orange-100 shadow-[0_4px_15px_rgba(235,89,14,0.15)] shrink-0">
                <Clock className="w-[26px] h-[26px] text-primary" />
              </div>
            ) : (
              <CookingAnimation />
            )}

            <div className="flex-1 min-w-0 pr-4">
              <p className="text-gray-900 font-bold text-base md:text-lg truncate tracking-tight">{restaurantName}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <p className={`text-xs md:text-sm truncate ${isRefused ? "text-red-600 font-semibold" : "text-gray-500 font-medium"}`}>{statusText}</p>
                <ChevronRight className="w-3.5 h-3.5 text-primary shrink-0 group-hover:translate-x-1 transition-transform" />
              </div>
              {hasOtherOpen && numberOf(cardOrder) && <p className="mt-0.5 text-[11px] font-medium text-gray-400 truncate">{numberOf(cardOrder)}</p>}
            </div>

            {!isRefused && !isWaiting && (
              <div className="bg-gradient-to-br from-primary to-[#D94E0A] shadow-lg shadow-primary/20 rounded-xl px-4 py-2 shrink-0 flex flex-col items-center justify-center border border-orange-200">
                <p className="text-orange-50 text-[10px] font-bold uppercase tracking-wider opacity-95 leading-tight mb-[2px]">
                  arriving in
                </p>
                <p className="text-white text-base md:text-[17px] font-black leading-tight drop-shadow-sm">
                  {timeRemaining !== null
                    ? `${Math.max(1, timeRemaining)} min`
                    : "--"}
                </p>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

const OrderTrackingCard = memo(OrderTrackingCardInner);
export default OrderTrackingCard;
