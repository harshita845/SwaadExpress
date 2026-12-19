import { Banknote, CreditCard, MapPin, Navigation, Phone, ShoppingBasket, Store } from "lucide-react"
import { telHref } from "@food/hooks/useSupportContact"
import { money } from "../shared/format"

export const isReturn = (job) => job.kind === "return"
const mapLink = ({ lat, lng }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`

export const Tag = ({ job }) => (
  <span className="inline-flex items-center gap-1 rounded-md bg-[#F6EDCF] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#7A5C12]">
    <ShoppingBasket className="h-3 w-3" />{isReturn(job) ? "Grocery return" : "Grocery"}
  </span>
)

/** Pickup or drop. Phone and directions show once the job is accepted. */
export function Stop({ job, side, active }) {
  const stop = job[side]
  const isShop = (side === "pickup") !== isReturn(job)
  const Icon = isShop ? Store : MapPin
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3 ${active ? "border-[#D4AF37] bg-[#FBF7EB]" : "border-gray-100 bg-gray-50"}`}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F6EDCF] text-[#8C6914]"><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8C6914]">{side === "pickup" ? "Pick up from" : "Deliver to"} {isShop ? "the shop" : "the customer"}</span>
        <span className="block truncate text-sm font-bold text-gray-950">{stop.name || "Customer"}</span>
        <span className="block text-xs leading-relaxed text-gray-500">{stop.address}</span>
      </span>
      <span className="flex shrink-0 flex-col gap-2">
        <a href={mapLink(stop)} target="_blank" rel="noreferrer" aria-label={`Directions to ${stop.name || "customer"}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-950 text-white"><Navigation className="h-4 w-4" /></a>
        {stop.phone && <a href={telHref(stop.phone)} aria-label={`Call ${stop.name || "customer"}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#067647] text-white"><Phone className="h-4 w-4" /></a>}
      </span>
    </div>
  )
}

export function JobInfo({ job }) {
  const cod = job.collectCash > 0
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><Tag job={job} /><p className="mt-1 text-sm font-black text-gray-950">{job.orderNumber}</p><p className="text-xs font-semibold text-gray-500">{[job.distanceKm > 0 && `${job.distanceKm} km`, `${job.items.length} item${job.items.length > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}</p></div>
        <div className="shrink-0 text-right"><span className="text-xl font-black text-[#067647]">{money(job.earning)}</span><span className="block text-[10px] font-semibold text-gray-400">You earn</span></div>
      </div>
      <div className="mt-3 space-y-2"><Stop job={job} side="pickup" /><Stop job={job} side="drop" /></div>
      {!isReturn(job) && (
        <p className={`mt-2 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${cod ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>
          {cod ? <Banknote className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}{cod ? `Collect ${money(job.collectCash)} in cash` : "Already paid, collect nothing"}
        </p>
      )}
    </>
  )
}
