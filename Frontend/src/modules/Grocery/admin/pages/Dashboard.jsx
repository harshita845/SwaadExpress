import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { adminApi } from "../../shared/api"
import { useQuery } from "../../shared/hooks"
import SalesChart from "../../shared/SalesChart"
import { ORDER_STATUSES, STATUS, count, dayKey, daysAgo, formatDateTime, money } from "../../shared/format"
import { Card, Empty, Loaded, Page, Pill, Select, Stat, Table } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"

export default function Dashboard() {
  const navigate = useNavigate()
  const [days, setDays] = useState("30")
  const query = useQuery(() => adminApi.get("/dashboard", { from: daysAgo(Number(days) - 1), to: dayKey() }), [days], { every: 60000, event: GROCERY_EVENT })
  return (
    <Page
      title="Grocery Dashboard" subtitle="Orders, sales and what needs your attention"
      actions={<Select aria-label="Period" className="w-40" value={days} onChange={setDays} options={[["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"]]} />}
    >
      <Loaded query={query}>
        {(d) => {
          const w = d.waiting
          const waiting = [
            ["Orders without a rider", w.unassigned, "/orders?unassigned=true"],
            ["Returns to decide", w.returns, "/returns?returnStatus=requested,disputed"],
            ["New sellers", w.sellers, "/sellers?status=pending"],
            ["Products to approve", w.products, "/products?approvalStatus=pending"],
            ["Payout requests", w.withdrawals, "/payouts?status=pending", w.withdrawals ? money(w.withdrawalAmount) : ""],
            ["Reviews to check", w.reviews, "/reviews?status=pending"],
            ["Open tickets", w.tickets, "/tickets"],
          ]
          return (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Stat label="Orders today" value={count(d.todayOrders)} to={`${BASE}/orders`} />
                <Stat label={`Sales, last ${days} days`} value={money(d.summary.sales)} hint={`${count(d.summary.orders)} delivered orders`} />
                <Stat label="Commission earned" value={money(d.summary.commission)} hint={`${money(d.summary.fees)} more in fees`} />
                <Stat label="Platform profit" value={money(d.summary.platformProfit)} hint="After seller pay, rider pay and refunds" />
              </div>
              <div>
                <h2 className="mb-2 text-sm font-semibold text-slate-700">Waiting for you</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-7 gap-3">
                  {waiting.map(([label, value, to, hint]) => <Stat key={label} label={label} value={count(value)} hint={hint} to={`${BASE}${to}`} tone={value ? "alert" : ""} />)}
                </div>
              </div>
              <div className="grid lg:grid-cols-3 gap-4">
                <Card title="Sales per day" className="lg:col-span-2"><SalesChart days={d.days} from={d.from} to={d.to} /></Card>
                <Card title="All orders by status">
                  <ul className="space-y-1">
                    {ORDER_STATUSES.map((status) => (
                      <li key={status}>
                        <Link to={`${BASE}/orders?status=${status}`} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-gold-50">
                          <span className="text-slate-700">{STATUS[status][0]}</span><span className="font-semibold tabular-nums">{count(d.orders[status])}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 border-t border-border pt-3 text-xs text-slate-500">{count(d.sellerCount)} approved sellers, {count(d.productCount)} products</p>
                </Card>
              </div>
              <div className="grid lg:grid-cols-3 gap-4">
                <Card title="Latest orders" className="lg:col-span-2" flush>
                  <Table
                    rows={d.latest} onRow={(o) => navigate(`${BASE}/orders/${o._id}`)} empty={<Empty title="No orders yet" />}
                    columns={[
                      { title: "Order", cell: (o) => <><span className="font-semibold text-slate-900">{o.orderNumber}</span><span className="block text-xs text-slate-500">{formatDateTime(o.createdAt)}</span></> },
                      { title: "Shop", cell: (o) => o.sellerId?.shopName || "-" },
                      { title: "Status", cell: (o) => <Pill status={o.status} /> },
                      { title: "Total", right: true, cell: (o) => money(o.pricing.total) },
                    ]}
                  />
                </Card>
                <Card title="Best selling shops" flush>
                  <Table
                    rows={d.sellers.slice(0, 8)} rowKey={(s) => s.sellerId} empty={<Empty title="No sales yet" />}
                    columns={[{ title: "Shop", cell: (s) => s.shopName }, { title: "Sales", right: true, cell: (s) => money(s.sales) }]}
                  />
                </Card>
              </div>
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}
