import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { Printer, Undo2 } from "lucide-react"
import { toast } from "sonner"
import Period from "../shared/Period"
import { useFilters, useQuery } from "../shared/hooks"
import { count, dayKey, daysAgo, formatDateTime, money } from "../shared/format"
import { Button, Card, ConfirmButton, Empty, Facts, Field, FormModal, ListCard, Loaded, NumberInput, Page, Pill, SearchBox, Select, Table, Toggle } from "../shared/ui"
import { MODES, sizeName, usePos } from "./context"
import { TILL_KEY, newBill, readDraft, saveDraft } from "./draft"
import { exchangeValue } from "./math"
import { printBill } from "./receipt"

const paidWith = (bill) => [...new Set(bill.payments.map((p) => MODES[p.mode]))].join(", ") || "-"
const BillPill = ({ bill }) => (bill.status === "cancelled" ? <Pill status="cancelled" /> : bill.exchangeOf ? <Pill label="Exchange" tone="bronze" /> : <Pill label="Paid" tone="green" />)
const left = (item) => Math.round((item.quantity - item.returnedQuantity) * 1000) / 1000

export function Bills() {
  const { api, base } = usePos()
  const navigate = useNavigate()
  const [f, setFilters] = useFilters({ from: daysAgo(6), to: dayKey() })
  const query = useQuery(() => api.get("/bills", f), [JSON.stringify(f)])
  return (
    <Page title="Bills">
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(b) => navigate(`${base}/bills/${b._id}`)} empty={<Empty title="No bills found" />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Bill number, name or phone" />
            {!f.q && <Period from={f.from} to={f.to} onChange={setFilters} />}
            <Field label="Status"><Select className="w-36" value={f.status} onChange={(status) => setFilters({ status })} options={[["", "All"], ["completed", "Paid"], ["cancelled", "Cancelled"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Bill", cell: (b) => <Link onClick={(e) => e.stopPropagation()} to={`${base}/bills/${b._id}`} className="font-semibold text-slate-900 hover:text-gold-700">{b.invoiceNumber}</Link> },
          { title: "Time", cell: (b) => formatDateTime(b.billedAt) },
          { title: "Customer", cell: (b) => <>{b.customerName}{b.customerPhone && <span className="block text-xs text-slate-500">{b.customerPhone}</span>}</> },
          { title: "Items", right: true, cell: (b) => b.items.length },
          { title: "Paid with", cell: paidWith },
          { title: "Total", right: true, cell: (b) => <b>{money(b.total)}</b> },
          { title: "Billed by", cell: (b) => b.byName },
          { title: "Status", cell: (b) => <BillPill bill={b} /> },
        ]}
      />
    </Page>
  )
}

/** Chooses what comes back. The till then opens with its value set against the new bill. */
function ExchangeModal({ bill, onClose, onStart }) {
  const items = bill.items.filter((i) => left(i) > 0)
  const [back, setBack] = useState({})
  const [restock, setRestock] = useState({})
  const chosen = items.filter((i) => Number(back[i._id]) > 0).map((i) => ({ itemId: i._id, quantity: Number(back[i._id]), restock: Boolean(i.productId) && restock[i._id] !== false }))
  const start = () => {
    if (!chosen.length) { toast.error("Enter how many are coming back"); return }
    onStart({ bill: { _id: bill._id, invoiceNumber: bill.invoiceNumber, subtotal: bill.subtotal, billDiscount: bill.billDiscount, items: bill.items }, items: chosen })
  }
  return (
    <FormModal open onClose={onClose} title="Exchange or return" subtitle="Enter how many of each item are coming back" saveLabel="Open the till" onSave={start}>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i._id} className="py-3 first:pt-0">
            <Field label={sizeName(i)} hint={`Up to ${count(left(i))}, sold at ${money(i.price)}`}><NumberInput max={left(i)} value={back[i._id] ?? ""} onChange={(value) => setBack({ ...back, [i._id]: value })} /></Field>
            {i.productId && Number(back[i._id]) > 0 && <div className="mt-2"><Toggle label="Can be sold again" hint="Puts it back in stock" checked={restock[i._id] !== false} onChange={(on) => setRestock({ ...restock, [i._id]: on })} /></div>}
          </li>
        ))}
      </ul>
      <p className="flex justify-between text-base font-bold text-slate-900"><span>Worth</span><span>{money(exchangeValue({ bill, items: chosen }))}</span></p>
      <p className="text-xs text-slate-500">Add the new items on the till, or none to give the money back.</p>
    </FormModal>
  )
}

export function BillDetail() {
  const { id } = useParams()
  const { api, base, shop, can } = usePos()
  const navigate = useNavigate()
  const [exchanging, setExchanging] = useState(false)
  const query = useQuery(() => api.get(`/bills/${id}`), [id])
  const settings = useQuery(() => api.get("/settings"))
  const bill = query.data
  const open = bill?.status === "completed" && can("pos")
  const startExchange = (exchange) => {
    const key = TILL_KEY(shop._id)
    if (readDraft(key).lines.length) { toast.error("Finish, hold or clear the bill on the till first"); return }
    const customer = bill.customerId ? { _id: bill.customerId, name: bill.customerName, phone: bill.customerPhone } : null
    saveDraft(key, newBill({ exchange, customer, ...(customer ? {} : { customerName: bill.customerName === "Walk-in customer" ? "" : bill.customerName, customerPhone: bill.customerPhone }) }))
    navigate(`${base}/till`)
  }
  return (
    <Page
      back={`${base}/bills`} title={bill?.invoiceNumber || "Bill"} subtitle={bill && `${formatDateTime(bill.billedAt)}, by ${bill.byName}`}
      actions={bill && (
        <>
          <BillPill bill={bill} />
          <Button variant="outline" disabled={!settings.data} onClick={() => printBill(bill, shop, settings.data)}><Printer />Print</Button>
          {open && bill.items.some((i) => left(i) > 0) && <Button variant="outline" onClick={() => setExchanging(true)}><Undo2 />Exchange or return</Button>}
          {open && !bill.exchangeOf && !bill.items.some((i) => i.returnedQuantity > 0) && (
            <ConfirmButton variant="outline" danger title={`Cancel ${bill.invoiceNumber}?`} confirmLabel="Cancel bill" body="The items go back in stock and any credit is taken off the customer's account. Give back money already paid yourself." ask={{ label: "Reason", required: true }} done="Bill cancelled" onConfirm={async (reason) => query.setData(await api.post(`/bills/${id}/cancel`, { reason }))}>Cancel bill</ConfirmButton>
          )}
        </>
      )}
    >
      <Loaded query={query}>
        {(b) => (
          <div className="grid lg:grid-cols-3 gap-4 items-start">
            <Card title="Items" flush className="lg:col-span-2">
              <Table
                rows={b.items} empty={<Empty title="Nothing new was sold">Only goods were taken back on this bill.</Empty>}
                columns={[
                  { title: "Item", cell: (i) => <>{sizeName(i)}{i.returnedQuantity > 0 && <span className="block text-xs text-slate-500">{count(i.returnedQuantity)} came back</span>}</> },
                  { title: "Price", right: true, cell: (i) => money(i.price) },
                  { title: "Qty", right: true, cell: (i) => count(i.quantity) },
                  { title: "Discount", right: true, cell: (i) => (i.discount ? `-${money(i.discount)}` : "-") },
                  { title: "Amount", right: true, cell: (i) => money(i.lineTotal) },
                ]}
              />
            </Card>
            <div className="min-w-0 space-y-4">
              <Card title="Payment">
                <Facts rows={[
                  ["Subtotal", money(b.subtotal)], b.billDiscount > 0 && ["Discount", `-${money(b.billDiscount)}`], b.exchangeCredit > 0 && ["Goods taken back", `-${money(b.exchangeCredit)}`], b.roundOff !== 0 && ["Round off", money(b.roundOff)],
                  [b.total < 0 ? "Given back" : "Total", money(Math.abs(b.total)), true], ...b.payments.map((p) => [MODES[p.mode], money(p.amount)]), b.gstTotal !== 0 && ["GST included", money(b.gstTotal)],
                  b.exchangeOf && ["First bill", <Link key="first" className="text-gold-700 hover:underline" to={`${base}/bills/${b.exchangeOf}`}>Open</Link>],
                ]} />
              </Card>
              <Card title="Customer">
                <p className="text-sm font-semibold text-slate-900">{b.customerId ? <Link className="hover:text-gold-700 hover:underline" to={`${base}/customers/${b.customerId}`}>{b.customerName}</Link> : b.customerName}</p>
                <p className="text-sm text-slate-600">{b.customerPhone}</p>
                {b.cancelReason && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Cancelled: {b.cancelReason}</p>}
              </Card>
            </div>
          </div>
        )}
      </Loaded>
      {exchanging && <ExchangeModal bill={bill} onClose={() => setExchanging(false)} onStart={startExchange} />}
    </Page>
  )
}
