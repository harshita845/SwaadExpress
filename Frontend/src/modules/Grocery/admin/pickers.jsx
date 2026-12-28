import { useEffect, useMemo, useState } from "react"
import { Search, X } from "lucide-react"
import { adminApi } from "../shared/api"
import { useQuery } from "../shared/hooks"
import { Picture, inputClass } from "../shared/ui"
import { flatten } from "../shared/categories"
import { money } from "../shared/format"

export function useCategories() {
  const query = useQuery(() => adminApi.get("/categories"))
  const list = useMemo(() => flatten(query.data || []), [query.data])
  return { ...query, list }
}

const KINDS = {
  products: { path: "/products", params: { approvalStatus: "approved" }, name: (p) => p.name, picture: (p) => p.images?.[0], note: (p) => `${p.sellerId?.shopName || ""} · ${money(p.minPrice)}`, find: "Search a product" },
  brands: { path: "/brands", params: {}, name: (b) => b.name, picture: (b) => b.logo, note: (b) => (b.isActive ? "" : "Hidden"), find: "Search a brand" },
  sellers: { path: "/sellers", params: { status: "approved" }, name: (s) => s.shopName, picture: (s) => s.logo, note: (s) => [s.address?.locality, s.address?.city].filter(Boolean).join(", "), find: "Search a shop" },
}

/** Chooses products or shops by typing; keeps the order in which they were added. */
export function EntityPicker({ kind, value = [], onChange, max = 60 }) {
  const type = KINDS[kind]
  const [text, setText] = useState("")
  const [found, setFound] = useState([])
  const [known, setKnown] = useState({})
  const missing = value.filter((id) => !(id in known)).join(",")

  useEffect(() => {
    if (!missing) return undefined
    let gone = false
    adminApi.get(type.path, { ids: missing, limit: 100 })
      // A row that no longer exists is marked, so it is not asked for again.
      .then(({ items }) => { if (!gone) setKnown((k) => ({ ...k, ...Object.fromEntries(missing.split(",").map((id) => [id, null])), ...Object.fromEntries(items.map((i) => [i._id, i])) })) })
      .catch(() => {})
    return () => { gone = true }
  }, [missing, type])

  useEffect(() => {
    const q = text.trim()
    if (q.length < 2) { setFound([]); return undefined }
    let gone = false
    const timer = setTimeout(() => {
      adminApi.get(type.path, { ...type.params, q, limit: 8 }).then(({ items }) => { if (!gone) setFound(items) }).catch(() => {})
    }, 300)
    return () => { gone = true; clearTimeout(timer) }
  }, [text, type])

  const add = (item) => {
    setKnown((k) => ({ ...k, [item._id]: item }))
    onChange(max === 1 ? [item._id] : [...value, item._id])
    setText("")
  }
  const choices = found.filter((f) => !value.includes(f._id))
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((id) => (
            <li key={id} className="flex items-center gap-2 rounded-lg border border-border bg-gold-50/60 py-1 pl-1 pr-2 text-sm">
              <Picture src={known[id] && type.picture(known[id])} className="w-7 h-7" />
              <span className="max-w-44 truncate">{known[id] ? type.name(known[id]) : known[id] === null ? "Removed item" : "Loading"}</span>
              <button type="button" aria-label="Remove" onClick={() => onChange(value.filter((v) => v !== id))} className="text-slate-500 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {(max === 1 ? !value.length : value.length < max) && (
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input name="find" value={text} onChange={(e) => setText(e.target.value)} placeholder={type.find} aria-label={type.find} className={`${inputClass} pl-9`} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }} />
          {text.trim().length >= 2 && (
            <ul className="mt-1 rounded-lg border border-border bg-white divide-y divide-border max-h-56 overflow-y-auto">
              {choices.map((item) => (
                <li key={item._id}>
                  <button type="button" onClick={() => add(item)} className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-gold-50">
                    <Picture src={type.picture(item)} className="w-8 h-8" />
                    <span className="min-w-0"><span className="block truncate text-sm font-medium">{type.name(item)}</span><span className="block truncate text-xs text-slate-500">{type.note(item)}</span></span>
                  </button>
                </li>
              ))}
              {!choices.length && <li className="px-3 py-2 text-sm text-slate-500">Nothing found</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** Tick boxes for categories of every level. */
export function CategoryTicks({ list, value = [], onChange, types }) {
  const rows = types ? list.filter((c) => types.includes(c.type)) : list
  if (!rows.length) return <p className="text-sm text-slate-500">No categories yet.</p>
  return (
    <div className="max-h-52 overflow-y-auto rounded-lg border border-input p-2">
      {rows.map((c) => (
        <label key={c._id} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-gold-50 cursor-pointer" style={{ paddingLeft: 4 + c.level * 18 }}>
          <input type="checkbox" name="category" className="accent-[#8C6914]" checked={value.includes(c._id)} onChange={(e) => onChange(e.target.checked ? [...value, c._id] : value.filter((v) => v !== c._id))} />
          <span className={c.level === 0 ? "font-semibold" : ""}>{c.name}</span>
        </label>
      ))}
    </div>
  )
}
