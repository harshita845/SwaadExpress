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
    <Page title="Products" actions={editor && <Button size="sm" asChild><Link to={`${BASE}/products/new`}><Plus />Add product</Link></Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={editor ? (p) => navigate(`${BASE}/products/${p._id}/edit`) : undefined}
        empty={<Empty title="No products here">{editor && "Add your first product to start selling."}</Empty>}
        filters={(
          <>
            <SearchBox className="w-full min-w-0 md:flex-1 md:min-w-52" value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name, brand, SKU or barcode" />
            <div className="grid w-full grid-cols-3 gap-2 md:flex md:w-auto md:gap-3">
              <Field label="Approval"><Select className="w-full md:w-36 px-2 md:px-3 pr-6 md:pr-8 text-xs md:text-sm" value={f.approvalStatus} onChange={(approvalStatus) => setFilters({ approvalStatus })} options={[["", "Any"], ["approved", "Approved"], ["pending", "Waiting"], ["rejected", "Rejected"]]} /></Field>
              <Field label="Stock"><Select className="w-full md:w-36 px-2 md:px-3 pr-6 md:pr-8 text-xs md:text-sm" value={f.stock} onChange={(stock) => setFilters({ stock })} options={[["", "Any"], ["low", "Low"], ["out", "Out"]]} /></Field>
              <Field label="Shown"><Select className="w-full md:w-36 px-2 md:px-3 pr-6 md:pr-8 text-xs md:text-sm" value={f.isActive} onChange={(isActive) => setFilters({ isActive })} options={[["", "All"], ["true", "On sale"], ["false", "Hidden"]]} /></Field>
            </div>
          </>
        )}
        renderCard={(p) => (
          <div className="space-y-2">
            <div className="flex items-start gap-2.5">
              <Picture src={p.images[0]} className="h-12 w-12 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold text-slate-900">{p.name}</p>
                  <Pill status={p.approvalStatus} />
                </div>
                <p className="truncate text-xs text-slate-500">{[p.categoryId?.name, p.variants.length > 1 && `${p.variants.length} sizes`].filter(Boolean).join(" · ")}</p>
                <p className={`line-clamp-1 text-xs ${p.description ? "text-slate-500" : "text-slate-400"}`}>{p.description || "No description yet"}</p>
              </div>
            </div>
            {p.approvalStatus === "rejected" && p.approvalNote && <p className="text-xs text-red-700">{p.approvalNote}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <span className="text-sm font-bold text-slate-900">{p.variants.length > 1 ? `from ${money(p.minPrice)}` : money(p.minPrice)}</span>
                <span className={p.totalStock <= 0 ? "font-semibold text-red-700" : "text-slate-500"}>{p.totalStock <= 0 ? "Out of stock" : `${count(p.totalStock)} in stock`}</span>
              </div>
              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                {editor && <Switch checked={p.isActive} disabled={busy === p._id} onCheckedChange={(on) => onSale(p, on)} aria-label={`${p.name} on sale`} className="data-[state=checked]:bg-gold-500" />}
                <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => setCounting(p)}>Stock</Button>
                {editor && <ConfirmButton size="sm" variant="ghost" danger className="h-7 px-2 text-xs" title={`Delete ${p.name}?`} body="It is removed from your shop. Past orders keep it." done="Product deleted" onConfirm={async () => { await sellerApi.del(`/products/${p._id}`); refresh() }}>Delete</ConfirmButton>}
              </div>
            </div>
          </div>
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
