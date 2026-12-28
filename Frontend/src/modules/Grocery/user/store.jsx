import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { useAppLocation } from "@food/hooks/useAppLocation"
import { getCurrentUser, isModuleAuthenticated } from "@food/utils/auth"
import { acquireUserSocket, releaseUserSocket } from "@food/utils/userSocketManager"
import { useGrocerySettings, userApi } from "./api"
import DifferentStoreModal from "./DifferentStoreModal"

const StoreContext = createContext(null)
export const useStore = () => useContext(StoreContext)

/** Fired on the window whenever one of the customer's grocery orders changes. */
export const ORDER_EVENT = "grocery:order"

const near = (value) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Math.round(Number(value) * 10000) / 10000 : null)

/** Everything the grocery pages share: settings, delivery place, cart and wishlist. */
export function StoreProvider({ children }) {
  const settings = useGrocerySettings()
  const { effectiveLocation } = useAppLocation()
  const navigate = useNavigate()
  const here = useLocation()
  const signedIn = isModuleAuthenticated("user")

  const lat = near(effectiveLocation?.latitude)
  const lng = near(effectiveLocation?.longitude)
  const place = useMemo(() => (lat === null || lng === null ? null : { lat, lng }), [lat, lng])

  const askLogin = useCallback(() => {
    toast.message("Please log in to continue")
    navigate("/user/auth/login", { state: { from: `${here.pathname}${here.search}` } })
  }, [navigate, here.pathname, here.search])

  /* ---------- cart ---------- */
  const [cart, setCart] = useState(null)
  const [wanted, setWanted] = useState({}) // variant id -> quantity still being saved
  const [storeConflict, setStoreConflict] = useState(null)
  const [conflictSeq, setConflictSeq] = useState(0)
  const [switchingStore, setSwitchingStore] = useState(false)
  const queue = useRef(new Map())
  const saving = useRef(false)
  const cartSeq = useRef(0)

  const activeStore = useMemo(() => {
    if (cart?.store?.sellerId) return { sellerId: String(cart.store.sellerId), shopName: cart.store.shopName || "" }
    const firstShop = cart?.shops?.[0]
    if (firstShop?.sellerId) return { sellerId: String(firstShop.sellerId), shopName: firstShop.shopName || "" }
    return null
  }, [cart])

  const showStoreConflict = useCallback((stores, pendingAction) => {
    setConflictSeq((n) => n + 1)
    setStoreConflict({
      currentStoreId: stores?.currentStoreId || "",
      currentStoreName: stores?.currentStoreName || "another store",
      productStoreId: stores?.productStoreId || "",
      productStoreName: stores?.productStoreName || "",
      pendingAction,
    })
    return true
  }, [])
  const openStoreConflict = useCallback((err, pendingAction) => {
    const data = err?.response?.data
    return data?.code === "DIFFERENT_STORE" && showStoreConflict(data.details, pendingAction)
  }, [showStoreConflict])
  /** A cart holds one shop. Both shops are known here, so ask at once; the server still checks every change. */
  const askBeforeOtherStore = useCallback((seller, pendingAction) => {
    if (!seller?._id || !activeStore || saving.current || activeStore.sellerId === String(seller._id)) return false
    return showStoreConflict({
      currentStoreId: activeStore.sellerId, currentStoreName: activeStore.shopName,
      productStoreId: String(seller._id), productStoreName: seller.shopName,
    }, pendingAction)
  }, [activeStore, showStoreConflict])

  const dismissStoreConflict = useCallback(() => {
    if (switchingStore) return
    setStoreConflict(null)
  }, [switchingStore])

  const reloadCart = useCallback(async () => {
    if (saving.current || queue.current.size) return
    const turn = ++cartSeq.current
    try {
      const data = await userApi.get("/cart")
      if (turn === cartSeq.current && !saving.current && !queue.current.size) setCart(data)
    } catch { /* the cart page shows its own error */ }
  }, [])
  useEffect(() => { if (signedIn) reloadCart(); else setCart(null) }, [signedIn, reloadCart])
  useEffect(() => {
    if (!signedIn) return undefined
    const sync = () => { if (!document.hidden) reloadCart() }
    window.addEventListener("focus", sync)
    return () => window.removeEventListener("focus", sync)
  }, [signedIn, reloadCart])

  /** Sends changes one after the other. Quick taps on one product become a single request. */
  const save = useCallback(async () => {
    if (saving.current) return
    saving.current = true
    const turn = ++cartSeq.current
    let latest = null
    while (queue.current.size) {
      const [variantId, row] = queue.current.entries().next().value
      queue.current.delete(variantId)
      try {
        latest = await userApi.put("/cart/items", row)
      } catch (err) {
        if (!openStoreConflict(err, { type: "item", row })) toast.error(err.message)
        latest = await userApi.get("/cart").catch(() => null)
      }
    }
    if (latest && turn === cartSeq.current) setCart(latest)
    setWanted({})
    saving.current = false
  }, [openStoreConflict])

  const confirmChangeStore = useCallback(async () => {
    if (!storeConflict || switchingStore) return
    const { pendingAction, productStoreName } = storeConflict
    const turn = ++cartSeq.current
    setSwitchingStore(true)
    try {
      await userApi.del("/cart")
      if (pendingAction?.type === "item") {
        const nextCart = await userApi.put("/cart/items", pendingAction.row)
        if (turn === cartSeq.current) setCart(nextCart)
        toast.success(productStoreName ? `Switched to ${productStoreName}` : "Store changed")
      } else if (typeof pendingAction?.run === "function") {
        setStoreConflict(null)
        await pendingAction.run()
      } else {
        const nextCart = await userApi.get("/cart")
        if (turn === cartSeq.current) setCart(nextCart)
      }
      setStoreConflict(null)
    } catch (err) {
      toast.error(err.message)
      const nextCart = await userApi.get("/cart").catch(() => null)
      if (nextCart && turn === cartSeq.current) setCart(nextCart)
    } finally {
      setSwitchingStore(false)
    }
  }, [storeConflict, switchingStore])

  const quantities = useMemo(() => {
    const rows = [...(cart?.shops || []).flatMap((shop) => shop.items), ...(cart?.issues || [])]
    return { ...Object.fromEntries(rows.map((row) => [row.variantId, row.quantity])), ...wanted }
  }, [cart, wanted])

  const setQuantity = useCallback((productId, variantId, quantity, seller) => {
    if (!signedIn) { askLogin(); return }
    const row = { productId, variantId, quantity }
    if (quantity > 0 && askBeforeOtherStore(seller, { type: "item", row })) return
    queue.current.set(variantId, row)
    setWanted((now) => ({ ...now, [variantId]: quantity }))
    save()
  }, [signedIn, askLogin, askBeforeOtherStore, save])

  // A coupon tapped on the home page waits here for the cart.
  const [coupon, setCoupon] = useState("")

  /* ---------- wishlist ---------- */
  const [wishlist, setWishlist] = useState(() => new Set())
  useEffect(() => {
    if (!signedIn) return
    userApi.get("/wishlist").then((data) => setWishlist(new Set(data.productIds))).catch(() => {})
  }, [signedIn])
  const toggleWish = useCallback(async (productId) => {
    if (!signedIn) { askLogin(); return }
    const flip = () => setWishlist((now) => {
      const next = new Set(now)
      if (!next.delete(productId)) next.add(productId)
      return next
    })
    const adding = !wishlist.has(productId)
    flip()
    try {
      await (adding ? userApi.put(`/wishlist/${productId}`) : userApi.del(`/wishlist/${productId}`))
    } catch (err) {
      flip()
      toast.error(err.message)
    }
  }, [signedIn, askLogin, wishlist])

  /* ---------- live order updates ---------- */
  const userId = signedIn ? String(getCurrentUser("user")?._id || getCurrentUser("user")?.id || "") : ""
  const go = useRef(navigate)
  useEffect(() => { go.current = navigate })
  useEffect(() => {
    const socket = userId ? acquireUserSocket(userId) : null
    if (!socket) return undefined
    const changed = (data) => window.dispatchEvent(new CustomEvent(ORDER_EVENT, { detail: data }))
    const tell = (data) => {
      changed(data)
      // The page after checkout says "order placed" itself, and the order page is already open.
      if (data.status === "placed" || (data.orderId && window.location.pathname.includes(data.orderId))) return
      toast.message(data.title, {
        id: `grocery-${data.orderId || data.type}`, description: data.body, duration: 6000,
        ...(data.orderId ? { action: { label: "View", onClick: () => go.current(`/grocery/orders/${data.orderId}`) } } : {}),
      })
    }
    const heard = ["grocery_order_update", "grocery_wallet", "grocery_ticket"]
    heard.forEach((name) => socket.on(name, tell))
    socket.on("grocery_tracking", changed)
    return () => {
      heard.forEach((name) => socket.off(name, tell))
      socket.off("grocery_tracking", changed)
      releaseUserSocket()
    }
  }, [userId])

  const itemCount = Object.values(quantities).reduce((sum, n) => sum + n, 0)
  const value = {
    settings, place, signedIn, askLogin,
    cart, setCart, reloadCart, activeStore, openStoreConflict, askBeforeOtherStore, conflictSeq,
    quantities, setQuantity, itemCount, savingCart: Object.keys(wanted).length > 0,
    wishlist, toggleWish, coupon, setCoupon,
  }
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
  )
}
