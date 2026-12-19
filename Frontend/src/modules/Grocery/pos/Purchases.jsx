import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import Period from "../shared/Period"
import { useAction, useFilters, useQuery } from "../shared/hooks"
import { count, dayKey, daysAgo, formatDate, money } from "../shared/format"
import { Button, Card, ConfirmButton, Empty, Facts, Field, ListCard, Loaded, NumberInput, Page, Pill, Select, Table, TextInput } from "../shared/ui"
import { sizeName, usePos } from "./context"
import { add, less, round2 } from "./math"
import { ItemSearch, PartyPicker } from "./pickers"

const PurchasePill = ({ status }) => (status === "completed" ? <Pill label="Received" tone="green" /> : <Pill status={status} />)

export function Purchases() {
  const { api, base } = usePos()
  const navigate = useNavigate()
  const [f, setFilters] = useFilters({ from: daysAgo(29), to: dayKey() })
  const query = useQuery(() => api.get("/purchases", f), [JSON.stringify(f)])
  return (
    <Page title="Purchases" subtitle="Stock bought from suppliers" actions={<Button asChild><Link to={`${base}/purchases/new`}><Plus />Add purchase</Link></Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(p) => navigate(`${base}/purchases/${p._id}`)} empty={<Empty title="No purchases in these days" />}
        filters={(
          <>
            <Period from={f.from} to={f.to} onChange={setFilters} />
            <Field label="Status"><Select className="w-36" value={f.status} onChange={(status) => setFilters({ status })} options={[["", "All"], ["draft", "Draft"], ["completed", "Received"], ["cancelled", "Cancelled"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Date", cell: (p) => formatDate(p.purchasedAt) },
          { title: "Supplier", cell: (p) => <span className="font-semibold text-slate-900">{p.supplierName || "No supplier"}</span> },
          { title: "Invoice", cell: (p) => p.invoiceNumber || "-" },
          { title: "Items", right: true, cell: (p) => p.items.length },
          { title: "Total", right: true, cell: (p) => <b>{money(p.total)}</b> },
          { title: "Paid", right: true, cell: (p) => money(p.paid) },
          { title: "Status", cell: (p) => <PurchasePill status={p.status} /> },
        ]}
      />
    </Page>
  )
}

const today = () => dayKey()
const fromSaved = (p) => ({
  supplier: p.supplierId ? { _id: p.supplierId, name: p.supplierName } : null, invoiceNumber: p.invoiceNumber, day: dayKey(p.purchasedAt), note: p.note, paid: p.paid || "",
  items: p.items.map((i) => ({ productId: i.productId, variantId: i.variantId, name: i.name, quantity: i.quantity, rate: i.rate, gstRate: i.gstRate })),
})

function PurchaseForm({ saved }) {
  const { api, base } = usePos()
  const navigate = useNavigate()
  const [v, setV] = useState(() => (saved ? fromSaved(saved) : { supplier: null, invoiceNumber: "", day: today(), note: "", paid: "", items: [] }))
  const set = (changes) => setV((now) => ({ ...now, ...changes }))
  const { busy, run } = useAction()
  const setItem = (variantId, changes) => setV((now) => ({ ...now, items: now.items.map((i) => (i.variantId === variantId ? { ...i, ...changes } : i)) }))
  const pick = (item) => setV((now) => (now.items.some((i) => i.variantId === item.variantId)
    ? { ...now, items: now.items.map((i) => (i.variantId === item.variantId ? { ...i, quantity: Number(i.quantity || 0) + 1 } : i)) }
    : { ...now, items: [...now.items, { productId: item.productId, variantId: item.variantId, name: sizeName(item), quantity: 1, rate: item.purchaseRate || "", gstRate: item.gstRate }] }))
  const total = add(0, ...v.items.map((i) => round2(Number(i.quantity || 0) * Number(i.rate || 0))))
  const save = async (complete) => {
    if (!v.items.length) { toast.error("Add at least one product"); return }
    if (v.items.some((i) => !(Number(i.quantity) > 0) || i.rate === "")) { toast.error("Enter a quantity and a price for every product"); return }
    const body = {
      supplierId: v.supplier?._id || null, invoiceNumber: v.invoiceNumber, note: v.note, paid: Number(v.paid) || 0, complete,
      purchasedAt: v.day === today() ? new Date().toISOString() : new Date(`${v.day}T12:00:00+05:30`).toISOString(),
      items: v.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: Number(i.quantity), rate: Number(i.rate), gstRate: Number(i.gstRate) || 0 })),
    }
    const done = await run(() => (saved ? api.put(`/purchases/${saved._id}`, body) : api.post("/purchases", body)), { key: complete ? "complete" : "draft", done: complete ? "Stock added" : "Draft saved" })
    if (done) navigate(`${base}/purchases`, { replace: true })
  }
  return (
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <Card title="Products" className="lg:col-span-2">
        <ItemSearch onPick={pick} />
        {!v.items.length ? <Empty title="No products yet">Scan or search for what was bought.</Empty> : (
          <ul className="mt-4 divide-y divide-border">
            {v.items.map((i) => (
              <li key={i.variantId} className="grid grid-cols-3 sm:grid-cols-[minmax(0,1fr)_90px_110px_90px_100px_auto] items-end gap-3 py-3">
                <p className="col-span-3 sm:col-span-1 self-center text-sm font-semibold text-slate-900">{i.name}</p>
                <Field label="Quantity"><NumberInput value={i.quantity} onChange={(quantity) => setItem(i.variantId, { quantity })} /></Field>
                <Field label="Price each"><NumberInput prefix="₹" value={i.rate} onChange={(rate) => setItem(i.variantId, { rate })} /></Field>
                <Field label="GST"><NumberInput max="100" suffix="%" className="pr-8" value={i.gstRate} onChange={(gstRate) => setItem(i.variantId, { gstRate })} /></Field>
                <p className="col-span-2 sm:col-span-1 py-2 text-sm font-bold sm:text-right tabular-nums">{money(Number(i.quantity || 0) * Number(i.rate || 0))}</p>
                <Button variant="ghost" size="icon" className="justify-self-end" aria-label={`Remove ${i.name}`} onClick={() => set({ items: v.items.filter((x) => x.variantId !== i.variantId) })}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">Prices include GST. The price becomes the buying price of the product.</p>
      </Card>
      <Card title="Purchase">
        <div className="space-y-3">
          <Field group label="Supplier"><PartyPicker kind="supplier" value={v.supplier} onChange={(supplier) => set({ supplier })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Invoice number"><TextInput maxLength={60} value={v.invoiceNumber} onChange={(invoiceNumber) => set({ invoiceNumber })} /></Field>
            <Field label="Date"><TextInput type="date" required max={today()} value={v.day} onChange={(day) => day && set({ day })} /></Field>
          </div>
          <Field label="Note"><TextInput maxLength={300} value={v.note} onChange={(note) => set({ note })} /></Field>
          <Field label="Paid now" hint={total > 0 && less(total, Number(v.paid || 0)) > 0 ? `${money(less(total, Number(v.paid || 0)))} will be owed to the supplier` : ""}><NumberInput prefix="₹" value={v.paid} onChange={(paid) => set({ paid })} /></Field>
          <p className="flex justify-between text-xl font-bold text-slate-900"><span>Total</span><span>{money(total)}</span></p>
          <Button size="lg" className="w-full" busy={busy === "complete"} disabled={Boolean(busy)} onClick={() => save(true)}>Receive and add to stock</Button>
          <Button variant="outline" size="lg" className="w-full" busy={busy === "draft"} disabled={Boolean(busy)} onClick={() => save(false)}>Save as draft</Button>
        </div>
      </Card>
    </div>
  )
}

const PurchaseView = ({ purchase: p }) => {
  const { base, can } = usePos()
  return (
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <Card title="Products" flush className="lg:col-span-2">
        <Table
          rows={p.items} rowKey={(i) => i.variantId}
          columns={[{ title: "Product", cell: (i) => i.name }, { title: "Qty", right: true, cell: (i) => count(i.quantity) }, { title: "Price", right: true, cell: (i) => money(i.rate) }, { title: "GST", right: true, cell: (i) => `${i.gstRate}%` }, { title: "Amount", right: true, cell: (i) => money(i.lineTotal) }]}
        />
      </Card>
      <Card title="Purchase">
        <Facts rows={[
          ["Supplier", p.supplierId && (can("parties") || can("pos")) ? <Link key="s" className="text-gold-700 hover:underline" to={`${base}/suppliers/${p.supplierId}`}>{p.supplierName}</Link> : p.supplierName || "None"],
          ["Invoice", p.invoiceNumber], ["Date", formatDate(p.purchasedAt)], ["Added by", p.byName], ["Note", p.note], ["GST included", money(p.gstTotal)], ["Total", money(p.total), true], ["Paid", money(p.paid)], p.total > p.paid && ["Bought on credit", money(less(p.total, p.paid))],
        ]} />
      </Card>
    </div>
  )
}

export function PurchaseEdit() {
  const { id } = useParams()
  const { api, base } = usePos()
  const isNew = id === "new"
  const query = useQuery(() => (isNew ? Promise.resolve({ status: "new" }) : api.get(`/purchases/${id}`)), [id])
  const status = query.data?.status
  return (
    <Page
      back={`${base}/purchases`} title={isNew ? "Add purchase" : "Purchase"}
      actions={status && !isNew && (
        <>
          <PurchasePill status={status} />
          {status !== "cancelled" && <ConfirmButton variant="outline" danger title="Cancel this purchase?" confirmLabel="Cancel purchase" body={status === "completed" ? "The items are taken out of stock again, and the amount on credit is taken off the supplier's account." : "The draft is closed. Stock does not change."} done="Purchase cancelled" onConfirm={async () => query.setData(await api.post(`/purchases/${id}/cancel`))}>Cancel purchase</ConfirmButton>}
        </>
      )}
    >
      <Loaded query={query}>{(p) => (isNew ? <PurchaseForm /> : p.status === "draft" ? <PurchaseForm key={p._id} saved={p} /> : <PurchaseView purchase={p} />)}</Loaded>
    </Page>
  )
}
