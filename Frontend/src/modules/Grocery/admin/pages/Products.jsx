import { useState } from "react"
import { Link } from "react-router-dom"
import { Pencil, Plus } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useQuery } from "../../shared/hooks"
import { count, formatDate, money } from "../../shared/format"
import StockModal from "../../shared/StockModal"
import { CategorySelect } from "../../shared/categories"
import { Button, ConfirmButton, Empty, Facts, Field, ListCard, Modal, Page, Picture, Pill, SearchBox, Select, Table, Tabs, Toggle } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"
import { EntityPicker, useCategories } from "../pickers"

const changed = () => window.dispatchEvent(new Event(GROCERY_EVENT))

const Review = ({ product }) => {
  const decide = async (body) => { await adminApi.post(`/products/${product._id}/review`, body); changed() }
  return (
    <div className="flex gap-2">
      {product.approvalStatus !== "approved" && <ConfirmButton size="sm" title={`Approve ${product.name}?`} body="Customers can buy it right away." done="Product approved" onConfirm={() => decide({ status: "approved" })}>Approve</ConfirmButton>}
      {product.approvalStatus !== "rejected" && <ConfirmButton size="sm" variant="outline" danger title={`Reject ${product.name}?`} ask={{ label: "Reason, shown to the seller", required: true }} done="Product rejected" onConfirm={(note) => decide({ status: "rejected", note })}>Reject</ConfirmButton>}
    </div>
  )
}

function Details({ product: p, categoryName, onStock, onClose }) {
  const { busy, run } = useAction()
  const save = (body, done) => run(async () => { await adminApi.patch(`/products/${p._id}`, body); changed() }, { done })
  return (
    <Modal open onClose={onClose} wide title={p.name} subtitle={p.sellerId?.shopName}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">{p.images.length ? p.images.map((src) => <Picture key={src} src={src} className="w-24 h-24" />) : <Picture className="w-24 h-24" />}</div>
        {p.approvalStatus === "rejected" && p.approvalNote && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Rejected: {p.approvalNote}</p>}
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4">
          <Facts rows={[["Category", categoryName], ["Brand", p.brand], ["GST", `${p.gstRate}%`], ["HSN code", p.hsnCode], ["Most per order", p.maxPerOrder], ["Can be returned", p.isReturnable ? "Yes" : "No"], ["Made on", p.manufacturedAt && formatDate(p.manufacturedAt)], ["Use before", p.expiresAt && formatDate(p.expiresAt)], ["Sold so far", count(p.soldCount)]]} />
          <div className="space-y-2">
            <Pill status={p.approvalStatus} />
            <Toggle label="Featured" hint="Marks the product as a pick" checked={p.isFeatured} disabled={Boolean(busy)} onChange={(isFeatured) => save({ isFeatured }, isFeatured ? "Featured" : "No longer featured")} />
            <Toggle label="On sale" hint="Off hides it from customers" checked={p.isActive} disabled={Boolean(busy)} onChange={(isActive) => save({ isActive }, isActive ? "On sale" : "Hidden from customers")} />
          </div>
        </div>
        {p.description && <p className="whitespace-pre-line text-sm text-slate-600">{p.description}</p>}
        <div className="rounded-lg border border-border overflow-hidden">
          <Table
            rows={p.variants}
            columns={[
              { title: "Option", cell: (v) => <>{v.name || "Standard"}{(v.sku || v.barcode) && <span className="block text-xs text-slate-500">{[v.sku, v.barcode].filter(Boolean).join(" · ")}</span>}</> },
              { title: "MRP", right: true, cell: (v) => money(v.mrp) },
              { title: "Price", right: true, cell: (v) => <b>{money(v.price)}</b> },
              { title: "Stock", right: true, cell: (v) => <span className={v.stock <= 0 ? "text-red-700 font-semibold" : v.stock <= v.lowStockAt ? "text-amber-800 font-semibold" : ""}>{count(v.stock)}</span> },
            ]}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <ConfirmButton size="sm" variant="ghost" danger title={`Delete ${p.name}?`} body="It disappears from the shop. Past orders keep it." done="Product deleted" onConfirm={async () => { await adminApi.del(`/products/${p._id}`); changed() }}>Delete</ConfirmButton>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onStock}>Change stock</Button>
            <Button size="sm" variant="outline" asChild><Link to={`${BASE}/products/${p._id}/edit`}><Pencil />Edit</Link></Button>
            <Review product={p} />
          </div>
        </div>
      </div>
    </Modal>
  )
}

export default function Products() {
  const [f, setFilters] = useFilters()
  const [openId, setOpenId] = useState("")
  const [counting, setCounting] = useState(null)
  const categories = useCategories()
  const query = useQuery(
    () => adminApi.get("/products", { page: f.page, q: f.q, approvalStatus: f.approvalStatus, stock: f.stock, sellerId: f.sellerId, categoryId: f.categoryId, isActive: f.isActive }),
    [JSON.stringify(f)], { event: GROCERY_EVENT },
  )
  const open = query.data?.items.find((p) => p._id === openId)
  const categoryOf = (p) => [p.categoryId?.name, p.subcategoryId?.name].filter(Boolean).join(" / ")
  return (
    <Page title="Products" subtitle="Sellers add products and you approve them, or add them yourself" actions={<Button asChild><Link to={`${BASE}/products/new${f.sellerId ? `?sellerId=${f.sellerId}` : ""}`}><Plus />Add product</Link></Button>}>
      <Tabs value={f.approvalStatus || ""} onChange={(approvalStatus) => setFilters({ approvalStatus })} tabs={[["", "All"], ["pending", "To approve"], ["approved", "Approved"], ["rejected", "Rejected"]]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(p) => setOpenId(p._id)} empty={<Empty title="No products here" />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name, brand, SKU or barcode" />
            <Field label="Category"><CategorySelect className="w-56" list={categories.list} types={["category"]} value={f.categoryId} onChange={(categoryId) => setFilters({ categoryId })} /></Field>
            <Field label="Stock"><Select className="w-36" value={f.stock} onChange={(stock) => setFilters({ stock })} options={[["", "Any stock"], ["low", "Running low"], ["out", "Out of stock"]]} /></Field>
            <Field group label="Shop" className="w-64"><EntityPicker kind="sellers" max={1} value={f.sellerId ? [f.sellerId] : []} onChange={([sellerId]) => setFilters({ sellerId: sellerId || "" })} /></Field>
          </>
        )}
        columns={[
          { title: "Product", cell: (p) => <div className="flex items-center gap-3"><Picture src={p.images[0]} /><span className="min-w-0 max-w-64"><span className="block truncate font-semibold text-slate-900">{p.name}</span><span className="block text-xs text-slate-500">{[p.brand, p.variants.length > 1 && `${p.variants.length} options`].filter(Boolean).join(" · ")}</span><span className={`block truncate text-xs ${p.description ? "text-slate-500" : "text-slate-400"}`}>{p.description || "No description yet"}</span></span></div> },
          { title: "Shop", cell: (p) => (p.sellerId ? <Link onClick={(e) => e.stopPropagation()} className="hover:text-gold-700 hover:underline" to={`${BASE}/sellers/${p.sellerId._id}`}>{p.sellerId.shopName}</Link> : "-") },
          { title: "Category", cell: categoryOf },
          { title: "Price", right: true, cell: (p) => <>{p.variants.length > 1 && <span className="text-xs text-slate-500">from </span>}{money(p.minPrice)}</> },
          { title: "Stock", right: true, cell: (p) => <span className={p.totalStock <= 0 ? "text-red-700 font-semibold" : ""}>{count(p.totalStock)}</span> },
          { title: "Status", cell: (p) => <span className="flex flex-wrap gap-1"><Pill status={p.approvalStatus} />{p.isFeatured && <Pill label="Featured" tone="gold" />}{!p.isActive && <Pill label="Hidden" tone="gray" />}</span> },
          { title: "", cell: (p) => p.approvalStatus === "pending" && <Review product={p} /> },
        ]}
      />
      {open && <Details product={open} categoryName={categoryOf(open)} onStock={() => { setOpenId(""); setCounting(open) }} onClose={() => setOpenId("")} />}
      {counting && <StockModal product={counting} api={adminApi} onClose={() => setCounting(null)} onSaved={() => { setCounting(null); changed() }} />}
    </Page>
  )
}
