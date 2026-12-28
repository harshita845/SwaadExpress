import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Banknote, Check, CreditCard, MapPin, Plus, Store, Tag, TriangleAlert, Wallet, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@food/utils/utils"
import { useProfile } from "@food/context/ProfileContext"
import { useAppLocation } from "@food/hooks/useAppLocation"
import { offerText } from "../../shared/banner"
import { useAction, useQuery } from "../../shared/hooks"
import { formatDate, money } from "../../shared/format"
import { addressId, addressText, fromEffectiveLocation, pointOf, sameSpot, toDelivery } from "../address"
import { userApi } from "../api"
import { Bill } from "../Bill"
import { Screen } from "../Layout"
import { newKey, openPayment } from "../payment"
import { useStore } from "../store"
import { Button, CARD, Empty, GOLD_TEXT, INPUT, Loaded, Picture, Price, Sheet, SOFT_TEXT, Stepper } from "../ui"

const TIPS = [10, 20, 30, 50]
const Box = ({ title, icon: Icon, action, children, className }) => (
  <section className={cn(CARD, "p-3 sm:p-4", className)}>
    {title && <div className="mb-2 sm:mb-3 flex items-center justify-between gap-2.5"><h2 className="flex items-center gap-1.5 sm:gap-2 text-sm sm:text-base font-bold sm:font-extrabold">{Icon && <Icon className={cn("h-4 w-4 sm:h-5 sm:w-5 shrink-0", GOLD_TEXT)} />}{title}</h2>{action}</div>}
    {children}
  </section>
)
const LinkButton = (props) => <button type="button" {...props} className={cn("shrink-0 text-xs sm:text-sm font-bold", GOLD_TEXT, props.className)} />

function Row({ item, problem }) {
  const { quantities, setQuantity } = useStore()
  const quantity = quantities[item.variantId] ?? 0
  const set = (n) => setQuantity(item.productId, item.variantId, n)
  if (!quantity) return null
  return (
    <li className="flex items-center gap-2.5 sm:gap-3 py-2.5 sm:py-3 first:pt-0 last:pb-0">
      <Picture src={item.image} alt="" className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-xl bg-white" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[13px] sm:text-base font-semibold leading-snug">{item.name}</p>
        {item.variantName && <p className={cn("text-xs sm:text-sm", SOFT_TEXT)}>{item.variantName}</p>}
        {problem ? <p className="mt-0.5 text-xs sm:text-sm font-semibold text-red-600 first-letter:uppercase dark:text-red-400">{problem}</p> : <Price price={item.price} mrp={item.mrp} />}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {problem && !item.maxQuantity
          ? <LinkButton onClick={() => set(0)}>Remove</LinkButton>
          : <Stepper compact label={item.name} quantity={quantity} max={item.maxQuantity} onChange={set} />}
        {!problem && <span className="text-[13px] sm:text-base font-bold tabular-nums">{money(item.lineTotal)}</span>}
        {problem && item.maxQuantity > 0 && item.maxQuantity < quantity && <LinkButton onClick={() => set(item.maxQuantity)}>Take {item.maxQuantity}</LinkButton>}
      </div>
    </li>
  )
}

function AddressSheet({ addresses, selected, onPick, onClose }) {
  return (
    <Sheet title="Deliver to" onClose={onClose}>
      <ul className="space-y-3">
        {addresses.map((a) => {
          const id = addressId(a)
          return (
            <li key={id}>
              <button type="button" onClick={() => onPick(id)} aria-pressed={id === selected} className={cn(CARD, "flex w-full items-start gap-3 p-4 text-left", id === selected && "!border-[#D4AF37]")}>
                <MapPin className={cn("mt-0.5 h-5 w-5 shrink-0", GOLD_TEXT)} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{a.label}</span><span className={cn("block text-xs", SOFT_TEXT)}>{addressText(a)}</span></span>
                {id === selected && <Check className={cn("h-5 w-5", GOLD_TEXT)} />}
              </button>
            </li>
          )
        })}
      </ul>
      <Button as={Link} to="/grocery/address" state={{ backTo: "/grocery/cart" }} tone="line" className="mt-4 w-full"><Plus className="h-4 w-4" />Add a new address</Button>
    </Sheet>
  )
}

const couponWorth = (c) => offerText(c, money)

const couponStub = (c) => (c.type === "free_delivery" ? ["FREE", "DELIVERY"] : c.type === "percent" ? [`${c.value}%`, "OFF"] : [money(c.value), "OFF"])

function CouponSheet({ onPick, onClose }) {
  const [code, setCode] = useState("")
  const query = useQuery(() => userApi.get("/coupons"))
  return (
    <Sheet title="Coupons" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) onPick(code.trim().toUpperCase()) }} className="mb-4 flex gap-2">
        <input name="coupon" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter a coupon code" aria-label="Coupon code" maxLength={30} className={cn(INPUT, "uppercase placeholder:normal-case !py-2.5 text-sm")} />
        <Button type="submit" className="!py-2.5" disabled={!code.trim()}>Apply</Button>
      </form>
      <Loaded query={query}>
        {(coupons) => (coupons.length ? (
          <ul className="space-y-2.5">
            {coupons.map((c) => {
              const [top, bottom] = couponStub(c)
              return (
                <li key={c.code}>
                  <button
                    type="button"
                    onClick={() => onPick(c.code)}
                    className={cn(CARD, "group relative flex w-full items-stretch overflow-hidden text-left transition hover:border-[#D4AF37] active:scale-[0.98]")}
                  >
                    <span aria-hidden className="pointer-events-none absolute -top-2 left-[64px] z-10 h-4 w-4 rounded-full border border-[#ECE5D3] bg-white dark:border-[#2A2418] dark:bg-[#151310]" />
                    <span aria-hidden className="pointer-events-none absolute -bottom-2 left-[64px] z-10 h-4 w-4 rounded-full border border-[#ECE5D3] bg-white dark:border-[#2A2418] dark:bg-[#151310]" />
                    <span className="flex w-[72px] shrink-0 flex-col items-center justify-center bg-gold-gradient px-1.5 py-3 text-center text-[#17130B]">
                      <span className="text-sm font-black leading-none">{top}</span>
                      <span className="mt-1 text-[9px] font-extrabold tracking-widest opacity-80">{bottom}</span>
                    </span>
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2 border-l-2 border-dashed border-[#E6D6A6] p-3 dark:border-[#3A3222]">
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-extrabold text-gray-900 dark:text-white">{c.title || couponWorth(c)}</span>
                        <span className={cn("mt-0.5 block text-[11px] leading-snug", SOFT_TEXT)}>{[c.title && couponWorth(c), c.minOrder > 0 && `on orders above ${money(c.minOrder)}`, `until ${formatDate(c.endsAt)}`].filter(Boolean).join(", ")}</span>
                        <span className={cn("mt-1.5 inline-block rounded border border-dashed border-[#B8902A]/60 bg-[#FBF7EB] px-2 py-0.5 text-[11px] font-extrabold tracking-wider dark:bg-[#8C6914]/20", GOLD_TEXT)}>{c.code}</span>
                      </span>
                      <span className={cn("shrink-0 rounded-lg bg-[#F6EDCF] px-2.5 py-1.5 text-xs font-extrabold dark:bg-[#8C6914]/25", GOLD_TEXT)}>Apply</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : <p className={cn("py-6 text-center text-sm", SOFT_TEXT)}>No coupons right now.</p>)}
      </Loaded>
    </Sheet>
  )
}

const Choice = ({ icon: Icon, title, note, on, disabled, onPick }) => (
  <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onPick} className={cn("flex w-full items-center gap-2.5 sm:gap-3 rounded-xl border p-2.5 sm:p-3.5 text-left disabled:opacity-45", on ? "border-[#B8902A] bg-[#FBF7EB] dark:bg-[#8C6914]/20" : "border-[#ECE5D3] dark:border-[#2A2418]")}>
    <Icon className={cn("h-4 w-4 sm:h-5 sm:w-5 shrink-0", GOLD_TEXT)} />
    <span className="min-w-0 flex-1"><span className="block text-[13px] sm:text-base font-bold">{title}</span>{note && <span className={cn("block text-xs sm:text-sm", SOFT_TEXT)}>{note}</span>}</span>
    <span className={cn("h-4 w-4 shrink-0 rounded-full border-2", on ? "border-[5px] border-[#B8902A]" : "border-gray-300 dark:border-gray-600")} />
  </button>
)

export default function Cart() {
  const { settings, cart, reloadCart, savingCart, itemCount, quantities, coupon: couponCode, setCoupon: setCouponCode } = useStore()
  const { addresses, userProfile } = useProfile()
  const { effectiveLocation, setSavedLocation } = useAppLocation()
  const navigate = useNavigate()
  const { busy, run } = useAction()

  const [chosenId, setChosenId] = useState(() => localStorage.getItem("grocery_addr") || "")
  const [sheet, setSheet] = useState("")
  const [tip, setTip] = useState(0)
  const [useWallet, setUseWallet] = useState(false)
  const [method, setMethod] = useState(() => localStorage.getItem("grocery_pay") || "")
  const [instructions, setInstructions] = useState("")

  useEffect(() => { reloadCart() }, [reloadCart])

  const usable = addresses.filter(pointOf)
  const activeLoc = fromEffectiveLocation(effectiveLocation)
  const activePoint = pointOf(activeLoc)
  const matchedSaved = activePoint ? usable.find((a) => sameSpot(pointOf(a), activePoint)) : null
  const pickedSaved = chosenId ? usable.find((a) => addressId(a) === chosenId) : null
  const address = (pickedSaved && (!activePoint || sameSpot(pointOf(pickedSaved), activePoint)))
    ? pickedSaved
    : matchedSaved || activeLoc || pickedSaved || usable.find((a) => a.isDefault) || usable[0] || null
  const point = pointOf(address)

  const selectAddress = (id) => {
    setChosenId(id)
    localStorage.setItem("grocery_addr", id)
    const found = usable.find((a) => addressId(a) === id)
    const pt = pointOf(found)
    if (found && pt && setSavedLocation) {
      const line = addressText(found)
      setSavedLocation({
        latitude: pt.lat,
        longitude: pt.lng,
        address: line,
        formattedAddress: line,
        city: found.city || "",
        state: found.state || "",
        pincode: found.zipCode || "",
        area: found.label || found.city || "Saved address",
        mainTitle: found.label || found.city || "Saved address",
      })
    }
    closeSheet()
  }
  const contents = JSON.stringify((cart?.shops || []).flatMap((s) => s.items).concat(cart?.issues || []).map((i) => [i.variantId, i.quantity]))

  const quoteQuery = useQuery(
    () => (contents === "[]" ? Promise.resolve(null) : userApi.post("/cart/quote", { address: point, couponCode, tip, useWallet })),
    [contents, point?.lat, point?.lng, couponCode, tip, useWallet],
  )
  const quote = quoteQuery.data
  const fresh = quote && !quoteQuery.loading && !savingCart

  useEffect(() => {
    if (!quote?.couponError) return
    toast.error(quote.couponError)
    setCouponCode("")
  }, [quote?.couponError, setCouponCode])

  const payable = quote?.totals.payable ?? 0
  const covered = useWallet && payable === 0 && quote?.totals.total > 0
  const codTooBig = settings?.maxCodOrder > 0 && payable > settings.maxCodOrder
  const options = [
    settings?.onlineEnabled && { key: "online", icon: CreditCard, title: "Pay online", note: "UPI, cards and net banking" },
    settings?.codEnabled && { key: "cod", icon: Banknote, title: "Cash on delivery", note: codTooBig ? `Available up to ${money(settings.maxCodOrder)}` : "Pay the rider in cash", disabled: codTooBig },
  ].filter(Boolean)
  const picked = options.find((o) => o.key === method && !o.disabled)?.key || options.find((o) => !o.disabled)?.key || ""
  const choose = (key) => { setMethod(key); localStorage.setItem("grocery_pay", key) }

  const attempt = useRef("")
  const pay = () => run(async () => {
    attempt.current ||= newKey()
    let checkout
    try {
      checkout = await userApi.post("/checkout", {
        idempotencyKey: attempt.current, address: toDelivery(address, userProfile), paymentMethod: covered ? "wallet" : picked,
        useWallet, couponCode: quote.coupon ? couponCode : "", tip, instructions, expectedTotal: quote.totals.total,
      })
    } catch (err) {
      // No answer at all means the order may exist: the same key is used again to find out.
      if (err.response) attempt.current = ""
      quoteQuery.reload()
      throw err
    }
    attempt.current = ""
    const statusPage = `/grocery/checkout/${checkout.checkoutId}`
    if (!checkout.razorpay) { setCouponCode(""); navigate(statusPage, { replace: true }); return }

    let payment
    try {
      payment = await openPayment(checkout)
    } catch (err) {
      await userApi.post(`/checkout/${checkout.checkoutId}/abandon`).catch(() => {})
      throw err
    }
    if (payment) {
      setCouponCode("")
      // If this fails the status page keeps asking the server, which checks with the bank.
      await userApi.post(`/checkout/${checkout.checkoutId}/confirm`, payment).catch(() => {})
      navigate(statusPage, { replace: true })
      return
    }
    const left = await userApi.post(`/checkout/${checkout.checkoutId}/abandon`).catch(() => null)
    if (left?.paymentStatus === "paid") { navigate(statusPage, { replace: true }); return }
    quoteQuery.reload()
    throw new Error("The payment was not completed. Your cart is still here.")
  })

  const closeSheet = useCallback(() => setSheet(""), [])

  if (cart && !itemCount) {
    return <Screen title="Cart" back="/grocery"><Empty title="Your cart is empty" text="Add something from the shops near you."><Button as={Link} to="/grocery">Start shopping</Button></Empty></Screen>
  }

  const hasQty = (item) => (quantities[item.variantId] ?? 0) > 0

  return (
    <Screen title="Cart" subtitle={settings?.etaLabel && `Delivery in ${settings.etaLabel}`} back="/grocery">
      <Loaded query={contents === "[]" ? { ...quoteQuery, loading: true } : quoteQuery}>
        {({ shops, issues, totals, coupon, walletBalance, minOrderValue, belowMinimum }) => {
          const visibleIssues = issues.filter(hasQty)
          const visibleShops = shops.filter((shop) => shop.items.some(hasQty))
          return (
          <div className="grid items-start gap-2.5 sm:gap-4 pb-28 lg:grid-cols-[1fr_380px] lg:gap-6 lg:pb-0">
            <div className="space-y-2.5 sm:space-y-4">
              {visibleIssues.length > 0 && (
                <Box title="Please fix these first" icon={TriangleAlert} className="!border-red-300 dark:!border-red-900">
                  <ul className="divide-y divide-[#F0EADB] dark:divide-[#2A2418]">{visibleIssues.map((i) => <Row key={i.variantId} item={i} problem={i.problem} />)}</ul>
                </Box>
              )}
              {visibleShops.map((shop) => (
                <Box key={shop.sellerId} title={shop.shopName} icon={Store} action={<span className={cn("text-xs sm:text-sm", SOFT_TEXT)}>{address ? `${shop.distanceKm} km` : ""}</span>}>
                  <ul className="divide-y divide-[#F0EADB] dark:divide-[#2A2418]">{shop.items.map((i) => <Row key={i.variantId} item={i} />)}</ul>
                </Box>
              ))}
              {visibleShops.length > 1 && <p className={cn("px-1 text-xs sm:text-sm", SOFT_TEXT)}>Your items come from {visibleShops.length} shops, so they arrive as {visibleShops.length} deliveries.</p>}
              <Box title="Note for the rider"><input name="instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={500} placeholder="For example: ring the bell, second floor" aria-label="Note for the rider" className={cn(INPUT, "!py-2.5 !text-sm sm:!py-3 sm:!text-base")} /></Box>
              <Box title="Tip your rider">
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {TIPS.map((t) => <button key={t} type="button" aria-pressed={tip === t} onClick={() => setTip(tip === t ? 0 : t)} className={cn("rounded-full border px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold", tip === t ? "border-transparent bg-gold-gradient text-[#17130B]" : "border-[#ECE5D3] dark:border-[#2A2418]")}>{money(t)}</button>)}
                </div>
                <p className={cn("mt-1.5 sm:mt-2 text-xs sm:text-sm", SOFT_TEXT)}>The whole tip goes to the rider.</p>
              </Box>
            </div>

            <div className="space-y-2.5 sm:space-y-4 lg:sticky lg:top-24">
              <Box title="Deliver to" icon={MapPin} action={address && <LinkButton onClick={() => setSheet("address")}>Change</LinkButton>}>
                {address
                  ? <p className="text-[13px] sm:text-base"><span className="font-bold">{address.label}</span><span className={cn("block text-xs sm:text-sm leading-snug mt-0.5", SOFT_TEXT)}>{addressText(address)}</span></p>
                  : <Button as={Link} to="/grocery/address" state={{ backTo: "/grocery/cart" }} tone="quiet" className="w-full !py-2.5 text-xs sm:text-sm"><Plus className="h-4 w-4" />Add a delivery address</Button>}
              </Box>
              <Box>
                {coupon ? (
                  <div className="flex items-center justify-between gap-2.5"><p className="flex items-center gap-1.5 sm:gap-2 text-[13px] sm:text-base font-bold"><Tag className="h-4 w-4 sm:h-[18px] sm:w-[18px] text-[#067647] dark:text-[#48c479]" />{coupon.code}<span className="font-semibold text-[#067647] dark:text-[#48c479]">{money(coupon.discount)} off</span></p><button type="button" aria-label="Remove coupon" onClick={() => setCouponCode("")}><X className="h-4 w-4 text-gray-400" /></button></div>
                ) : <button type="button" onClick={() => setSheet("coupon")} className="flex w-full items-center justify-between text-[13px] sm:text-base font-bold"><span className="flex items-center gap-1.5 sm:gap-2"><Tag className={cn("h-4 w-4 sm:h-5 sm:w-5", GOLD_TEXT)} />Apply a coupon</span><span className={cn("text-xs sm:text-sm", GOLD_TEXT)}>See all</span></button>}
              </Box>
              <Box title="Bill">
                <Bill totals={totals} />
                {!address && <p className={cn("mt-2 text-xs sm:text-sm", SOFT_TEXT)}>The delivery fee is added once you choose an address.</p>}
                {totals.savings > 0 && <p className="mt-2.5 rounded-xl bg-[#067647]/10 px-3 py-1.5 text-center text-xs sm:text-sm font-bold text-[#067647] dark:text-[#48c479]">You save {money(totals.savings)} on this order</p>}
              </Box>
              <Box title="Payment">
                <div role="radiogroup" aria-label="Payment" className="space-y-2 sm:space-y-2.5">
                  {settings?.walletEnabled && walletBalance > 0 && (
                    <button type="button" role="checkbox" aria-checked={useWallet} onClick={() => setUseWallet(!useWallet)} className={cn("flex w-full items-center gap-2.5 sm:gap-3 rounded-xl border p-2.5 sm:p-3.5 text-left", useWallet ? "border-[#B8902A] bg-[#FBF7EB] dark:bg-[#8C6914]/20" : "border-[#ECE5D3] dark:border-[#2A2418]")}>
                      <Wallet className={cn("h-4 w-4 sm:h-5 sm:w-5 shrink-0", GOLD_TEXT)} /><span className="flex-1"><span className="block text-[13px] sm:text-base font-bold">Use my wallet</span><span className={cn("text-xs sm:text-sm", SOFT_TEXT)}>{money(walletBalance)} available</span></span>
                      <span className={cn("flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-md border-2 shrink-0", useWallet ? "border-[#B8902A] bg-[#B8902A] text-white" : "border-gray-300 dark:border-gray-600")}>{useWallet && <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={4} />}</span>
                    </button>
                  )}
                  {!covered && options.map((o) => <Choice key={o.key} icon={o.icon} title={o.title} note={o.note} disabled={o.disabled} on={picked === o.key} onPick={() => choose(o.key)} />)}
                  {!covered && !options.length && <p className="text-xs sm:text-base text-red-600 dark:text-red-400">No way to pay is switched on right now. Please try again later.</p>}
                </div>
              </Box>
              <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#ECE5D3] bg-white/95 backdrop-blur px-3 py-2.5 pb-[max(env(safe-area-inset-bottom),12px)] dark:border-[#2A2418] dark:bg-[#0F0D0A]/95 lg:static lg:rounded-2xl lg:border lg:p-4">
                {belowMinimum && shops.length > 0 && <p className="mb-1.5 text-center text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400">The minimum order is {money(minOrderValue)}</p>}
                {address
                  ? (
                    <Button className="w-full !py-2.5 sm:!py-3.5 text-[15px] sm:text-[17px]" busy={Boolean(busy)} disabled={!fresh || issues.length > 0 || belowMinimum || !shops.length || (!covered && !picked)} onClick={pay}>
                      {covered || picked === "cod" ? "Place order" : "Pay"} · {money(covered ? totals.total : totals.payable)}
                    </Button>
                  )
                  : <Button as={Link} to="/grocery/address" state={{ backTo: "/grocery/cart" }} className="w-full !py-2.5 sm:!py-3.5 text-[15px] sm:text-[17px]">Add a delivery address</Button>}
              </div>
            </div>
          </div>
          )
        }}
      </Loaded>
      {sheet === "address" && <AddressSheet addresses={usable} selected={addressId(address)} onPick={selectAddress} onClose={closeSheet} />}
      {sheet === "coupon" && <CouponSheet onPick={(code) => { setCouponCode(code); closeSheet() }} onClose={closeSheet} />}
    </Screen>
  )
}
