import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { CheckCircle2, ChevronDown, ChevronRight, ShoppingBasket } from "lucide-react"
import { toast } from "sonner"
import ActionSlider from "@/modules/DeliveryV2/components/ui/ActionSlider"
import { useDeliveryStore } from "@/modules/DeliveryV2/store/useDeliveryStore"
import { useDeliveryNotificationContext } from "@food/context/DeliveryNotificationContext"
import { money } from "../shared/format"
import { isReturn, JobInfo, Stop, Tag } from "./parts"
import { jobKey, RIDER_EVENT, useGroceryJobs } from "./store"

const SHEET = { initial: { y: "100%" }, animate: { y: 0 }, exit: { y: "100%" }, transition: { type: "spring", stiffness: 300, damping: 32 } }
const LOCATION_EVERY = 5000
const RING_EVERY = 4000
const RING_FOR = 60000

function OfferPopup({ job, waiting, onLater }) {
  const { accept, pass } = useGroceryJobs()
  const [busy, setBusy] = useState(false)
  const take = async () => {
    setBusy(true)
    try { await accept(job) } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <div className="fixed inset-0 z-[290] flex items-end justify-center bg-black/60">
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

/** What the rider does next, and the server call for it. */
function nextStep(job) {
  if (isReturn(job)) {
    if (job.status === "picked_up") return { side: "drop", label: "Handed to the shop", action: "complete" }
    return job.reachedPickupAt ? { side: "pickup", label: "Items collected", action: "picked-up", needsOtp: true } : { side: "pickup", label: "Reached the customer", action: "reached-pickup" }
  }
  if (job.status === "out_for_delivery") {
    return job.reachedDropAt ? { side: "drop", label: "Order delivered", action: "complete", needsOtp: true, cash: job.collectCash } : { side: "drop", label: "Reached the customer", action: "reached-drop" }
  }
  if (!job.reachedPickupAt) return { side: "pickup", label: "Reached the shop", action: "reached-pickup" }
  return { side: "pickup", label: "Order picked up", action: "picked-up", waitFor: job.status === "accepted" ? "The shop is still packing this order." : "" }
}

function JobScreen({ job, onClose }) {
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
      <div className="mx-auto min-h-0 w-full max-w-lg flex-1 space-y-3 overflow-y-auto p-4">
        <Stop job={job} side="pickup" active={next.side === "pickup"} />
        <Stop job={job} side="drop" active={next.side === "drop"} />
        {job.instructions && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><b>Note:</b> {job.instructions}</p>}
        <section className="rounded-2xl border border-gray-100 p-4">
          <h2 className="mb-2 text-sm font-black">{isReturn(job) ? "Items to collect" : "Items"}</h2>
          <ul className="space-y-2 text-sm">{job.items.map((i, n) => <li key={n} className="flex gap-3"><b className="w-8 shrink-0 text-[#8C6914]">{i.quantity} ×</b><span>{i.name}{i.variantName && <span className="text-gray-500"> ({i.variantName})</span>}</span></li>)}</ul>
        </section>
        {next.needsOtp && (
          <section className="rounded-2xl border border-[#D4AF37]/60 bg-[#FBF7EB] p-4">
            <label className="block text-sm font-black">Code from the customer
              <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="0000" className="mt-2 w-full rounded-xl border border-[#D4AF37] bg-white py-3 text-center text-2xl font-black tracking-[0.4em] outline-none" />
            </label>
            {next.cash > 0 && <label className="mt-3 flex items-center gap-3 text-sm font-bold"><input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} className="h-5 w-5 accent-[#8C6914]" />I have collected {money(next.cash)} in cash</label>}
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
  <div className="fixed inset-0 z-[285] flex items-center justify-center bg-black/60 p-6">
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
 * live map. It sits beside the food flow and shows nothing when there is no grocery work.
 */
export default function GroceryJobs({ onFeed }) {
  const { offers, active, openKey, finished, load, open, closeFinished } = useGroceryJobs()
  const { isOnline, riderLocation } = useDeliveryStore()
  const { isConnected, emitLocation, playNotificationSound } = useDeliveryNotificationContext()
  const [later, setLater] = useState(() => new Set())

  useEffect(() => { load() }, [load, isOnline])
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

  // The customer's map moves with the rider.
  const sentAt = useRef(0)
  useEffect(() => {
    if (!riderLocation || Date.now() - sentAt.current < LOCATION_EVERY) return
    const jobs = active.filter((job) => !isReturn(job))
    if (!jobs.length) return
    sentAt.current = Date.now()
    for (const job of jobs) emitLocation({ orderId: String(job.orderId), lat: riderLocation.lat, lng: riderLocation.lng, heading: riderLocation.heading || 0, status: job.status })
  }, [riderLocation, active, emitLocation])

  const current = active.find((job) => jobKey(job) === openKey)
  const offer = isOnline && !current && !finished ? offers.find((job) => !later.has(jobKey(job))) : null
  const offerKey = offer ? jobKey(offer) : ""
  const ring = useRef(playNotificationSound)
  useEffect(() => { ring.current = playNotificationSound })
  useEffect(() => {
    if (!offerKey) return undefined
    const stopAt = Date.now() + RING_FOR
    ring.current({})
    const timer = setInterval(() => { if (Date.now() < stopAt) ring.current({}) }, RING_EVERY)
    return () => clearInterval(timer)
  }, [offerKey])
  const close = useCallback(() => open(null), [open])

  return (
    <>
      {onFeed && active.length > 0 && !current && (
        <button type="button" onClick={() => open(active[0])} className="fixed inset-x-4 top-[76px] z-[210] mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-gold-gradient px-4 py-3 text-left text-[#17130B] shadow-xl">
          <ShoppingBasket className="h-6 w-6 shrink-0" />
          <span className="min-w-0 flex-1"><span className="block text-sm font-black">{active.length > 1 ? `${active.length} grocery orders` : active[0].orderNumber}</span><span className="block truncate text-xs font-semibold">{nextStep(active[0]).side === "pickup" ? active[0].pickup.name : active[0].drop.name}</span></span>
          <ChevronRight className="h-5 w-5" />
        </button>
      )}
      <AnimatePresence>{current && <JobScreen key={openKey} job={current} onClose={close} />}</AnimatePresence>
      <AnimatePresence>{offer && <OfferPopup key={offerKey} job={offer} waiting={offers.length} onLater={() => setLater((now) => new Set(now).add(offerKey))} />}</AnimatePresence>
      {finished && <Finished job={finished} onClose={closeFinished} />}
    </>
  )
}
