import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { LifeBuoy, Phone, Printer } from "lucide-react"
import { cn } from "@food/utils/utils"
import { getMediaUrl } from "@/shared/utils/media"
import { printPackingSlip } from "../../Grocery/pos/receipt"
import { useAction, useQuery } from "../../Grocery/shared/hooks"
import { PAYMENT, STATUS, count, formatDateTime, money } from "../../Grocery/shared/format"
import { Button, Card, ConfirmButton, Facts, FormModal, Loaded, NumberInput, Page, Picture, Pill, Field, Table } from "../../Grocery/shared/ui"
import { BASE, SELLER_EVENT, refresh, sellerApi } from "../api"
import { useSession } from "../session"
import { ReturnPill } from "./Orders"

const BY = { SYSTEM: "Automatic", USER: "Customer", SELLER: "Shop", ADMIN: "SwaadExpress", DELIVERY_PARTNER: "Rider" }

/** The goods came back: how many of each can be sold again. */
function ReceivedModal({ order, onClose, onDone }) {
  const names = new Map(order.items.map((i) => [i._id, i]))
  const [back, setBack] = useState(() => Object.fromEntries(order.return.items.map((r) => [r.itemId, r.quantity])))
  const { busy, run } = useAction()
  const save = async () => {
    const restock = order.return.items.map((r) => ({ itemId: r.itemId, quantity: Math.min(r.quantity, Math.max(0, Math.floor(Number(back[r.itemId]) || 0))) }))
    const data = await run(() => sellerApi.post(`/orders/${order._id}/return/received`, { restock }), { done: "Return accepted. The customer is refunded" })
    if (data) onDone(data)
  }
  return (
    <FormModal open onClose={onClose} title="Items received" subtitle={`The customer gets ${money(order.return.refundAmount)} back and it is taken from your earning`} saveLabel="Accept return" onSave={save} busy={busy}>
      {order.return.items.map((r) => (
        <Field key={r.itemId} label={`${names.get(r.itemId)?.name}, ${r.quantity} came back`} hint="How many can be sold again? They go back into stock.">
          <NumberInput step="1" max={r.quantity} value={back[r.itemId]} onChange={(value) => setBack({ ...back, [r.itemId]: value })} />
        </Field>
      ))}
    </FormModal>
  )
}

function ReturnCard({ order, act, onReceived }) {
  const r = order.return
  const names = new Map(order.items.map((i) => [i._id, i]))
  return (
    <Card title="Return" actions={<ReturnPill status={r.status} />}>
      <ul className="mb-3 space-y-1 text-sm">{r.items.map((row) => <li key={row.itemId} className="flex justify-between gap-3"><span>{row.quantity} x {names.get(row.itemId)?.name}</span><span className="tabular-nums">{money(row.refund)}</span></li>)}</ul>
      <Facts rows={[["Refund", money(r.refundAmount), true], ["Reason", r.reason], ["Asked on", formatDateTime(r.requestedAt)], ["Note", r.note]]} />
      {r.images?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{r.images.map((src) => <a key={src} href={getMediaUrl(src)} target="_blank" rel="noreferrer"><Picture src={src} className="w-16 h-16" /></a>)}</div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {r.status === "requested" && (
          <>
            <ConfirmButton size="sm" title="Accept this return?" body="A rider collects the items from the customer and brings them to you." done="Return accepted" onConfirm={() => act("/return/decide", { approve: true })}>Accept return</ConfirmButton>
            <ConfirmButton size="sm" variant="outline" danger title="Refuse this return?" ask={{ label: "Reason, shown to the customer", required: true }} done="Return refused" onConfirm={(note) => act("/return/decide", { approve: false, note })}>Refuse</ConfirmButton>
          </>
        )}
        {r.status === "dropped" && (
          <>
            <Button size="sm" onClick={onReceived}>Items are fine</Button>
            <ConfirmButton size="sm" variant="outline" danger title="Report a problem?" body="SwaadExpress checks it and decides about the refund." ask={{ label: "What is wrong with the items?", required: true }} done="Sent to SwaadExpress" onConfirm={(note) => act("/return/dispute", { note })}>Report a problem</ConfirmButton>
          </>
        )}
      </div>
      {r.status === "dropped" && <p className="mt-2 text-xs text-slate-500">If you do nothing within 24 hours the customer is refunded.</p>}
    </Card>
  )
}

export default function OrderDetail() {
  const { id } = useParams()
  const { seller } = useSession()
  const [receiving, setReceiving] = useState(false)
  const query = useQuery(() => sellerApi.get(`/orders/${id}`), [id], { every: 20000, event: SELLER_EVENT })
  const act = async (path, body) => { query.setData(await sellerApi.post(`/orders/${id}${path}`, body)); refresh() }
  const o = query.data
  return (
    <Page
      back={`${BASE}/orders`} title={o?.orderNumber || "Order"} subtitle={o && `Placed ${formatDateTime(o.createdAt)}`}
      actions={o && (
        <>
          <Pill status={o.status} />
          <Button size="sm" variant="outline" onClick={() => printPackingSlip(o, seller)}><Printer />Packing slip</Button>
          <Button size="sm" variant="ghost" asChild><Link to={`${BASE}/help?orderId=${o._id}&number=${encodeURIComponent(o.orderNumber)}`}><LifeBuoy />Get help</Link></Button>
          {["placed", "accepted", "packed"].includes(o.status) && (
            <ConfirmButton variant="outline" danger title="Cancel this order?" confirmLabel="Cancel order" body="The customer is told and refunded. Cancelling often lowers your shop's place in the app." ask={{ label: "Reason, shown to the customer", required: true }} done="Order cancelled" onConfirm={(reason) => act("/cancel", { reason })}>Cancel order</ConfirmButton>
          )}
          {o.status === "placed" && <ConfirmButton title="Accept this order?" body="A rider is called right away. Start packing." done="Order accepted" onConfirm={() => act("/accept")}>Accept</ConfirmButton>}
          {o.status === "accepted" && <ConfirmButton title="Is everything packed?" body="The rider is told that the order is ready." done="Marked as packed" onConfirm={() => act("/packed")}>Mark packed</ConfirmButton>}
        </>
      )}
    >
      <Loaded query={query}>
        {(order) => (
          <div className="grid lg:grid-cols-3 gap-4 items-start">
            <div className="min-w-0 lg:col-span-2 space-y-4">
              <Card title={`Items (${count(order.items.reduce((n, i) => n + i.quantity, 0))})`} flush>
                <Table
                  rows={order.items}
                  columns={[
                    { title: "Item", cell: (i) => <div className="flex items-center gap-3"><Picture src={i.image} /><span className="min-w-0"><span className="block font-medium text-slate-900">{i.name}</span><span className="block text-xs text-slate-500">{i.variantName}</span></span></div> },
                    { title: "Qty", right: true, cell: (i) => <b>{i.quantity}</b> },
                    { title: "Price", right: true, cell: (i) => money(i.price) },
                    { title: "Amount", right: true, cell: (i) => money(i.lineTotal) },
                  ]}
                />
                <div className="border-t border-border p-4"><Facts rows={[["Items total", money(order.subtotal)], ["Commission", `-${money(order.commission)}`], ["You earn", money(order.earning), true], order.reversal > 0 && ["Taken back for returns", `-${money(order.reversal)}`], ["Paid out after", order.payoutAt && formatDateTime(order.payoutAt)]]} /></div>
              </Card>
              <Card title="Timeline">
                <ol className="relative ml-1.5 border-l border-gold-200 space-y-4">
                  {order.statusHistory.map((s, index) => (
                    <li key={`${s.status}-${s.at}`} className="relative pl-5">
                      <span className={cn("absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full", index === order.statusHistory.length - 1 ? "bg-gold-600" : "bg-gold-300")} />
                      <p className="text-sm font-semibold text-slate-900">{s.status === "placed" ? "Order placed" : STATUS[s.status]?.[0] || s.status}</p>
                      <p className="text-xs text-slate-500">{formatDateTime(s.at)} · {BY[s.byRole] || s.byRole}</p>
                      {s.note && <p className="text-sm text-slate-600">{s.note}</p>}
                    </li>
                  ))}
                </ol>
                {order.cancelReason && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Cancelled: {order.cancelReason}</p>}
              </Card>
            </div>
            <div className="min-w-0 space-y-4">
              {order.return && <ReturnCard order={order} act={act} onReceived={() => setReceiving(true)} />}
              <Card title="Customer">
                <p className="text-sm font-semibold text-slate-900">{order.customer.name}</p>
                <p className="text-sm text-slate-600">{order.customer.area} · {order.distanceKm} km away</p>
                <p className="mt-1 text-sm text-slate-600">{PAYMENT[order.paymentMethod]}</p>
                {order.instructions && <p className="mt-2 rounded-lg bg-gold-50 px-3 py-2 text-sm">{order.instructions}</p>}
              </Card>
              <Card title="Rider">
                {order.rider ? (
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-slate-900">{order.rider.name}</p>
                    <p className="text-slate-600">{[order.rider.vehicleType, order.rider.vehicleNumber].filter(Boolean).join(" · ")}</p>
                    {order.rider.phone && <a href={`tel:${order.rider.phone}`} className="inline-flex items-center gap-1 text-gold-700 hover:underline"><Phone className="w-3.5 h-3.5" />Call {order.rider.phone}</a>}
                    {order.riderArrivedAt && <p className="font-medium text-green-700">At your shop since {formatDateTime(order.riderArrivedAt)}</p>}
                  </div>
                ) : <p className="text-sm text-slate-500">{order.status === "placed" ? "A rider is called when you accept." : ["accepted", "packed"].includes(order.status) ? "Looking for a rider." : "No rider."}</p>}
              </Card>
            </div>
          </div>
        )}
      </Loaded>
      {receiving && <ReceivedModal order={o} onClose={() => setReceiving(false)} onDone={(data) => { setReceiving(false); query.setData(data); refresh() }} />}
    </Page>
  )
}
