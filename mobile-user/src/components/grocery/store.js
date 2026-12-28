// Everything the grocery screens share: settings, delivery place, cart, wishlist and live order
// updates (web: Grocery/user/store.jsx). Mounted by app/grocery/_layout.js only.
import { router, usePathname } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { groceryUser } from "../../api/grocery";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { subscribeToUserEvents } from "../../lib/socket";
import { toast } from "../ui/Toast";
import DifferentStoreModal from "./DifferentStoreModal";
import { emitOrderEvent } from "./hooks";
import { useGrocerySettings } from "./settings";

const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);

const near = (value) =>
  value !== null && value !== "" && value !== undefined && Number.isFinite(Number(value)) ? Math.round(Number(value) * 10000) / 10000 : null;

export function GroceryStoreProvider({ children }) {
  const settings = useGrocerySettings();
  const { effectiveLocation } = useAppLocation();
  const { isAuthenticated: signedIn, user } = useAuth();
  const pathname = usePathname();
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  const lat = near(effectiveLocation?.latitude);
  const lng = near(effectiveLocation?.longitude);
  const place = useMemo(() => (lat === null || lng === null ? null : { lat, lng }), [lat, lng]);

  const askLogin = useCallback(() => {
    toast("Please log in to continue");
    router.push({ pathname: "/login", params: { from: here.current } });
  }, []);

  /* ---------- cart ---------- */
  const [cart, setCart] = useState(null);
  const [wanted, setWanted] = useState({}); // variant id -> quantity still being saved
  const [storeConflict, setStoreConflict] = useState(null);
  const [conflictSeq, setConflictSeq] = useState(0);
  const [switchingStore, setSwitchingStore] = useState(false);
  const queue = useRef(new Map());
  const saving = useRef(false);
  const cartSeq = useRef(0);

  const activeStore = useMemo(() => {
    if (cart?.store?.sellerId) return { sellerId: String(cart.store.sellerId), shopName: cart.store.shopName || "" };
    const firstShop = cart?.shops?.[0];
    if (firstShop?.sellerId) return { sellerId: String(firstShop.sellerId), shopName: firstShop.shopName || "" };
    return null;
  }, [cart]);

  const showStoreConflict = useCallback((stores, pendingAction) => {
    setConflictSeq((n) => n + 1);
    setStoreConflict({
      currentStoreId: stores?.currentStoreId || "",
      currentStoreName: stores?.currentStoreName || "another store",
      productStoreId: stores?.productStoreId || "",
      productStoreName: stores?.productStoreName || "",
      pendingAction,
    });
    return true;
  }, []);
  const openStoreConflict = useCallback(
    (err, pendingAction) => err?.data?.code === "DIFFERENT_STORE" && showStoreConflict(err.data.details, pendingAction),
    [showStoreConflict],
  );
  /** A cart holds one shop. Both shops are known here, so ask at once; the server still checks every change. */
  const askBeforeOtherStore = useCallback(
    (seller, pendingAction) => {
      if (!seller?._id || !activeStore || saving.current || activeStore.sellerId === String(seller._id)) return false;
      return showStoreConflict(
        {
          currentStoreId: activeStore.sellerId,
          currentStoreName: activeStore.shopName,
          productStoreId: String(seller._id),
          productStoreName: seller.shopName,
        },
        pendingAction,
      );
    },
    [activeStore, showStoreConflict],
  );

  const dismissStoreConflict = useCallback(() => {
    if (switchingStore) return;
    setStoreConflict(null);
  }, [switchingStore]);

  const reloadCart = useCallback(async () => {
    if (saving.current || queue.current.size) return;
    const turn = ++cartSeq.current;
    try {
      const data = await groceryUser.get("/cart");
      if (turn === cartSeq.current && !saving.current && !queue.current.size) setCart(data);
    } catch {
      // the cart screen shows its own error
    }
  }, []);
  useEffect(() => {
    if (signedIn) reloadCart();
    else setCart(null);
  }, [signedIn, reloadCart]);
  useEffect(() => {
    if (!signedIn) return undefined;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") reloadCart();
    });
    return () => sub.remove();
  }, [signedIn, reloadCart]);

  /** Sends changes one after the other. Quick taps on one product become a single request. */
  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    const turn = ++cartSeq.current;
    let latest = null;
    while (queue.current.size) {
      const [variantId, row] = queue.current.entries().next().value;
      queue.current.delete(variantId);
      try {
        latest = await groceryUser.put("/cart/items", row);
      } catch (err) {
        if (!openStoreConflict(err, { type: "item", row })) toast.error(err.message);
        latest = await groceryUser.get("/cart").catch(() => null);
      }
    }
    if (latest && turn === cartSeq.current) setCart(latest);
    setWanted({});
    saving.current = false;
  }, [openStoreConflict]);

  const confirmChangeStore = useCallback(async () => {
    if (!storeConflict || switchingStore) return;
    const { pendingAction, productStoreName } = storeConflict;
    const turn = ++cartSeq.current;
    setSwitchingStore(true);
    try {
      await groceryUser.del("/cart");
      if (pendingAction?.type === "item") {
        const nextCart = await groceryUser.put("/cart/items", pendingAction.row);
        if (turn === cartSeq.current) setCart(nextCart);
        toast.success(productStoreName ? `Switched to ${productStoreName}` : "Store changed");
      } else if (typeof pendingAction?.run === "function") {
        setStoreConflict(null);
        await pendingAction.run();
      } else {
        const nextCart = await groceryUser.get("/cart");
        if (turn === cartSeq.current) setCart(nextCart);
      }
      setStoreConflict(null);
    } catch (err) {
      toast.error(err.message);
      const nextCart = await groceryUser.get("/cart").catch(() => null);
      if (nextCart && turn === cartSeq.current) setCart(nextCart);
    } finally {
      setSwitchingStore(false);
    }
  }, [storeConflict, switchingStore]);

  const quantities = useMemo(() => {
    const rows = [...(cart?.shops || []).flatMap((shop) => shop.items), ...(cart?.issues || [])];
    return { ...Object.fromEntries(rows.map((row) => [row.variantId, row.quantity])), ...wanted };
  }, [cart, wanted]);

  const setQuantity = useCallback(
    (productId, variantId, quantity, seller) => {
      if (!signedIn) {
        askLogin();
        return;
      }
      const row = { productId, variantId, quantity };
      if (quantity > 0 && askBeforeOtherStore(seller, { type: "item", row })) return;
      queue.current.set(variantId, row);
      setWanted((now) => ({ ...now, [variantId]: quantity }));
      save();
    },
    [signedIn, askLogin, askBeforeOtherStore, save],
  );

  // A coupon tapped on the home screen waits here for the cart.
  const [coupon, setCoupon] = useState("");

  /* ---------- wishlist ---------- */
  const [wishlist, setWishlist] = useState(() => new Set());
  useEffect(() => {
    if (!signedIn) {
      setWishlist(new Set());
      return;
    }
    groceryUser
      .get("/wishlist")
      .then((data) => setWishlist(new Set(data.productIds)))
      .catch(() => {});
  }, [signedIn]);
  const toggleWish = useCallback(
    async (productId) => {
      if (!signedIn) {
        askLogin();
        return;
      }
      const flip = () =>
        setWishlist((now) => {
          const next = new Set(now);
          if (!next.delete(productId)) next.add(productId);
          return next;
        });
      const adding = !wishlist.has(productId);
      flip();
      try {
        await (adding ? groceryUser.put(`/wishlist/${productId}`) : groceryUser.del(`/wishlist/${productId}`));
      } catch (err) {
        flip();
        toast.error(err.message);
      }
    },
    [signedIn, askLogin, wishlist],
  );

  /* ---------- live order updates ---------- */
  const userId = signedIn ? String(user?._id || user?.id || "") : "";
  useEffect(() => {
    if (!userId) return undefined;
    const tell = (data) => {
      emitOrderEvent(data);
      // The screen after checkout says "order placed" itself, and an open order screen updates itself.
      if (!data || data.status === "placed" || (data.orderId && here.current.includes(data.orderId))) return;
      toast(data.title, { id: `grocery-${data.orderId || data.type}`, description: data.body, duration: 6000 });
    };
    return subscribeToUserEvents({
      grocery_order_update: tell,
      grocery_wallet: tell,
      grocery_ticket: tell,
      grocery_tracking: emitOrderEvent,
    });
  }, [userId]);

  const itemCount = Object.values(quantities).reduce((sum, n) => sum + n, 0);
  const value = {
    settings,
    place,
    signedIn,
    askLogin,
    cart,
    setCart,
    reloadCart,
    activeStore,
    openStoreConflict,
    askBeforeOtherStore,
    conflictSeq,
    quantities,
    setQuantity,
    itemCount,
    savingCart: Object.keys(wanted).length > 0,
    wishlist,
    toggleWish,
    coupon,
    setCoupon,
  };
  return (
    <StoreContext.Provider value={value}>
      {children}
      <DifferentStoreModal
        conflict={storeConflict}
        busy={switchingStore}
        onContinue={dismissStoreConflict}
        onConfirm={confirmChangeStore}
      />
    </StoreContext.Provider>
  );
}
