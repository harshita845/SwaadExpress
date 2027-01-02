import { Link, useParams } from "react-router-dom"
import { FileText, Pencil, Store } from "lucide-react"
import { getMediaUrl } from "@/shared/utils/media"
import { adminApi } from "../../shared/api"
import { useFilters, useQuery } from "../../shared/hooks"
import { count, dayKey, daysAgo, formatDate, formatDateTime, money } from "../../shared/format"
import { Button, Card, ConfirmButton, Empty, Facts, Field, ListCard, Loaded, Page, Picture, Pill, Stat, TextInput } from "../../shared/ui"
import { DOCUMENT_NAMES } from "../../shared/ShopForm"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"

function Earnings({ id }) {
  const [f, setFilters] = useFilters({ from: daysAgo(29), to: dayKey() })
  const query = useQuery(() => adminApi.get(`/sellers/${id}/earnings`, f), [id, JSON.stringify(f)])
  return (
    <>
      <h2 className="text-base font-semibold text-slate-900">Earnings per order</h2>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No delivered orders in these days" />}
        filters={(
          <>
            <Field label="From"><TextInput type="date" value={f.from} max={f.to} onChange={(from) => setFilters({ from })} /></Field>
            <Field label="To"><TextInput type="date" value={f.to} min={f.from} onChange={(to) => setFilters({ to })} /></Field>
          </>
        )}
        columns={[
          { title: "Order", cell: (o) => <Link className="font-semibold text-slate-900 hover:text-gold-700" to={`${BASE}/orders/${o._id}`}>{o.orderNumber}</Link> },
          { title: "Delivered", cell: (o) => formatDateTime(o.deliveredAt) },
          { title: "Sales", right: true, cell: (o) => money(o.sales) },
          { title: "Commission", right: true, cell: (o) => money(o.commission) },
          { title: "Returns", right: true, cell: (o) => (o.reversal ? `-${money(o.reversal)}` : "-") },
          { title: "Shop earns", right: true, cell: (o) => <b>{money(o.earning)}</b> },
          { title: "State", cell: (o) => (o.state === "ready" ? <Pill label="Ready" tone="green" /> : <Pill label="On hold" tone="amber" />) },
        ]}
      />
    </>
  )
}

export default function SellerDetail() {
  const { id } = useParams()
  const query = useQuery(() => adminApi.get(`/sellers/${id}`), [id], { event: GROCERY_EVENT })
  const act = async (request) => {
    await request
    window.dispatchEvent(new Event(GROCERY_EVENT)) // reloads this page and the menu numbers
  }
  const s = query.data?.seller
  return (
    <Page
      back={`${BASE}/sellers`} title={s?.shopName || "Seller"} subtitle={s && `${s.ownerName}, joined ${formatDate(s.createdAt)}`}
      actions={s && !s.deletedAt && (
        <>
          {s.status !== "approved" && <ConfirmButton title={`Approve ${s.shopName}?`} body="The shop can then add products and take orders." done="Seller approved" onConfirm={() => act(adminApi.post(`/sellers/${id}/review`, { status: "approved" }))}>Approve</ConfirmButton>}
          {s.status === "pending" && <ConfirmButton variant="outline" danger title="Reject this application?" ask={{ label: "Reason, shown to the seller", required: true }} done="Application rejected" onConfirm={(reason) => act(adminApi.post(`/sellers/${id}/review`, { status: "rejected", reason }))}>Reject</ConfirmButton>}
          {s.status === "approved" && (
            <ConfirmButton
              variant="outline" danger={s.isActive} title={s.isActive ? `Switch off ${s.shopName}?` : `Switch on ${s.shopName}?`}
              body={s.isActive ? "The shop disappears for customers, and the seller and staff are signed out. Orders already accepted have to be finished or cancelled by you." : "The shop is visible to customers again and the seller can sign in."}
              done={s.isActive ? "Seller switched off" : "Seller switched on"} onConfirm={() => act(adminApi.patch(`/sellers/${id}`, { isActive: !s.isActive }))}
            >
              {s.isActive ? "Switch off" : "Switch on"}
            </ConfirmButton>
          )}
          {s.status === "approved" && <Button variant="outline" asChild><Link to={`${BASE}/sellers/${id}/counter`}><Store />Shop counter</Link></Button>}
          <Button variant="outline" asChild><Link to={`${BASE}/sellers/${id}/edit`}><Pencil />Edit</Link></Button>
        </>
      )}
    >
      <Loaded query={query}>
        {({ seller, balances, productCount, orders }) => {
          const done = orders.find((o) => o.status === "delivered")
          const [lng, lat] = seller.location.coordinates
          const documents = Object.entries(DOCUMENT_NAMES).filter(([key]) => seller.documents?.[key])
          return (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Stat label="Can be withdrawn" value={money(balances.available)} />
                <Stat label="On hold" value={money(balances.onHold)} hint="Return period not over" />
                <Stat label="Already paid" value={money(balances.withdrawn)} hint={balances.pending ? `${money(balances.pending)} requested` : ""} />
                <Stat label="Delivered orders" value={count(done?.count)} hint={`${money(done?.sales)} sales`} to={`${BASE}/orders?sellerId=${id}`} />
                <Stat label="Products" value={count(productCount)} to={`${BASE}/products?sellerId=${id}`} />
              </div>
              <div className="grid lg:grid-cols-3 gap-4">
                <Card title="Shop" actions={<span className="flex gap-1"><Pill status={seller.status} />{!seller.isActive && <Pill label="Switched off" tone="gray" />}</span>}>
                  <div className="mb-3 flex items-center gap-3"><Picture src={seller.logo} className="w-14 h-14" /><p className="text-sm text-slate-600">{seller.description || "No description"}</p></div>
                  <Facts rows={[["Phone", seller.phone], ["Email", seller.email], ["GSTIN", seller.gstin], ["Delivers within", `${seller.serviceRadiusKm} km`], ["Open now", seller.isOpen ? "Yes" : "Closed by the seller"], seller.useHours && ["Hours", `${seller.hours.open} to ${seller.hours.close}`], ["Rejected because", seller.status === "rejected" && seller.rejectionReason]]} />
                </Card>
                <Card title="Address">
                  <p className="text-sm text-slate-700">{[seller.address.line, seller.address.locality, seller.address.city, seller.address.state, seller.address.pincode].filter(Boolean).join(", ") || "-"}</p>
                  <a className="mt-2 inline-block text-sm text-gold-700 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${lat},${lng}`}>Open in Maps</a>
                  <h3 className="mt-4 mb-2 text-sm font-semibold text-slate-900">Documents</h3>
                  {documents.length ? (
                    <ul className="space-y-1 text-sm">{documents.map(([key, label]) => <li key={key}><a className="inline-flex items-center gap-2 text-gold-700 hover:underline" href={getMediaUrl(seller.documents[key])} target="_blank" rel="noreferrer"><FileText className="w-4 h-4" />{label}</a></li>)}</ul>
                  ) : <p className="text-sm text-slate-500">No documents uploaded.</p>}
                </Card>
                <Card title="Bank">
                  {seller.bank?.accountNumber || seller.bank?.upiId
                    ? <Facts rows={[["Account holder", seller.bank.accountHolder], ["Account number", seller.bank.accountNumber], ["IFSC", seller.bank.ifsc], ["Bank", seller.bank.bankName], ["UPI ID", seller.bank.upiId]]} />
                    : <p className="text-sm text-slate-500">The seller has not added bank details. They cannot ask for a payout until they do.</p>}
                </Card>
              </div>
              <Earnings id={id} />
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}
