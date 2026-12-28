import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { AnimatePresence, motion } from "framer-motion"
import { CheckCircle2, ChevronDown, ChevronRight, ShoppingBasket, UtensilsCrossed } from "lucide-react"
import { toast } from "sonner"
import LiveMap from "@/modules/DeliveryV2/components/map/LiveMap"
import ActionSlider from "@/modules/DeliveryV2/components/ui/ActionSlider"
import { useDeliveryStore } from "@/modules/DeliveryV2/store/useDeliveryStore"
import { startRing, stopRing } from "@/modules/DeliveryV2/utils/ring"
import { useDeliveryNotificationContext } from "@food/context/DeliveryNotificationContext"
import { money } from "../shared/format"
import { isReturn, JobInfo, Stop, Tag } from "./parts"
import { jobKey, RIDER_EVENT, useGroceryJobs } from "./store"
import { goesToShop, legKey, nextStep, progressOf, tripOf } from "./trip"

const SHEET = { initial: { y: "100%" }, animate: { y: 0 }, exit: { y: "100%" }, transition: { type: "spring", stiffness: 300, damping: 32 } }
const LOCATION_EVERY = 5000

function Banner({ icon: Icon = ShoppingBasket, title, sub, onClick, className = "" }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center gap-3 rounded-2xl bg-gold-gradient px-4 py-3 text-left text-[#17130B] ${className}`}>
      <Icon className="h-6 w-6 shrink-0" />
      <span className="min-w-0 flex-1"><span className="block text-sm font-black">{title}</span><span className="block truncate text-xs font-semibold">{sub}</span></span>
      <ChevronRight className="h-5 w-5 shrink-0" />
    </button>
  )
}

/** Grocery offers waiting behind a food offer. Nothing when there are none. */
export function WaitingBanner({ slim }) {
  const count = useGroceryJobs((s) => s.offers.length)
  const navigate = useNavigate()
  if (!count) return null
  return <Banner title={`${count} grocery order${count > 1 ? "s" : ""} waiting`} sub={`Tap to see ${count > 1 ? "them" : "it"} in Orders`} onClick={() => navigate("/food/delivery/orders")} className={slim ? "!py-2" : "shadow-xl"} />
}

/** A food offer whose popup is out of sight (it comes up on the feed only): leads there. */
export function FoodOfferBanner({ onClick, className }) {
  return <Banner icon={UtensilsCrossed} title="New food order" sub="Tap to see it" onClick={onClick} className={className} />
}

/** Above the panels of a food trip (z-300), which would cover the slider. */
function OfferPopup({ job, waiting, onLater }) {
  const { accept, pass } = useGroceryJobs()
  const [busy, setBusy] = useState(false)
  const take = async () => {
    setBusy(true)
    try { await accept(job) } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <div className="fixed inset-0 z-[310] flex items-end justify-center bg-black/60">
      <motion.div {...SHEET} role="dialog" aria-label="New grocery order" className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white">
        <div className="flex items-center justify-between rounded-t-3xl bg-[#0B0B0B] px-5 py-4 text-white">
          <div><p className="text-lg font-black">{isReturn(job) ? "Grocery return pickup" : "New grocery order"}</p>{waiting > 1 && <p className="text-xs text-white/70">{waiting - 1} more waiting in Orders</p>}</div>
          <button type="button" onClick={onLater} aria-label="Decide later" className="rounded-full bg-white/10 p-2"><ChevronDown className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5"><JobInfo job={job} /></div>
        <div className="space-y-2 p-5 pt-0 pb-[max(env(safe-area-inset-bottom),20px)]">
          <ActionSlider key={busy ? "busy" : "ready"} label="Slide to accept" successLabel="Accepting" color="bg-[#B8902A]" disabled={busy} onConfirm={take} />
          <button type="button" onClick={() => pass(job)} className="w-full py-2 text-sm font-bold text-gray-500">Pass this order</button>
        </div>
      </motion.div>
    </div>
  )
}

/** The road to the next stop, as on the home page for food. */
function JobMap({ job }) {
  const riderLocation = useDeliveryStore((s) => s.riderLocation)
  const { route, setRoute } = useGroceryJobs()
  const trip = useMemo(() => tripOf(job), [job])
  const { metres, eta } = progressOf(job, riderLocation, route)
  return (
    <div className="relative h-[38dvh] min-h-[200px] shrink-0 bg-gray-100">
      <LiveMap trip={trip} zoom={15} onPolylineReceived={(polyline, road) => setRoute(legKey(job), polyline, road)} />
      {eta != null && <p className="absolute left-3 top-3 z-10 rounded-full bg-[#0B0B0B]/90 px-3.5 py-2 text-xs font-bold text-white shadow-lg">{(metres / 1000).toFixed(1)} km · {eta} min to the {goesToShop(job) ? "shop" : "customer"}</p>}
    </div>
  )
}

function JobScreen({ job, onClose, bar }) {
  const { step, load } = useGroceryJobs()
  const [otp, setOtp] = useState("")
  const [cash, setCash] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tries, setTries] = useState(0)
  const next = nextStep(job)
  useEffect(() => { setOtp(""); setCash(false) }, [next.action])

  const blocked = busy || Boolean(next.waitFor) || (next.needsOtp && otp.length < 4) || (next.cash > 0 && !cash)
  const go = async () => {
    setBusy(true)
    const body = next.needsOtp ? { otp, ...(isReturn(job) ? {} : { cashCollected: cash }) } : undefined
    try {
      await step(job, next.action, body)
    } catch (err) {
      toast.error(err.message)
      load()
    } finally {
      setBusy(false)
      setTries((n) => n + 1) // puts the slider back to its start
    }
  }

  return (
    <motion.div {...SHEET} role="dialog" aria-label={`Grocery order ${job.orderNumber}`} className="fixed inset-0 z-[280] flex flex-col bg-white">
      <div className="flex items-center gap-3 bg-[#0B0B0B] px-4 pb-4 pt-[max(env(safe-area-inset-top),16px)] text-white">
        <button type="button" onClick={onClose} aria-label="Back" className="rounded-full bg-white/10 p-2"><ChevronDown className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1"><p className="truncate text-base font-black">{job.orderNumber}</p><p className="text-xs text-white/70">You earn {money(job.earning)}</p></div>
        <Tag job={job} />
      </div>
      {!next.needsOtp && <JobMap job={job} />}
      <div className="mx-auto min-h-0 w-full max-w-lg flex-1 space-y-3 overflow-y-auto p-4">
        {bar}
        <Stop job={job} side="pickup" active={next.side === "pickup"} />
        <Stop job={job} side="drop" active={next.side === "drop"} />
        {job.instructions && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><b>Note:</b> {job.instructions}</p>}
        <section className="rounded-2xl border border-gray-100 p-4">
          <h2 className="mb-2 text-sm font-black">{isReturn(job) ? "Items to collect" : "Items"}</h2>
          <ul className="space-y-2 text-sm">{job.items.map((i, n) => <li key={n} className="flex gap-3"><b className="w-8 shrink-0 text-[#8C6914]">{i.quantity} ×</b><span>{i.name}{i.variantName && <span className="text-gray-500"> ({i.variantName})</span>}</span></li>)}</ul>
        </section>
        {!isReturn(job) && next.side === "drop" && job.collectCash > 0 && !next.needsOtp && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Collect {money(job.collectCash)} in cash from the customer.</p>}
        {next.needsOtp && (
          <section className="rounded-2xl border border-[#D4AF37]/60 bg-[#FBF7EB] p-4">
            <label className="block text-sm font-black">Code from the customer
              <input name="otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="0000" className="mt-2 w-full rounded-xl border border-[#D4AF37] bg-white py-3 text-center text-2xl font-black tracking-[0.4em] outline-none" />
            </label>
            {next.cash > 0 && <label className="mt-3 flex items-center gap-3 text-sm font-bold"><input type="checkbox" name="cash" checked={cash} onChange={(e) => setCash(e.target.checked)} className="h-5 w-5 accent-[#8C6914]" />I have collected {money(next.cash)} in cash</label>}
          </section>
        )}
      </div>
      <div className="mx-auto w-full max-w-lg p-4 pb-[max(env(safe-area-inset-bottom),20px)]">
        {next.waitFor && <p className="mb-2 text-center text-sm font-semibold text-amber-700">{next.waitFor}</p>}
        <ActionSlider key={`${next.action}-${tries}`} label={next.label} color="bg-[#B8902A]" successLabel="One moment" disabled={blocked} onConfirm={go} />
      </div>
    </motion.div>
  )
}

const Finished = ({ job, onClose }) => (
  <div className="fixed inset-0 z-[310] flex items-center justify-center bg-black/60 p-6">
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} role="dialog" aria-label="Job finished" className="w-full max-w-sm rounded-3xl bg-white p-7 text-center">
      <CheckCircle2 className="mx-auto h-16 w-16 text-[#067647]" />
      <p className="mt-4 text-xl font-black">{isReturn(job) ? "Return finished" : "Order delivered"}</p>
      <p className="text-sm text-gray-500">{job.orderNumber}</p>
      <p className="mt-4 text-3xl font-black text-[#067647]">{money(job.earning)}</p>
      <p className="text-xs font-semibold text-gray-400">added to your earnings</p>
      <button type="button" onClick={onClose} className="mt-6 w-full rounded-xl bg-gray-950 py-3.5 text-sm font-bold text-white">Done</button>
    </motion.div>
  </div>
)

/**
 * Grocery jobs on the delivery home page: new offers, the job being worked on and the customer's
 * live map. It sits beside the food flow and shows nothing when there is no grocery work. Food offers
 * come first: a grocery offer behind one shows as a bar (WaitingBanner) that opens the Orders tab.
 */
export default function GroceryJobs({ bannerRef, onFeed, foodOffer, foodOutOfSight, onShowFood }) {
  const { offers, active, openKey, finished, route, load, open, closeFinished } = useGroceryJobs()
  const { isOnline, riderLocation, acceptedOrders, orderCapacity, tripStatus } = useDeliveryStore()
  const { isConnected, emitLocation } = useDeliveryNotificationContext()
  const [later, setLater] = useState(() => new Set())

  // Food and grocery share one order limit: a food order taken or finished changes what is offered here.
  const foodCount = acceptedOrders.length
  useEffect(() => { load() }, [load, isOnline, foodCount])
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load() }, isConnected ? 45000 : 15000)
    const seen = () => { if (!document.hidden) load() }
    document.addEventListener("visibilitychange", seen)
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", seen) }
  }, [load, isConnected])
  useEffect(() => {
    const heard = ({ detail }) => {
      if (detail.event === "grocery_job_cancelled") toast.error(detail.title || "The grocery order was cancelled", { description: detail.body })
      else if (detail.event === "grocery_job_update" && detail.title) toast.message(detail.title, { description: detail.body })
      load()
    }
    window.addEventListener(RIDER_EVENT, heard)
    return () => window.removeEventListener(RIDER_EVENT, heard)
  }, [load])

  // The customer's map moves with the rider, along the same route the rider sees.
  const live = useRef(null)
  useEffect(() => { live.current = { riderLocation, active, route } })
  useEffect(() => {
    if (!active.some((job) => !isReturn(job))) return undefined
    const send = () => {
      const { riderLocation: at, active: jobs, route } = live.current
      if (!at) return
      for (const job of jobs.filter((j) => !isReturn(j))) {
        // Without the road the minutes are a guess: the customer's map works out its own.
        const road = route.leg === legKey(job) ? { eta: progressOf(job, at, route).eta, polyline: route.polyline } : {}
        emitLocation({ orderId: String(job.orderId), lat: at.lat, lng: at.lng, heading: at.heading || 0, status: job.status, ...road })
      }
    }
    send()
    const timer = setInterval(send, LOCATION_EVERY)
    return () => clearInterval(timer)
  }, [active, emitLocation])

  const current = active.find((job) => jobKey(job) === openKey)
  // At the shared order limit an offer could only be refused, so none is shown or rung for. A food order
  // on its "Well Done!" screen no longer counts.
  const underWay = acceptedOrders.filter((order) => order?.orderStatus !== "delivered").length + active.length
  const hasRoom = underWay < Number(orderCapacity.effectiveLimit || 1)
  const offer = isOnline && hasRoom && !foodOffer && !finished ? offers.find((job) => !later.has(jobKey(job))) : null
  const offerKey = offer ? jobKey(offer) : ""
  const offerEndsAt = offer?.offerEndsAt
  useEffect(() => () => stopRing(`grocery:${offerKey}`), [offerKey])
  useEffect(() => {
    if (offerKey) startRing(`grocery:${offerKey}`, offerEndsAt ? new Date(offerEndsAt) - Date.now() : undefined)
  }, [offerKey, offerEndsAt])
  const close = useCallback(() => open(null), [open])
  // A grocery offer waits as a bar in the job screen; closing the screen brings it up.
  let bar = null
  if (foodOutOfSight) bar = <FoodOfferBanner onClick={() => { close(); onShowFood() }} />
  else if (offer) bar = <Banner title={isReturn(offer) ? "Grocery return pickup" : "New grocery order"} sub="Tap to see it" onClick={close} />

  return (
    <>
      {onFeed && active.length > 0 && !current && tripStatus !== "COMPLETED" && (
        <div ref={bannerRef} className="fixed inset-x-4 top-[156px] z-[210] mx-auto max-w-lg">
          <Banner title={active.length > 1 ? `${active.length} grocery orders` : active[0].orderNumber} sub={nextStep(active[0]).side === "pickup" ? active[0].pickup.name : active[0].drop.name} onClick={() => open(active[0])} className="shadow-xl" />
        </div>
      )}
      <AnimatePresence>
        {current && <JobScreen key={openKey} job={current} onClose={close} bar={bar} />}
      </AnimatePresence>
      <AnimatePresence>{offer && !current && <OfferPopup key={offerKey} job={offer} waiting={offers.length} onLater={() => setLater((now) => new Set(now).add(offerKey))} />}</AnimatePresence>
      {finished && <Finished job={finished} onClose={closeFinished} />}
    </>
  )
}
