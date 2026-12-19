import { Download } from "lucide-react"
import Period from "../shared/Period"
import SalesChart from "../shared/SalesChart"
import { downloadCsv } from "../shared/csv"
import { useFilters, useQuery } from "../shared/hooks"
import { count, dayKey, daysAgo, formatDate, money } from "../shared/format"
import { Button, Card, Empty, Facts, Field, Loaded, Page, Pill, Select, Stat, Table, Tabs, TextInput } from "../shared/ui"
import { MODES, usePos } from "./context"

const nameOf = (r) => [r.name, r.variant || r.variantName].filter(Boolean).join(", ")
const Save = ({ onClick, disabled }) => <Button size="sm" variant="outline" disabled={disabled} onClick={onClick}><Download />CSV</Button>

function Sales({ f, setFilters }) {
  const { api } = usePos()
  const query = useQuery(() => api.get("/reports/sales", { from: f.from, to: f.to }), [f.from, f.to])
  const download = () => downloadCsv(`counter-sales-${f.from}-to-${f.to}`, [["Product", "Quantity", "Sales", "Cost", "Profit"], ...query.data.products.map((p) => [nameOf(p), p.quantity, p.sales, p.cost, p.profit])])
  return (
    <>
      <Card><div className="flex flex-wrap items-end gap-3"><Period from={f.from} to={f.to} onChange={setFilters} /></div></Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Stat label="Sales" value={money(d.summary.sales)} hint={`${count(d.summary.bills)} bills`} />
              <Stat label="Average bill" value={money(d.summary.bills ? d.summary.sales / d.summary.bills : 0)} />
              <Stat label="Discounts" value={money(d.summary.discount)} />
              <Stat label="GST included" value={money(d.summary.gst)} />
            </div>
            <Card title="Sales per day"><SalesChart days={d.days} from={d.from} to={d.to} unit="bill" empty="No bills in these days" /></Card>
            <div className="grid lg:grid-cols-2 gap-4 items-start">
              <Card title="Paid with">{d.payments.length ? <Facts rows={d.payments.map((p) => [MODES[p.mode], money(p.amount)])} /> : <Empty title="No payments" />}</Card>
              <Card title="Billed by" flush><Table rowKey={(s) => s.name} rows={d.staff} columns={[{ title: "Name", cell: (s) => s.name }, { title: "Bills", right: true, cell: (s) => count(s.bills) }, { title: "Sales", right: true, cell: (s) => money(s.sales) }]} /></Card>
            </div>
            <Card title="Products sold" flush actions={<Save disabled={!d.products.length} onClick={download} />}>
              <Table
                rows={d.products} rowKey={(p) => `${p.productId}-${p.name}-${p.variant}`}
                columns={[{ title: "Product", cell: nameOf }, { title: "Quantity", right: true, cell: (p) => count(p.quantity) }, { title: "Sales", right: true, cell: (p) => money(p.sales) }, { title: "Cost", right: true, cell: (p) => money(p.cost) }, { title: "Profit", right: true, cell: (p) => <b className={p.profit < 0 ? "text-red-700" : ""}>{money(p.profit)}</b> }]}
              />
            </Card>
          </>
        )}
      </Loaded>
    </>
  )
}

function Gst({ f, setFilters }) {
  const { api } = usePos()
  const query = useQuery(() => api.get("/reports/gst", { from: f.from, to: f.to }), [f.from, f.to])
  const columns = (hsn) => [
    { title: "GST rate", cell: (r) => `${r.rate}%` }, ...(hsn ? [{ title: "HSN", cell: (r) => r.hsnCode || "-" }] : []), { title: "Without GST", right: true, cell: (r) => money(r.taxable) },
    { title: "CGST", right: true, cell: (r) => money(r.cgst) }, { title: "SGST", right: true, cell: (r) => money(r.sgst) }, { title: "With GST", right: true, cell: (r) => money(r.amount) },
  ]
  const download = () => downloadCsv(`counter-gst-${f.from}-to-${f.to}`, [
    ["Type", "GST rate", "HSN", "Without GST", "CGST", "SGST", "With GST"],
    ...query.data.sales.map((r) => ["Sale", r.rate, r.hsnCode, r.taxable, r.cgst, r.sgst, r.amount]), ...query.data.purchases.map((r) => ["Purchase", r.rate, "", r.taxable, r.cgst, r.sgst, r.amount]),
  ])
  return (
    <>
      <Card><div className="flex flex-wrap items-end gap-3"><Period from={f.from} to={f.to} onChange={setFilters} /></div></Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <div className="grid sm:grid-cols-3 gap-3"><Stat label="GST in sales" value={money(d.collected)} /><Stat label="GST in purchases" value={money(d.paid)} /><Stat label="Difference" value={money(d.payable)} /></div>
            <Card title="Counter sales" flush actions={<Save disabled={!d.sales.length && !d.purchases.length} onClick={download} />}><Table rows={d.sales} rowKey={(r) => `${r.rate}-${r.hsnCode}`} columns={columns(true)} /></Card>
            <Card title="Purchases" flush><Table rows={d.purchases} rowKey={(r) => r.rate} columns={columns(false)} /></Card>
            <p className="text-xs text-slate-500">Only counter bills and purchases are counted here. Online orders are not included.</p>
          </>
        )}
      </Loaded>
    </>
  )
}

function Stock({ f, setFilters }) {
  const { api } = usePos()
  const query = useQuery(() => api.get("/reports/stock", { expiryDays: f.expiryDays }), [f.expiryDays])
  const shared = [{ title: "Product", cell: nameOf }, { title: "Rack", cell: (r) => r.rackCode || "-" }, { title: "In stock", right: true, cell: (r) => <b className={r.stock <= 0 ? "text-red-700" : ""}>{count(r.stock)}</b> }]
  return (
    <Loaded query={query}>
      {(d) => (
        <>
          <div className="grid sm:grid-cols-3 gap-3"><Stat label="Products" value={count(d.productCount)} /><Stat label="Stock at buying price" value={money(d.costValue)} /><Stat label="Stock at selling price" value={money(d.saleValue)} /></div>
          <Card title={`To order again (${d.reorder.length})`} flush actions={<Save disabled={!d.reorder.length} onClick={() => downloadCsv(`reorder-${dayKey()}`, [["Product", "Rack", "In stock", "Warn below"], ...d.reorder.map((r) => [nameOf(r), r.rackCode, r.stock, r.lowStockAt])])} />}>
            <Table rows={d.reorder} rowKey={(r) => r.variantId} empty={<Empty title="Everything is well stocked" />} columns={[...shared, { title: "Warn below", right: true, cell: (r) => count(r.lowStockAt) }]} />
          </Card>
          <Card title="Expiring soon" flush actions={<Select aria-label="Expiring within" className="w-40" value={f.expiryDays} onChange={(expiryDays) => setFilters({ expiryDays })} options={[["7", "Next 7 days"], ["30", "Next 30 days"], ["90", "Next 90 days"]]} />}>
            <Table rows={d.expiring} rowKey={(r) => r.variantId} empty={<Empty title="Nothing expires soon" />} columns={[...shared, { title: "Use before", cell: (r) => <span className="flex items-center gap-2">{formatDate(r.expiresAt)}{r.expired && <Pill label="Expired" tone="red" />}</span> }]} />
          </Card>
        </>
      )}
    </Loaded>
  )
}

const Part = ({ title, rows }) => <Card title={title}>{rows.length ? <Facts rows={rows} /> : <p className="text-sm text-slate-500">None</p>}</Card>

function DayClose({ f, setFilters }) {
  const { api } = usePos()
  const query = useQuery(() => api.get("/reports/day-close", { date: f.date }), [f.date])
  const modes = (amounts) => Object.keys(MODES).filter((m) => amounts[m]).map((m) => [MODES[m], money(amounts[m])])
  return (
    <>
      <Card><Field label="Day" className="w-48"><TextInput type="date" max={dayKey()} value={f.date} onChange={(date) => date && setFilters({ date })} /></Field></Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <div className="grid sm:grid-cols-3 gap-3"><Stat label="Cash taken" value={money(d.cashIn)} hint="Cash bills and cash from credit customers" /><Stat label="Paid for purchases" value={money(d.purchasesPaid)} /><Stat label="Paid to suppliers" value={money(Object.values(d.toSuppliers).reduce((a, b) => a + b, 0))} /></div>
            <div className="grid md:grid-cols-3 gap-4 items-start">
              <Part title="Bills paid with" rows={modes(d.payments)} />
              <Part title="Received from credit customers" rows={modes(d.fromCustomers)} />
              <Part title="Paid to suppliers" rows={modes(d.toSuppliers)} />
            </div>
          </>
        )}
      </Loaded>
    </>
  )
}

const VIEWS = { sales: ["Sales", Sales, ["reports"]], gst: ["GST", Gst, ["reports"]], stock: ["Stock", Stock, ["reports", "stock"]], "day-close": ["Day close", DayClose, ["reports", "pos"]] }

export default function Reports() {
  const { can } = usePos()
  const tabs = Object.entries(VIEWS).filter(([, [, , permissions]]) => permissions.some(can))
  const [f, setFilters] = useFilters({ view: tabs[0][0], from: daysAgo(6), to: dayKey(), date: dayKey(), expiryDays: "30" })
  const [, View] = (tabs.find(([key]) => key === f.view) || tabs[0])[1]
  return (
    <Page title="Counter reports">
      <Tabs value={f.view} onChange={(view) => setFilters({ view })} tabs={tabs.map(([key, [label]]) => [key, label])} />
      <View f={f} setFilters={setFilters} />
    </Page>
  )
}
