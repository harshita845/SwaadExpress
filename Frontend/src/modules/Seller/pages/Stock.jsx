import { useState } from "react"
import StockModal from "../../Grocery/shared/StockModal"
import { useFilters, useQuery } from "../../Grocery/shared/hooks"
import { count, formatDateTime } from "../../Grocery/shared/format"
import { Button, Empty, Field, ListCard, Page, SearchBox, Select, Tabs } from "../../Grocery/shared/ui"
import { SELLER_EVENT, refresh, sellerApi } from "../api"

const REASONS = {
  order: "Online order", order_cancelled: "Order cancelled", return: "Returned", manual: "Changed by hand", stock_count: "Stock count",
  pos_sale: "Counter sale", pos_cancelled: "Counter bill cancelled", pos_return: "Counter exchange", purchase: "Purchase", purchase_cancelled: "Purchase cancelled",
}

function Levels() {
  const [f, setFilters] = useFilters({ stock: "low" })
  const [counting, setCounting] = useState(null)
  const query = useQuery(() => sellerApi.get("/products", { page: f.page, q: f.q, stock: f.stock }), [f.page, f.q, f.stock], { event: SELLER_EVENT })
  return (
    <>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={setCounting} empty={<Empty title="Nothing here" />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name, SKU or barcode" />
            <Field label="Show"><Select className="w-40" value={f.stock} onChange={(stock) => setFilters({ stock })} options={[["", "Everything"], ["low", "Running low"], ["out", "Out of stock"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Product", cell: (p) => <span className="font-semibold text-slate-900">{p.name}</span> },
          { title: "Sizes", cell: (p) => <ul className="space-y-0.5 text-xs">{p.variants.map((v) => <li key={v._id} className={v.stock <= 0 ? "font-semibold text-red-700" : v.stock <= v.lowStockAt ? "font-semibold text-amber-800" : ""}>{v.name || "Standard"}: {count(v.stock)}{v.rackCode && ` · rack ${v.rackCode}`}</li>)}</ul> },
          { title: "", right: true, cell: () => <Button size="sm" variant="outline">Change</Button> },
        ]}
      />
      {counting && <StockModal product={counting} api={sellerApi} onClose={() => setCounting(null)} onSaved={() => { setCounting(null); refresh() }} />}
    </>
  )
}

function History() {
  const [f, setFilters] = useFilters()
  const query = useQuery(() => sellerApi.get("/stock/history", { page: f.page, reason: f.reason }), [f.page, f.reason], { event: SELLER_EVENT })
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No stock changes yet" />}
      filters={<Field label="Reason"><Select className="w-52" value={f.reason} onChange={(reason) => setFilters({ reason })} options={[["", "All"], ...Object.entries(REASONS)]} /></Field>}
      columns={[
        { title: "When", cell: (m) => formatDateTime(m.createdAt) },
        { title: "Product", cell: (m) => m.productName || "-" },
        { title: "Change", right: true, cell: (m) => <b className={m.change < 0 ? "text-red-700" : "text-green-700"}>{m.change > 0 ? "+" : ""}{count(m.change)}</b> },
        { title: "Reason", cell: (m) => <>{REASONS[m.reason] || m.reason}{m.note && <span className="block text-xs text-slate-500">{m.note}</span>}</> },
        { title: "By", cell: (m) => m.byName || "-" },
      ]}
    />
  )
}

export default function Stock() {
  const [f, setFilters] = useFilters({ view: "levels" })
  return (
    <Page title="Stock">
      <Tabs value={f.view} onChange={(view) => setFilters({ view, q: "", stock: null, reason: "" })} tabs={[["levels", "Stock levels"], ["history", "History"]]} />
      {f.view === "history" ? <History /> : <Levels />}
    </Page>
  )
}
