import { Download } from "lucide-react"
import { adminApi } from "../../shared/api"
import Period from "../../shared/Period"
import { downloadCsv } from "../../shared/csv"
import { useFilters, useQuery } from "../../shared/hooks"
import { count, dayKey, daysAgo, formatDate, money } from "../../shared/format"
import { Button, Card, Empty, Loaded, Page, Stat, Table, Tabs } from "../../shared/ui"

const MONEY_COLUMNS = [
  ["sales", "Sales"], ["couponCost", "Coupons"], ["fees", "Fees"], ["tips", "Tips"], ["customerPaid", "Customers paid"], ["commission", "Commission"],
  ["sellerPay", "To shops"], ["riderPay", "To riders"], ["returnRefunds", "Return refunds"], ["platformProfit", "Platform profit"],
]

export default function Reports() {
  const [f, setFilters] = useFilters({ from: daysAgo(29), to: dayKey(), view: "days" })
  const query = useQuery(() => adminApi.get("/reports/sales", { from: f.from, to: f.to }), [f.from, f.to])
  const byShop = f.view === "sellers"
  const [nameKey, nameTitle] = byShop ? ["shopName", "Shop"] : ["date", "Day"]
  const rowsOf = (d) => (byShop ? d.sellers : [...d.days].reverse())

  const download = () => {
    const head = [nameTitle, "Orders", ...MONEY_COLUMNS.map(([, title]) => title)]
    const line = (name, r) => [name, r.orders, ...MONEY_COLUMNS.map(([key]) => r[key])]
    const rows = [head, ...rowsOf(query.data).map((r) => line(r[nameKey], r)), line("Total", query.data.summary)]
    downloadCsv(`grocery-${byShop ? "shops" : "days"}-${f.from}-to-${f.to}`, rows)
  }
  return (
    <Page title="Sales Report" subtitle="Delivered grocery orders, by the day they were delivered" actions={<Button variant="outline" disabled={!query.data?.summary.orders} onClick={download}><Download />Download CSV</Button>}>
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Period from={f.from} to={f.to} onChange={setFilters} />
        </div>
      </Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Stat label="Delivered orders" value={count(d.summary.orders)} />
              <Stat label="Sales" value={money(d.summary.sales)} hint={`${money(d.summary.customerPaid)} paid by customers`} />
              <Stat label="Commission and fees" value={money(d.summary.commission + d.summary.fees)} />
              <Stat label="Platform profit" value={money(d.summary.platformProfit)} hint="Customers paid, less refunds, shops and riders" />
            </div>
            <Tabs value={f.view} onChange={(view) => setFilters({ view })} tabs={[["days", "By day"], ["sellers", "By shop"]]} />
            <Card flush>
              <Table
                rows={rowsOf(d)} rowKey={(r) => r.sellerId || r.date} empty={<Empty title="No delivered orders in these days" />}
                columns={[
                  { title: nameTitle, cell: (r) => <span className="font-semibold text-slate-900 whitespace-nowrap">{byShop ? r.shopName || "Removed shop" : formatDate(`${r.date}T12:00:00+05:30`)}</span> },
                  { title: "Orders", right: true, cell: (r) => count(r.orders) },
                  ...MONEY_COLUMNS.map(([key, title]) => ({ title, right: true, cell: (r) => money(r[key]) })),
                ]}
              />
            </Card>
          </>
        )}
      </Loaded>
    </Page>
  )
}
