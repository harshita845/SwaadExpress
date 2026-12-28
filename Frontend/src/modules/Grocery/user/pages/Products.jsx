import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { Store } from "lucide-react"
import { cn } from "@food/utils/utils"
import { useQuery } from "../../shared/hooks"
import { publicApi } from "../api"
import { Screen } from "../Layout"
import { useStore } from "../store"
import { Button, Empty, GOLD_TEXT, GridSkeleton, ProductGrid, SOFT_TEXT } from "../ui"

const SORTS = [["", "Popular"], ["price_low", "Price: low to high"], ["price_high", "Price: high to low"], ["discount", "Biggest discount"], ["rating", "Top rated"], ["newest", "Newest"]]
const PAGE = 30

/** A product list that grows with "Show more". `filters` is sent to the server as it is. */
export function ProductList({ filters, empty }) {
  const { place } = useStore()
  const [state, setState] = useState({ items: [], note: "", page: 0, totalPages: 1, loading: true, error: "" })
  const turn = useRef(0)
  const key = JSON.stringify({ ...filters, ...place })

  const load = useCallback(async (page) => {
    const mine = ++turn.current
    setState((s) => ({ ...s, loading: true, error: "" }))
    try {
      const data = await publicApi.get("/products", { ...JSON.parse(key), page, limit: PAGE })
      if (mine !== turn.current) return
      setState((s) => {
        const before = page > 1 ? s.items : []
        const seen = new Set(before.map((p) => p._id))
        return { items: [...before, ...data.items.filter((p) => !seen.has(p._id))], note: data.note || "", page, totalPages: data.totalPages, loading: false, error: "" }
      })
    } catch (err) {
      if (mine === turn.current) setState((s) => ({ ...s, loading: false, error: err.message }))
    }
  }, [key])
  useEffect(() => { load(1); return () => { turn.current += 1 } }, [load])

  const { items, note, page, totalPages, loading, error } = state
  if (error && !items.length) return <Empty title="Something went wrong" text={error}><Button onClick={() => load(1)}>Try again</Button></Empty>
  if (loading && !items.length) return <GridSkeleton />
  if (!items.length) return empty || <Empty title="Nothing here yet" text="No shop near you has these products right now." />
  return (
    <>
      {note && <p className={cn("mb-3 text-sm font-semibold", SOFT_TEXT)}>{note}</p>}
      <ProductGrid products={items} className={cn(loading && page <= 1 && "opacity-50")} />
      {page < totalPages && <div className="mt-6 text-center"><Button tone="line" busy={loading} onClick={() => load(page + 1)}>Show more</Button></div>}
    </>
  )
}

const Chip = ({ on, children, ...props }) => (
  <button type="button" aria-pressed={on} {...props} className={cn("shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold", on ? "border-transparent bg-gold-gradient text-[#17130B]" : "border-[#ECE5D3] bg-white text-gray-600 dark:border-[#2A2418] dark:bg-[#151310] dark:text-gray-300")}>{children}</button>
)

export function SortSelect({ value, onChange }) {
  return (
    <select name="sort" aria-label="Sort products" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 shrink-0 rounded-full border border-[#ECE5D3] bg-white px-3 text-xs font-bold text-gray-700 dark:border-[#2A2418] dark:bg-[#151310] dark:text-gray-200">
      {SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  )
}

/** Products of one category, shop, campaign or brand. */
export default function Products() {
  const { activeStore } = useStore()
  const [params, setParams] = useSearchParams()
  const [showAllStores, setShowAllStores] = useState(false)
  const { title, ...filters } = Object.fromEntries(params)
  const tree = useQuery(() => publicApi.get("/categories"), [], { cacheKey: "grocery:categories" })
  const storeScoped = Boolean(activeStore?.sellerId && !filters.sellerId && !showAllStores)
  const effectiveFilters = storeScoped ? { ...filters, sellerId: activeStore.sellerId } : filters

  const headers = tree.data || []
  const all = headers.flatMap((h) => [h, ...h.children, ...h.children.flatMap((c) => c.children)])
  const byId = (id) => all.find((c) => c._id === id)
  const sub = byId(filters.subcategoryId)
  const category = byId(filters.categoryId) || (sub && byId(sub.parentId))
  const header = byId(filters.headerId)
  const group = category || header
  const level = category ? "subcategoryId" : "categoryId"

  const change = (changes) => setParams((now) => {
    const next = { ...Object.fromEntries(now), ...changes }
    return Object.fromEntries(Object.entries(next).filter(([, v]) => v))
  }, { replace: true })
  // Choosing a subcategory keeps its category, so "All" leads back to it.
  const pick = (id) => change(category ? { categoryId: category._id, subcategoryId: id } : { categoryId: id })

  return (
    <Screen title={title || group?.name || filters.brand || "Products"} action={<SortSelect value={filters.sort || ""} onChange={(sort) => change({ sort })} />}>
      {group?.children.length > 0 && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide">
          <Chip on={!filters[level]} onClick={() => pick("")}>All</Chip>
          {group.children.map((c) => <Chip key={c._id} on={filters[level] === c._id} onClick={() => pick(c._id)}>{c.name}</Chip>)}
        </div>
      )}
      {activeStore?.sellerId && !filters.sellerId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECE5D3] bg-[#FBF7EB] px-3.5 py-2 text-xs dark:border-[#2A2418] dark:bg-[#1C1810]">
          <span className="flex items-center gap-1.5 font-semibold text-gray-800 dark:text-gray-200">
            <Store className={cn("h-3.5 w-3.5 shrink-0", GOLD_TEXT)} />
            {storeScoped ? `Showing items from ${activeStore.shopName || "your cart store"}` : "Showing items from all stores"}
          </span>
          <button type="button" onClick={() => setShowAllStores((v) => !v)} className={cn("shrink-0 font-bold underline underline-offset-2", GOLD_TEXT)}>
            {storeScoped ? "Show all stores" : `Only ${activeStore.shopName || "cart store"}`}
          </button>
        </div>
      )}
      {filters.sellerId && <p className={cn("-mt-2 mb-4 text-xs", SOFT_TEXT)}>Everything this shop delivers to you</p>}
      <ProductList filters={effectiveFilters} />
    </Screen>
  )
}
