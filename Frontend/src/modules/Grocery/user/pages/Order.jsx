import { lazy, Suspense, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { Bike, Check, CircleX, LifeBuoy, MapPin, Phone, RotateCcw, RotateCw, Star, Store } from "lucide-react"
import { cn } from "@food/utils/utils"
import { telHref } from "@food/hooks/useSupportContact"
import { useAction, useQuery } from "../../shared/hooks"
import { formatDateTime, money, PAYMENT } from "../../shared/format"
import { userApi } from "../api"
import { Bill } from "../Bill"
import { Screen } from "../Layout"
import Photos from "../Photos"
import { isLive, ORDER_WORDS, RETURN_WORDS, STEPS, statusTone } from "../status"
import { ORDER_EVENT } from "../store"
import { Button, CARD, GOLD_TEXT, INPUT, Loaded, Picture, Sheet, SOFT_TEXT, Stepper } from "../ui"
import { useReorder } from "./Orders"

const TrackingMap = lazy(() => import("@food/components/user/DeliveryTrackingMap"))
const Box = ({ title, children, className }) => <section className={cn(CARD, "p-4", className)}>{title && <h2 className="mb-3 text-sm font-extrabold">{title}</h2>}{children}</section>

function Steps({ order }) {
  const at = Object.fromEntries(order.statusHistory.map((h) => [h.status, h.at]))
  const reached = STEPS.indexOf(order.status)
  return (
    <ol className="space-y-0">
      {STEPS.map((step, i) => {
        const done = i <= reached
        return (
          <li key={step} aria-current={i === reached ? "step" : undefined} className="flex gap-3">
            <span className="flex flex-col items-center">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", done ? "border-transparent bg-gold-gradient text-[#17130B]" : "border-gray-300 dark:border-gray-700")}>{done && <Check className="h-3.5 w-3.5" strokeWidth={4} />}</span>
              {i < STEPS.length - 1 && <span className={cn("min-h-5 w-0.5 flex-1", i < reached ? "bg-[#B8902A]" : "bg-gray-200 dark:bg-gray-800")} />}
            </span>
            <span className="flex flex-1 justify-between gap-3 pb-4 text-sm"><span className={cn(done ? "font-bold" : SOFT_TEXT)}>{step === "placed" ? "Order placed" : ORDER_WORDS[step][0]}</span>{at[step] && done && <span className={cn("shrink-0 text-xs", SOFT_TEXT)}>{formatDateTime(at[step]).split(", ").pop()}</span>}</span>
          </li>
        )
      })}
    </ol>
  )
}

const Person = ({ icon: Icon, title, note, phone }) => (
  <div className="flex items-center gap-3">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F6EDCF] dark:bg-[#8C6914]/25"><Icon className={cn("h-5 w-5", GOLD_TEXT)} /></span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{title}</span>{note && <span className={cn("block truncate text-xs", SOFT_TEXT)}>{note}</span>}</span>
    {phone && <a href={telHref(phone)} aria-label={`Call ${title}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-gradient text-[#17130B]"><Phone className="h-4 w-4" /></a>}
  </div>
)
const riderNote = (rider) => [rider.vehicleType, rider.vehicleNumber].filter(Boolean).join(" · ") || "Your rider"

const Code = ({ code, text }) => (
  <div className="rounded-2xl bg-gold-gradient p-4 text-center text-[#17130B]">
    <p className="text-xs font-bold">{text}</p>
    <p className="mt-1 text-3xl font-black tracking-[0.35em]" data-testid="otp">{code}</p>
  </div>
)

function Tracking({ order }) {
  const [lng, lat] = order.seller.location?.coordinates || []
  const { rider } = order
  return (
    <div className="h-72 md:h-96">
      <Suspense fallback={null}>
        <TrackingMap
          orderId={order._id} orderTrackingIds={[order._id]}
          restaurantCoords={{ lat, lng }} customerCoords={{ lat: order.address.lat, lng: order.address.lng }}
          order={{ status: order.status, restaurantLogo: order.seller.logo, deliveryState: rider?.lat ? { currentLocation: { lat: rider.lat, lng: rider.lng } } : null }}
        />
      </Suspense>
    </div>
  )
}

const REASONS = ["Ordered by mistake", "Want to change something", "It takes too long", "Other"]
function CancelSheet({ order, onDone, onClose }) {
  const [reason, setReason] = useState(REASONS[0])
  const { busy, run } = useAction()
  const cancel = async () => {
    const next = await run(() => userApi.post(`/orders/${order._id}/cancel`, { reason }), { done: "Order cancelled" })
    if (next) onDone(next)
  }
  return (
    <Sheet title="Cancel this order?" onClose={onClose} footer={<Button tone="danger" className="w-full" busy={Boolean(busy)} onClick={cancel}>Cancel order</Button>}>
      <div role="radiogroup" aria-label="Reason" className="space-y-2.5">
        {REASONS.map((r) => <button key={r} type="button" role="radio" aria-checked={r === reason} onClick={() => setReason(r)} className={cn("w-full rounded-xl border p-3 text-left text-sm font-semibold", r === reason ? "border-[#B8902A] bg-[#FBF7EB] dark:bg-[#8C6914]/20" : "border-[#ECE5D3] dark:border-[#2A2418]")}>{r}</button>)}
      </div>
      {order.payment.method !== "cod" && <p className={cn("mt-4 text-xs", SOFT_TEXT)}>The money goes to your SwaadExpress wallet right away.</p>}
    </Sheet>
  )
}

function ReturnSheet({ order, onDone, onClose }) {
  const [counts, setCounts] = useState({})
  const [reason, setReason] = useState("")
  const [images, setImages] = useState([])
  const [uploading, setUploading] = useState(false)
  const { busy, run } = useAction()
  const items = Object.entries(counts).filter(([, n]) => n > 0).map(([itemId, quantity]) => ({ itemId, quantity }))
  const send = async () => {
    const next = await run(() => userApi.post(`/orders/${order._id}/return`, { items, reason: reason.trim(), images }), { done: "Return requested" })
    if (next) onDone(next)
  }
  return (
    <Sheet title="Return items" onClose={onClose} footer={<Button className="w-full" busy={Boolean(busy)} disabled={!items.length || !reason.trim() || uploading} onClick={send}>Request return</Button>}>
      <ul className="space-y-3">
        {order.items.map((item) => (
          <li key={item._id} className="flex items-center gap-3">
            <Picture src={item.image} className="h-12 w-12 rounded-lg bg-white" />
            <span className="min-w-0 flex-1 text-sm"><span className="line-clamp-1 font-semibold">{item.name}</span><span className={cn("text-xs", SOFT_TEXT)}>{item.isReturnable ? `You bought ${item.quantity}` : "Cannot be returned"}</span></span>
            {item.isReturnable && <Stepper label={item.name} quantity={counts[item._id]} max={item.quantity} onChange={(n) => setCounts({ ...counts, [item._id]: n })} />}
          </li>
        ))}
      </ul>
      <label className="mt-5 block text-sm font-bold">What is wrong?<textarea name="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className={cn(INPUT, "mt-2 font-normal")} /></label>
      <p className="mb-2 mt-4 text-sm font-bold">Photos</p>
      <Photos value={images} onChange={setImages} onBusy={setUploading} />
      <p className={cn("mt-4 text-xs", SOFT_TEXT)}>A rider collects the items. The refund goes to your wallet once the shop has checked them.</p>
    </Sheet>
  )
}

function ReviewSheet({ order, item, onDone, onClose }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState("")
  const [images, setImages] = useState([])
  const [uploading, setUploading] = useState(false)
  const { busy, run } = useAction()
  const send = async () => {
    if (await run(() => userApi.post("/reviews", { orderId: order._id, productId: item.productId, rating, comment: comment.trim(), images }), { done: "Thank you for your review" })) onDone()
  }
  return (
    <Sheet title={`Review ${item.name}`} onClose={onClose} footer={<Button className="w-full" busy={Boolean(busy)} disabled={!rating || uploading} onClick={send}>Send review</Button>}>
      <div role="radiogroup" aria-label="Rating" className="flex justify-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={n === rating} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}><Star className={cn("h-9 w-9", n <= rating ? "fill-[#D4AF37] text-[#D4AF37]" : "text-gray-300 dark:text-gray-600")} /></button>)}
      </div>
      <textarea name="comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} placeholder="Tell others about it (optional)" aria-label="Comment" className={cn(INPUT, "mb-4 mt-5")} />
      <Photos value={images} onChange={setImages} onBusy={setUploading} />
    </Sheet>
  )
}

function Details({ order, setOrder, reload }) {
  const [sheet, setSheet] = useState(null)
  const { busy, reorder } = useReorder()
  const close = () => setSheet(null)
  const finish = (next) => { setOrder(next); close() }
  const [words, note] = ORDER_WORDS[order.status]
  const cancelled = order.status === "cancelled"
  const ret = order.return
  // Like quick-commerce apps: the map shows the shop and home from the moment the order is placed;
  // the rider joins it once one accepts.
  const mapOn = isLive(order.status) && order.status !== "payment_pending" && order.seller.location?.coordinates?.length === 2 && Number.isFinite(Number(order.address?.lat))

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_380px] lg:gap-6">
      <div className="space-y-4">
        <Box>
          <p className={cn("text-xl font-extrabold", statusTone(order.status))}>{words}</p>
          <p className={cn("text-sm", SOFT_TEXT)}>{cancelled ? order.cancelReason || "This order was cancelled." : note}{isLive(order.status) && order.etaLabel && ` Usually in ${order.etaLabel}.`}</p>
          {order.refundedAmount > 0 && <p className="mt-2 text-sm font-semibold text-[#067647] dark:text-[#48c479]">{money(order.refundedAmount)} was added to your wallet.</p>}
          {!cancelled && order.status !== "payment_pending" && <div className="mt-5"><Steps order={order} /></div>}
        </Box>
        {order.deliveryOtp && <Code code={order.deliveryOtp} text="Give this code to the rider when you get your order" />}
        {mapOn && <Tracking order={order} />}
        {order.rider && <Box><Person icon={Bike} title={order.rider.name || "Your rider"} note={riderNote(order.rider)} phone={order.rider.phone} /></Box>}
        {ret && (
          <Box title="Return">
            <p className="text-sm font-semibold">{RETURN_WORDS[ret.status]}</p>
            {ret.note && <p className={cn("mt-1 text-sm", SOFT_TEXT)}>{ret.note}</p>}
            <p className={cn("mt-1 text-xs", SOFT_TEXT)}>Refund: {money(ret.refundAmount)}</p>
            {ret.otp && <div className="mt-4"><Code code={ret.otp} text="Give this code to the rider when they collect the items" /></div>}
            {ret.rider && <div className="mt-4"><Person icon={Bike} title={ret.rider.name || "Rider"} note={riderNote(ret.rider)} phone={ret.rider.phone} /></div>}
          </Box>
        )}
        <Box title={`${order.items.length} item${order.items.length > 1 ? "s" : ""}`}>
          <ul className="divide-y divide-[#F0EADB] dark:divide-[#2A2418]">
            {order.items.map((item) => (
              <li key={item._id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <Link to={`/grocery/product/${item.productId}`}><Picture src={item.image} alt="" className="h-12 w-12 rounded-lg bg-white" /></Link>
                <span className="min-w-0 flex-1 text-sm"><span className="line-clamp-2 font-semibold">{item.name}</span><span className={cn("text-xs", SOFT_TEXT)}>{[item.variantName, `${item.quantity} × ${money(item.price)}`].filter(Boolean).join(" · ")}</span></span>
                <span className="flex shrink-0 flex-col items-end gap-1"><span className="text-sm font-bold">{money(item.lineTotal)}</span>{item.canReview && <button type="button" onClick={() => setSheet({ type: "review", item })} className={cn("text-xs font-bold", GOLD_TEXT)}>Write a review</button>}</span>
              </li>
            ))}
          </ul>
        </Box>
      </div>
      <div className="space-y-4">
        <Box><Person icon={Store} title={order.seller.shopName} note="Shop" phone={isLive(order.status) ? order.seller.phone : ""} /></Box>
        <Box title={order.status === "delivered" ? "Delivered to" : "Deliver to"}><p className="flex gap-2 text-sm"><MapPin className={cn("h-5 w-5 shrink-0", GOLD_TEXT)} /><span><span className="font-bold">{order.address.label}</span><span className={cn("block text-xs", SOFT_TEXT)}>{[order.address.line, order.address.landmark, order.address.city, order.address.pincode].filter(Boolean).join(", ")}</span></span></p></Box>
        <Box title="Bill">
          <Bill totals={order.pricing} paidLabel={order.payment.method === "cod" ? (order.status === "delivered" ? "Paid in cash" : "Pay the rider") : "Paid"} />
          <p className={cn("mt-3 text-xs", SOFT_TEXT)}>{PAYMENT[order.payment.method]} · {formatDateTime(order.createdAt)}</p>
        </Box>
        <div className="grid gap-2.5">
          {order.canCancel && <Button tone="danger" onClick={() => setSheet({ type: "cancel" })}><CircleX className="h-4 w-4" />Cancel order</Button>}
          {order.canReturn && <Button tone="line" onClick={() => setSheet({ type: "return" })}><RotateCcw className="h-4 w-4" />Return items</Button>}
          {order.canReturn && <p className={cn("text-center text-xs", SOFT_TEXT)}>You can return until {formatDateTime(order.returnWindowEndsAt)}</p>}
          {!isLive(order.status) && <Button busy={Boolean(busy)} onClick={() => reorder(order)}><RotateCw className="h-4 w-4" />Order again</Button>}
          <Button as={Link} to={`/grocery/help?orderId=${order._id}&number=${order.orderNumber}`} tone="quiet"><LifeBuoy className="h-4 w-4" />Get help</Button>
        </div>
      </div>
      {sheet?.type === "cancel" && <CancelSheet order={order} onDone={finish} onClose={close} />}
      {sheet?.type === "return" && <ReturnSheet order={order} onDone={finish} onClose={close} />}
      {sheet?.type === "review" && <ReviewSheet order={order} item={sheet.item} onDone={() => { reload(); close() }} onClose={close} />}
    </div>
  )
}

export default function Order() {
  const { id } = useParams()
  const query = useQuery(() => userApi.get(`/orders/${id}`), [id], { every: 20000, event: ORDER_EVENT })
  return (
    <Screen title="Order" subtitle={query.data?.orderNumber} back="/grocery/orders">
      <Loaded query={query}>{(order) => <Details order={order} setOrder={query.setData} reload={query.reload} />}</Loaded>
    </Screen>
  )
}
