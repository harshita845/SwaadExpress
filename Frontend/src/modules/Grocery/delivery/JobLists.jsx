import { useState } from "react"
import { CheckCircle2, X } from "lucide-react"
import { toast } from "sonner"
import { JobInfo } from "./parts"
import { jobKey, useGroceryJobs } from "./store"

const STEP = { accepted: "Shop is packing", packed: "Ready to pick up", out_for_delivery: "Out for delivery", pickup_assigned: "Collect from customer", picked_up: "Take to the shop" }

/** Grocery offers for the Orders tab. Shows nothing when there are none. */
export function GroceryOffers({ canAccept }) {
  const { offers, accept, pass } = useGroceryJobs()
  const [busy, setBusy] = useState("")
  const take = async (job) => {
    setBusy(jobKey(job))
    try { await accept(job) } catch (err) { toast.error(err.message) } finally { setBusy("") }
  }
  return offers.map((job) => (
    <article key={jobKey(job)} className="rounded-2xl border border-[#D4AF37]/60 bg-white p-4 shadow-sm">
      <JobInfo job={job} />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => pass(job)} className="flex items-center justify-center gap-2 rounded-xl border border-gray-300 py-3 text-sm font-bold text-gray-700"><X className="h-4 w-4" />Pass</button>
        <button type="button" disabled={!canAccept || Boolean(busy)} onClick={() => take(job)} className="flex items-center justify-center gap-2 rounded-xl bg-gray-950 py-3 text-sm font-bold text-white disabled:bg-gray-300"><CheckCircle2 className="h-4 w-4" />{canAccept ? "Accept" : "Limit reached"}</button>
      </div>
    </article>
  ))
}

/** Accepted grocery jobs for the Orders tab. */
export function GroceryActive() {
  const { active, open } = useGroceryJobs()
  return active.map((job) => (
    <article key={jobKey(job)} className="rounded-2xl border border-green-200 bg-white p-4 shadow-sm">
      <JobInfo job={job} />
      <button type="button" onClick={() => open(job)} className="mt-4 flex w-full items-center justify-between rounded-xl bg-gray-950 px-4 py-3 text-sm font-bold text-white"><span>{STEP[job.status] || job.status}</span><span>Open →</span></button>
    </article>
  ))
}
