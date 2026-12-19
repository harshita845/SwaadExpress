import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { Bike, Phone } from "lucide-react"
import { cn } from "@food/utils/utils"
import { adminApi } from "../../shared/api"
import { useAction, useQuery } from "../../shared/hooks"
import { PAYMENT, STATUS, formatDateTime, money } from "../../shared/format"
import { Button, Card, ConfirmButton, Empty, Facts, Loaded, Modal, Page, Picture, Pill, Spinner, Table } from "../../shared/ui"
import { getMediaUrl } from "@/shared/utils/media"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"
import { ReturnPill } from "./Orders"

const BY = { SYSTEM: "Automatic", USER: "Customer", SELLER: "Shop", ADMIN: "Admin", DELIVERY_PARTNER: "Rider", RIDER: "Rider" }
const Call = ({ phone }) => (phone ? <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-gold-700 hover:underline"><Phone className="w-3.5 h-3.5" />{phone}</a> : null)

function AssignModal({ orderId, kind, hasRider, onClose, onDone }) {
  const riders = useQuery(() => adminApi.get(`/orders/${orderId}/riders`, { kind }))
  const { busy, run } = useAction()
  const assign = async (deliveryPartnerId, key) => {
    const result = await run(() => adminApi.post(`/orders/${orderId}/assign`, { kind, deliveryPartnerId }), { key, done: deliveryPartnerId ? "Rider assigned" : "Looking for a rider again" })
    if (result) onDone(result)
  }
  return (
    <Modal
      open onClose={onClose} title={kind === "return" ? "Rider for the return" : "Rider for this order"} subtitle="Online riders, nearest first"
      footer={<Button variant="outline" busy={busy === "search"} disabled={Boolean(busy)} onClick={() => assign(null, "search")}>{hasRider ? "Remove rider and search again" : "Offer to nearby riders again"}</Button>}
    >
      {riders.loading && !riders.data ? <Spinner /> : !riders.data?.length ? <Empty title="No riders are online">{riders.error}</Empty> : (
        <ul className="divide-y divide-border">
          {riders.data.map((r) => (
            <li key={r._id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-slate-900">{r.name}</p>
                <p className="text-xs text-slate-500">{[r.phone, r.vehicleNumber, r.distanceKm === null ? "Location unknown" : `${r.distanceKm} km away`].filter(Boolean).join(" · ")}</p>
              </div>
              {r.isFull
                ? <span className="text-xs font-medium text-slate-500">At order limit</span>
                : <Button size="sm" busy={busy === r._id} disabled={Boolean(busy)} onClick={() => assign(r._id, r._id)}>Assign</Button>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function ReturnCard({ order, act, onAssign }) {
  const r = order.return
  const names = new Map(order.items.map((i) => [i._id, i]))
  const rider = r.dispatch?.deliveryPartnerId
  const canSettle = ["approved", "dropped", "disputed"].includes(r.status)
  return (
    <Card title="Return" actions={<ReturnPill status={r.status} />}>
      <ul className="mb-3 space-y-1 text-sm">
        {r.items.map((row) => (
          <li key={row.itemId} className="flex justify-between gap-3">
            <span>{row.quantity} x {names.get(row.itemId)?.name}</span><span className="tabular-nums">{money(row.refund)}</span>
          </li>
        ))}
      </ul>
      <Facts rows={[["Refund to wallet", money(r.refundAmount), true], ["Reason", r.reason], ["Asked on", formatDateTime(r.requestedAt)], ["Note", r.note], ["Rider", rider?.name], ["Refunded on", r.refundedAt && formatDateTime(r.refundedAt)]]} />
      {r.images.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{r.images.map((src) => <a key={src} href={getMediaUrl(src)} target="_blank" rel="noreferrer"><Picture src={src} className="w-16 h-16" /></a>)}</div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {r.status === "requested" && (
          <>
            <ConfirmButton size="sm" title="Approve this return?" body="A rider will collect the items. The customer is refunded after the shop checks them." done="Return approved" onConfirm={() => act("/return/decide", { approve: true })}>Approve</ConfirmButton>
            <ConfirmButton size="sm" variant="outline" danger title="Refuse this return?" ask={{ label: "Reason for the customer", required: true }} done="Return refused" onConfirm={(note) => act("/return/decide", { approve: false, note })}>Refuse</ConfirmButton>
          </>
        )}
        {["approved", "pickup_assigned"].includes(r.status) && <Button size="sm" variant="outline" onClick={() => onAssign("return")}><Bike />{rider ? "Change rider" : "Assign rider"}</Button>}
        {canSettle && (
          <>
            <ConfirmButton size="sm" title={`Refund ${money(r.refundAmount)}?`} body="The money goes to the customer's wallet now and is taken from the shop's earning. This cannot be undone." done="Customer refunded" onConfirm={() => act("/return/settle", { refund: true })}>Refund now</ConfirmButton>
            <ConfirmButton size="sm" variant="outline" danger title="Close without a refund?" ask={{ label: "Reason for the customer and the shop", required: true }} done="Return closed" onConfirm={(note) => act("/return/settle", { refund: false, note })}>Close without refund</ConfirmButton>
          </>
        )}
      </div>
    </Card>
  )
}

export default function OrderDetail() {
  const { id } = useParams()
  const [assigning, setAssigning] = useState("")
  const query = useQuery(() => adminApi.get(`/orders/${id}`), [id], { every: 15000, event: GROCERY_EVENT })
  const act = async (path, body) => {
    const data = await adminApi.post(`/orders/${id}${path}`, body)
    query.setData(data)
    window.dispatchEvent(new Event(GROCERY_EVENT))
    return data
  }
  const order = query.data?.order
  const status = order?.status
  const beforePickup = ["accepted", "packed"].includes(status) && !order.dispatch.pickedUpAt
  return (
    <Page
      back={`${BASE}/orders`} title={order ? order.orderNumber : "Order"}
      subtitle={order && `Placed ${formatDateTime(order.createdAt)}`}
      actions={order && (
        <>
          <Pill status={status} />
          {status === "out_for_delivery" && (
            <ConfirmButton variant="outline" title="Mark as delivered?" body={order.payment.method === "cod" ? `Only do this if the customer has the items. ${money(order.pricing.payable)} in cash will count as held by the rider.` : "Only do this if the customer has the items."} ask={{ label: "Note" }} done="Order completed" onConfirm={(note) => act("/complete", { note })}>Mark delivered</ConfirmButton>
          )}
          {["placed", "accepted", "packed", "out_for_delivery"].includes(status) && (
            <ConfirmButton variant="outline" danger title="Cancel this order?" confirmLabel="Cancel order" body="Items go back in stock, and anything already paid is refunded to the customer's wallet." ask={{ label: "Reason, shown to the customer", required: true }} done="Order cancelled" onConfirm={(reason) => act("/cancel", { reason })}>Cancel order</ConfirmButton>
          )}
        </>
      )}
    >
      <Loaded query={query}>
        {({ order: o, checkout }) => {
          const p = o.pricing
          const rider = o.dispatch.deliveryPartnerId
          return (
            <div className="grid lg:grid-cols-3 gap-4 items-start">
              <div className="min-w-0 lg:col-span-2 space-y-4">
                <Card title={`Items (${o.items.length})`} flush>
                  <Table
                    rows={o.items}
                    columns={[
                      { title: "Item", cell: (i) => <div className="flex items-center gap-3"><Picture src={i.image} /><span className="min-w-0"><span className="block font-medium text-slate-900">{i.name}</span><span className="block text-xs text-slate-500">{i.variantName}</span></span></div> },
                      { title: "Price", right: true, cell: (i) => <>{money(i.price)}{i.mrp > i.price && <span className="block text-xs text-slate-500 line-through">{money(i.mrp)}</span>}</> },
                      { title: "Qty", right: true, cell: (i) => i.quantity },
                      { title: "Commission", right: true, cell: (i) => money(i.commission) },
                      { title: "Amount", right: true, cell: (i) => money(i.lineTotal) },
                    ]}
                  />
                  <div className="grid sm:grid-cols-2 gap-x-10 gap-y-4 p-4 border-t border-border">
                    <div>
                      <h3 className="mb-2 text-xs font-semibold text-slate-500">Customer's bill</h3>
                      <Facts rows={[
                        ["Items", money(p.subtotal)], p.couponDiscount > 0 && [`Coupon ${checkout?.couponCode || ""}`, `-${money(p.couponDiscount)}`], ["Delivery", money(p.deliveryFee)],
                        p.handlingFee > 0 && ["Handling", money(p.handlingFee)], p.platformFee > 0 && ["Platform fee", money(p.platformFee)], p.tip > 0 && ["Tip", money(p.tip)], ["Total", money(p.total), true],
                        p.walletPaid > 0 && ["From wallet", money(p.walletPaid)], p.payable > 0 && [o.payment.method === "cod" ? (status === "delivered" ? "Cash collected" : "Cash to collect") : "Paid online", money(p.payable)],
                        o.refundedAmount > 0 && ["Refunded", money(o.refundedAmount), true],
                      ]} />
                    </div>
                    <div>
                      <h3 className="mb-2 text-xs font-semibold text-slate-500">Who earns what</h3>
                      <Facts rows={[
                        ["Commission", money(o.commission)], ["Shop earns", money(o.sellerEarning)], o.sellerReversal > 0 && ["Taken back for returns", `-${money(o.sellerReversal)}`],
                        ["Rider earns", money(o.riderEarning)], ["Paid out to shop after", o.sellerPayoutAt && formatDateTime(o.sellerPayoutAt)],
                      ]} />
                    </div>
                  </div>
                </Card>
                <Card title="Timeline">
                  <ol className="relative ml-1.5 border-l border-gold-200 space-y-4">
                    {o.statusHistory.map((s, index) => (
                      <li key={`${s.status}-${s.at}`} className="pl-5 relative">
                        <span className={cn("absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full", index === o.statusHistory.length - 1 ? "bg-gold-600" : "bg-gold-300")} />
                        <p className="text-sm font-semibold text-slate-900">{s.status === "placed" ? "Order placed" : STATUS[s.status]?.[0] || s.status}</p>
                        <p className="text-xs text-slate-500">{formatDateTime(s.at)} · {BY[s.byRole] || s.byRole}</p>
                        {s.note && <p className="text-sm text-slate-600">{s.note}</p>}
                      </li>
                    ))}
                  </ol>
                  {o.cancelReason && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Cancelled: {o.cancelReason}</p>}
                </Card>
              </div>
              <div className="min-w-0 space-y-4">
                {o.return.status !== "none" && <ReturnCard order={o} act={act} onAssign={setAssigning} />}
                <Card title="Customer">
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-slate-900">{o.address.name || o.userId?.name}</p>
                    <Call phone={o.address.phone || o.userId?.phone} />
                    <p className="text-slate-600">{[o.address.line, o.address.landmark, o.address.city, o.address.pincode].filter(Boolean).join(", ")}</p>
                    <a className="text-gold-700 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${o.address.lat},${o.address.lng}`}>Open in Maps</a>
                    {o.instructions && <p className="mt-2 rounded-lg bg-gold-50 px-3 py-2">{o.instructions}</p>}
                  </div>
                </Card>
                <Card title="Shop">
                  <div className="space-y-1 text-sm">
                    <Link to={`${BASE}/sellers/${o.sellerId?._id}`} className="font-semibold text-slate-900 hover:text-gold-700 hover:underline">{o.sellerId?.shopName || "-"}</Link>
                    <p><Call phone={o.sellerId?.phone} /></p>
                  </div>
                </Card>
                <Card title="Rider" actions={beforePickup && <Button size="sm" variant="outline" onClick={() => setAssigning("delivery")}><Bike />{rider ? "Change" : "Assign"}</Button>}>
                  {rider ? (
                    <div className="space-y-2 text-sm">
                      <p className="font-semibold text-slate-900">{rider.name}</p>
                      <Call phone={rider.phone} />
                      <Facts rows={[["Accepted", o.dispatch.acceptedAt && formatDateTime(o.dispatch.acceptedAt)], ["At the shop", o.dispatch.reachedPickupAt && formatDateTime(o.dispatch.reachedPickupAt)], ["Picked up", o.dispatch.pickedUpAt && formatDateTime(o.dispatch.pickedUpAt)]]} />
                    </div>
                  ) : <p className="text-sm text-slate-500">{beforePickup ? `Looking for a rider. Offered to ${o.dispatch.offeredTo.length} so far.` : status === "placed" ? "A rider is called once the shop accepts." : "No rider."}</p>}
                  <p className="mt-2 text-xs text-slate-500">{o.distanceKm} km from shop to customer</p>
                </Card>
                <Card title="Payment">
                  <Facts rows={[["Method", PAYMENT[o.payment.method]], ["Status", <Pill key="s" status={o.payment.status} />], ["Razorpay payment", checkout?.payment.gatewayPaymentId], checkout?.orderIds.length > 1 && ["Orders paid together", checkout.orderIds.length]]} />
                </Card>
              </div>
            </div>
          )
        }}
      </Loaded>
      {assigning && <AssignModal orderId={id} kind={assigning} hasRider={Boolean(assigning === "return" ? order?.return.dispatch.deliveryPartnerId : order?.dispatch.deliveryPartnerId)} onClose={() => setAssigning("")} onDone={(data) => { setAssigning(""); query.setData(data) }} />}
    </Page>
  )
}
