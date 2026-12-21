import { useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { History, Mic, Search as SearchIcon, X } from "lucide-react"
import { useVoiceSearch } from "@food/hooks/useVoiceSearch"
import { useQuery } from "../../shared/hooks"
import { publicApi } from "../api"
import { Screen } from "../Layout"
import { categoryLink, listLink } from "../links"
import { useStore } from "../store"
import { Empty, GOLD_TEXT, ProductRow, SectionTitle } from "../ui"
import { ProductList, SortSelect } from "./Products"

const KEY = "grocery_searches"
const readPast = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
const PILL = "inline-flex items-center gap-1.5 rounded-full border border-[#ECE5D3] bg-white px-3.5 py-2 text-xs font-semibold dark:border-[#2A2418] dark:bg-[#151310]"

function Matches({ q }) {
  const { place } = useStore()
  const { data } = useQuery(() => publicApi.get("/search/suggestions", { q, ...place }), [q, place])
  if (!data?.categories.length && !data?.brands.length) return null
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {data.categories.map((c) => <Link key={c._id} to={categoryLink(c)} className={PILL}>{c.name}<span className={GOLD_TEXT}>category</span></Link>)}
      {data.brands.map((b) => <Link key={b._id} to={listLink({ brand: b.name })} className={PILL}>{b.name}<span className={GOLD_TEXT}>brand</span></Link>)}
    </div>
  )
}

function Popular() {
  const { place } = useStore()
  const { data } = useQuery(() => publicApi.get("/products", { ...place, limit: 12, inStock: true }), [place])
  return data?.items.length ? <section><SectionTitle title="Popular near you" /><ProductRow products={data.items} /></section> : null
}

export default function Search() {
  const { settings } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get("q") || ""
  const sort = params.get("sort") || ""
  const [text, setText] = useState(q)
  const [past, setPast] = useState(readPast)
  const input = useRef(null)
  const { isListening, startListening } = useVoiceSearch((words) => setText(words))

  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  // The search runs shortly after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim()
      if (next === q) return
      setParams(next.length > 1 ? { q: next } : {}, { replace: true })
    }, 350)
    return () => clearTimeout(timer)
  }, [text, q, setParams])
  useEffect(() => {
    if (q.length < 3) return undefined
    const timer = setTimeout(() => setPast((now) => {
      const next = [q, ...now.filter((p) => !q.toLowerCase().startsWith(p.toLowerCase()))].slice(0, 8)
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private window */ }
      return next
    }), 1500)
    return () => clearTimeout(timer)
  }, [q])

  return (
    <Screen title="Search" action={q && <SortSelect value={sort} onChange={(value) => setParams(value ? { q, sort: value } : { q }, { replace: true })} />}>
      <div className="mb-4 flex h-12 items-center gap-2.5 rounded-2xl border-[1.5px] border-[#D4AF37]/80 bg-white px-4 dark:bg-[#151310]">
        <SearchIcon className={`h-5 w-5 shrink-0 ${GOLD_TEXT}`} strokeWidth={2.4} />
        <input ref={input} type="search" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={settings?.searchHints?.length ? `Search for ${settings.searchHints.slice(0, 3).join(", ")}` : "Search groceries"} aria-label="Search groceries" className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none [&::-webkit-search-cancel-button]:hidden" />
        {text && <button type="button" aria-label="Clear" onClick={() => { setText(""); input.current?.focus() }}><X className="h-4 w-4 text-gray-400" /></button>}
        <button type="button" aria-label="Search by voice" onClick={startListening}><Mic className={`h-5 w-5 ${isListening ? "animate-pulse text-red-500" : GOLD_TEXT}`} /></button>
      </div>
      {q ? (
        <>
          <Matches q={q} />
          <ProductList filters={{ q, sort }} empty={<Empty icon={SearchIcon} title={`Nothing found for "${q}"`} text="Check the spelling, or try a shorter word." />} />
        </>
      ) : (
        <div className="space-y-7">
          {past.length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold">Recent searches</h2><button type="button" className={`text-xs font-bold ${GOLD_TEXT}`} onClick={() => { localStorage.removeItem(KEY); setPast([]) }}>Clear</button></div>
              <div className="flex flex-wrap gap-2">{past.map((p) => <button key={p} type="button" onClick={() => setText(p)} className={PILL}><History className="h-3.5 w-3.5 text-gray-400" />{p}</button>)}</div>
            </section>
          )}
          {settings?.searchHints?.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-bold">Popular searches</h2>
              <div className="flex flex-wrap gap-2">{settings.searchHints.map((hint) => <button key={hint} type="button" onClick={() => setText(hint)} className={PILL}><SearchIcon className={`h-3.5 w-3.5 ${GOLD_TEXT}`} />{hint}</button>)}</div>
            </section>
          )}
          <Popular />
        </div>
      )}
    </Screen>
  )
}
