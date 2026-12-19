import { useMemo } from "react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { count, dayKey, money } from "./format"
import { Empty } from "./ui"

/** Days without a sale are missing from the reports; the chart needs them as zero. */
function everyDay(days, from, to) {
  const byDate = new Map(days.map((d) => [d.date, d]))
  const rows = []
  for (let at = new Date(from).getTime(); at <= new Date(to).getTime(); at += 24 * 60 * 60 * 1000) {
    const date = dayKey(at)
    rows.push({ date, sales: 0, ...byDate.get(date) })
  }
  return rows
}
const shortDay = (date) => new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })

function DayTip({ active, payload, unit }) {
  if (!active || !payload?.length) return null
  const day = payload[0].payload
  const number = day[`${unit}s`] || 0
  return (
    <div className="rounded-lg border border-border bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">{shortDay(day.date)}</p>
      <p className="text-slate-700">{money(day.sales)} in {count(number)} {unit}{number === 1 ? "" : "s"}</p>
    </div>
  )
}

/** Sales per day. Each day is { date, sales, orders } or { date, sales, bills }; `unit` says which. */
export default function SalesChart({ days, from, to, unit = "order", empty = "No delivered orders in these days" }) {
  const rows = useMemo(() => everyDay(days, from, to), [days, from, to])
  if (!days.length) return <Empty title={empty} />
  return (
    <div className="h-64" role="img" aria-label={`Sales per day, ${money(days.reduce((sum, d) => sum + d.sales, 0))} in total`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="#ECE5D3" />
          <XAxis dataKey="date" tickFormatter={shortDay} tick={{ fontSize: 11, fill: "#6B6152" }} tickLine={false} axisLine={{ stroke: "#ECE5D3" }} minTickGap={24} />
          <YAxis tickFormatter={(v) => `₹${count(v)}`} tick={{ fontSize: 11, fill: "#6B6152" }} tickLine={false} axisLine={false} width={64} />
          <Tooltip content={<DayTip unit={unit} />} cursor={{ fill: "#F6EDCF", opacity: 0.6 }} />
          <Bar dataKey="sales" fill="#A67C1A" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
