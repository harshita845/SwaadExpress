import { useNavigate } from "react-router-dom"
import { Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useFilters, useQuery } from "../../shared/hooks"
import { ORDER_STATUSES, PAYMENT, STATUS, formatDateTime, money, returnLabel } from "../../shared/format"
import { ConfirmButton, Empty, Field, ListCard, Page, Pill, SearchBox, Select, Tabs, TextInput } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"

export const ReturnPill = ({ status }) => { const [label, tone] = returnLabel(status); return <Pill label={label} tone={tone} /> }

const RETURN_TABS = [
  ["", "All"], ["requested,disputed", "To decide"], ["approved", "Looking for a rider"], ["pickup_assigned,picked_up", "On the way"],
  ["dropped", "At the shop"], ["refunded", "Refunded"], ["rejected", "Refused"],
]

/** The order list, and with `returns` the list of orders that have a return. */
export default function Orders({ returns = false }) {
  const navigate = useNavigate()
  const [f, setFilters] = useFilters()
  const query = useQuery(
    () => adminApi.get("/orders", {
      page: f.page, q: f.q, status: f.status, paymentMethod: f.paymentMethod, from: f.from, to: f.to, sellerId: f.sellerId,
      ...(returns ? { returns: "true", returnStatus: f.returnStatus } : { unassigned: f.unassigned }),
    }),
    [JSON.stringify(f), returns], { every: 20000, event: GROCERY_EVENT },
  )
  const tab = returns ? f.returnStatus || "" : f.unassigned ? "unassigned" : f.status || ""
  const pickTab = (key) => setFilters(returns ? { returnStatus: key } : key === "unassigned" ? { status: "", unassigned: "true" } : { status: key, unassigned: "" })
  return (
    <Page title={returns ? "Returns" : "Orders"} subtitle={returns ? "Items customers are sending back" : "Every grocery order, updated live"}>
      <Tabs value={tab} onChange={pickTab} tabs={returns ? RETURN_TABS : [["", "All"], ["unassigned", "No rider yet"], ...ORDER_STATUSES.map((s) => [s, STATUS[s][0]])]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(o) => navigate(`${BASE}/orders/${o._id}`)}
        empty={<Empty title={returns ? "No returns here" : "No orders here"}>Try another tab or clear the filters.</Empty>}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Order number, customer name or phone" />
            <Field label="Payment"><Select className="w-44" value={f.paymentMethod} onChange={(paymentMethod) => setFilters({ paymentMethod })} options={[["", "All payments"], ...Object.entries(PAYMENT)]} /></Field>
            <Field label="From"><TextInput type="date" value={f.from} max={f.to} onChange={(from) => setFilters({ from })} /></Field>
            <Field label="To"><TextInput type="date" value={f.to} min={f.from} onChange={(to) => setFilters({ to })} /></Field>
          </>
        )}
        columns={[
          { title: "Order", cell: (o) => <><span className="font-semibold text-slate-900">{o.orderNumber}</span><span className="block text-xs text-slate-500">{formatDateTime(o.createdAt)}</span></> },
          { title: "Customer", cell: (o) => <>{o.address.name || o.userId?.name || "-"}<span className="block text-xs text-slate-500">{o.address.phone || o.userId?.phone}</span></> },
          { title: "Shop", cell: (o) => o.sellerId?.shopName || "-" },
          ...(returns
            ? [{ title: "Refund", right: true, cell: (o) => money(o.return.refundAmount) }, { title: "Return", cell: (o) => <ReturnPill status={o.return.status} /> }]
            : [
              { title: "Rider", cell: (o) => o.dispatch.deliveryPartnerId?.name || (["accepted", "packed"].includes(o.status) ? <span className="font-medium text-amber-800">Searching</span> : "-") },
              { title: "Payment", cell: (o) => PAYMENT[o.payment.method] },
              { title: "Total", right: true, cell: (o) => money(o.pricing.total) },
              { title: "Status", cell: (o) => <span className="flex flex-wrap gap-1"><Pill status={o.status} />{o.return.status !== "none" && <ReturnPill status={o.return.status} />}</span> },
              {
                title: "",
                right: true,
                cell: (o) => (
                  <ConfirmButton
                    size="icon-sm"
                    variant="ghost"
                    danger
                    aria-label={`Delete ${o.orderNumber}`}
                    title={`Delete ${o.orderNumber}?`}
                    body="This permanently removes the order record from the list and reports."
                    confirmLabel="Delete"
                    done="Order deleted"
                    onConfirm={async () => {
                      await adminApi.del(`/orders/${o._id}`)
                      query.reload()
                      window.dispatchEvent(new Event(GROCERY_EVENT))
                    }}
                  >
                    <Trash2 />
                  </ConfirmButton>
                ),
              },
            ]),
        ]}
      />
    </Page>
  )
}
