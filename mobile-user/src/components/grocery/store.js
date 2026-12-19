// Everything the grocery screens share: settings, delivery place, cart, wishlist and live order
// updates (web: Grocery/user/store.jsx). Mounted by app/grocery/_layout.js only.
import { router, usePathname } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { groceryUser } from "../../api/grocery";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { subscribeToUserEvents } from "../../lib/socket";
import { toast } from "../ui/Toast";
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
  const queue = useRef(new Map());
  const saving = useRef(false);

  const reloadCart = useCallback(async () => {
    try {
      setCart(await groceryUser.get("/cart"));
    } catch {
      // the cart screen shows its own error
    }
  }, []);
  useEffect(() => {
    if (signedIn) reloadCart();
    else setCart(null);
  }, [signedIn, reloadCart]);

  /** Sends changes one after the other. Quick taps on one product become a single request. */
  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    let latest = null;
    while (queue.current.size) {
      const [variantId, row] = queue.current.entries().next().value;
      queue.current.delete(variantId);
      try {
        latest = await groceryUser.put("/cart/items", row);
      } catch (err) {
        toast.error(err.message);
        latest = await groceryUser.get("/cart").catch(() => null);
      }
    }
    if (latest) setCart(latest);
    setWanted({});
    saving.current = false;
  }, []);

  const quantities = useMemo(() => {
    const rows = [...(cart?.shops || []).flatMap((shop) => shop.items), ...(cart?.issues || [])];
    return { ...Object.fromEntries(rows.map((row) => [row.variantId, row.quantity])), ...wanted };
  }, [cart, wanted]);

  const setQuantity = useCallback(
    (productId, variantId, quantity) => {
      if (!signedIn) {
        askLogin();
        return;
      }
      queue.current.set(variantId, { productId, variantId, quantity });
      setWanted((now) => ({ ...now, [variantId]: quantity }));
      save();
    },
    [signedIn, askLogin, save],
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
    quantities,
    setQuantity,
    itemCount,
    savingCart: Object.keys(wanted).length > 0,
    wishlist,
    toggleWish,
    coupon,
    setCoupon,
  };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
