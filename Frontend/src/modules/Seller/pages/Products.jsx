import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Plus } from "lucide-react"
import StockModal from "../../Grocery/shared/StockModal"
import { useAction, useFilters, useQuery } from "../../Grocery/shared/hooks"
import { count, money } from "../../Grocery/shared/format"
import { Switch } from "@food/components/ui/switch"
import { Button, ConfirmButton, Empty, Field, ListCard, Page, Picture, Pill, SearchBox, Select } from "../../Grocery/shared/ui"
import { BASE, SELLER_EVENT, refresh, sellerApi } from "../api"
import { useSession } from "../session"

export default function Products() {
  const { can } = useSession()
  const navigate = useNavigate()
  const editor = can("products")
  const [f, setFilters] = useFilters()
  const [counting, setCounting] = useState(null)
  const { busy, run } = useAction()
  const query = useQuery(() => sellerApi.get("/products", { page: f.page, q: f.q, approvalStatus: f.approvalStatus, stock: f.stock, isActive: f.isActive }), [JSON.stringify(f)], { event: SELLER_EVENT })
  const onSale = (p, isActive) => run(async () => { await sellerApi.patch(`/products/${p._id}`, { isActive }); refresh() }, { key: p._id, done: isActive ? "On sale" : "Hidden from customers" })
  return (
    <Page title="Products" actions={editor && <Button asChild><Link to={`${BASE}/products/new`}><Plus />Add product</Link></Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={editor ? (p) => navigate(`${BASE}/products/${p._id}/edit`) : undefined}
        empty={<Empty title="No products here">{editor && "Add your first product to start selling."}</Empty>}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name, brand, SKU or barcode" />
            <Field label="Approval"><Select className="w-40" value={f.approvalStatus} onChange={(approvalStatus) => setFilters({ approvalStatus })} options={[["", "Any"], ["approved", "Approved"], ["pending", "Waiting"], ["rejected", "Rejected"]]} /></Field>
            <Field label="Stock"><Select className="w-36" value={f.stock} onChange={(stock) => setFilters({ stock })} options={[["", "Any stock"], ["low", "Running low"], ["out", "Out of stock"]]} /></Field>
            <Field label="Shown"><Select className="w-36" value={f.isActive} onChange={(isActive) => setFilters({ isActive })} options={[["", "All"], ["true", "On sale"], ["false", "Hidden"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Product", cell: (p) => <div className="flex items-center gap-3"><Picture src={p.images[0]} /><span className="min-w-0 max-w-72"><span className="block truncate font-semibold text-slate-900">{p.name}</span><span className="block text-xs text-slate-500">{[p.categoryId?.name, p.variants.length > 1 && `${p.variants.length} sizes`].filter(Boolean).join(" · ")}</span><span className={`block truncate text-xs ${p.description ? "text-slate-500" : "text-slate-400"}`}>{p.description || "No description yet"}</span></span></div> },
          { title: "Price", right: true, cell: (p) => <>{p.variants.length > 1 && <span className="text-xs text-slate-500">from </span>}{money(p.minPrice)}</> },
          { title: "Stock", right: true, cell: (p) => <span className={p.totalStock <= 0 ? "font-semibold text-red-700" : ""}>{count(p.totalStock)}</span> },
          { title: "Approval", cell: (p) => <><Pill status={p.approvalStatus} />{p.approvalStatus === "rejected" && p.approvalNote && <span className="mt-1 block max-w-52 text-xs text-red-700">{p.approvalNote}</span>}</> },
          ...(editor ? [{ title: "On sale", cell: (p) => <span onClick={(e) => e.stopPropagation()}><Switch checked={p.isActive} disabled={busy === p._id} onCheckedChange={(on) => onSale(p, on)} aria-label={`${p.name} on sale`} className="data-[state=checked]:bg-gold-500" /></span> }] : []),
          {
            title: "", right: true, cell: (p) => (
              <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
                <Button size="sm" variant="outline" onClick={() => setCounting(p)}>Stock</Button>
                {editor && <ConfirmButton size="sm" variant="ghost" danger title={`Delete ${p.name}?`} body="It is removed from your shop. Past orders keep it." done="Product deleted" onConfirm={async () => { await sellerApi.del(`/products/${p._id}`); refresh() }}>Delete</ConfirmButton>}
              </span>
            ),
          },
        ]}
      />
      {counting && <StockModal product={counting} api={sellerApi} onClose={() => setCounting(null)} onSaved={() => { setCounting(null); refresh() }} />}
    </Page>
  )
}
