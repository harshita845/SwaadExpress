import { Clock, Loader2 } from "lucide-react"
import { useQuery } from "../shared/hooks"
import { dayKey, formatDateTime, money } from "../shared/format"
import { jobsApi } from "./store"

const DAYS = { daily: 1, weekly: 7, monthly: 30 }
const Figure = ({ label, value }) => <div><p className="mb-1 text-[11px] font-bold text-[#8C6914]">{label}</p><p className="text-xl font-bold text-gray-950">{value}</p></div>

/** Finished grocery jobs for the period chosen on the Trip History page. */
export default function GroceryHistory({ period, date }) {
  const to = dayKey(date)
  const from = dayKey(date.getTime() - (DAYS[period] - 1) * 24 * 60 * 60 * 1000)
  const query = useQuery(async () => {
    const [earned, jobs] = await Promise.all([jobsApi.get("/earnings", { from, to }), jobsApi.get("/jobs/history", { from, to, limit: 100 })])
    return { earned, jobs: jobs.items }
  }, [from, to])

  if (query.loading && !query.data) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-[#8C6914]" /></div>
  if (query.error) return <p className="py-20 text-center text-sm font-semibold text-red-600">{query.error}</p>
  const { earned, jobs } = query.data
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#EEDBA0] bg-[#FBF7EB] p-5">
        <Figure label="Earned" value={money(earned.earned)} /><Figure label="Tips" value={money(earned.tips)} /><Figure label="Cash taken" value={money(earned.cashCollected)} />
      </div>
      {jobs.length ? jobs.map((job) => (
        <div key={`${job.kind}:${job.orderId}`} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="text-base font-bold text-gray-950">{job.orderNumber}</p><p className="truncate text-sm text-gray-500">{[job.shopName, job.area].filter(Boolean).join(" to ")}</p><p className="text-xs text-gray-400">{formatDateTime(job.at)}</p></div>
            <div className="text-right"><p className="text-base font-bold text-gray-950">{money(job.earning)}</p><p className={`text-xs font-bold ${job.status === "cancelled" ? "text-red-500" : "text-[#067647]"}`}>{job.kind === "return" ? "Return" : job.status === "cancelled" ? "Cancelled" : "Delivered"}</p>{job.cash > 0 && <p className="text-xs text-gray-500">Cash {money(job.cash)}</p>}</div>
          </div>
        </div>
      )) : <div className="flex flex-col items-center py-20 text-gray-400"><Clock className="mb-4 h-12 w-12 text-gray-200" /><p className="text-sm font-bold">No grocery trips in this period</p></div>}
    </div>
  )
}
