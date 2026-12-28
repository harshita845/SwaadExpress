import { useEffect, useRef, useState } from "react"
import { Search, UserPlus, X } from "lucide-react"
import { toast } from "sonner"
import { useAction } from "../shared/hooks"
import { count, money } from "../shared/format"
import { Button, Field, FormModal, Modal, NumberInput, Picture, TextArea, TextInput, inputClass } from "../shared/ui"
import { usePos } from "./context"

/** One size of a product, as a row of a bill or a purchase. */
const asItem = (product, variant) => ({
  productId: product._id, variantId: variant._id, name: product.name, variantName: variant.name, image: product.images?.[0] || "", gstRate: product.gstRate || 0,
  price: variant.price, mrp: variant.mrp, wholesalePrice: variant.wholesalePrice, purchaseRate: variant.purchaseRate, stock: variant.stock, rackCode: variant.rackCode,
})

/** A product with several sizes asks which one. `choose(product)` then calls `onPick(item)`. */
export function useSizeChoice(onPick) {
  const [asking, setAsking] = useState(null)
  const choose = (product) => (product.variants.length === 1 ? onPick(asItem(product, product.variants[0])) : setAsking(product))
  const dialog = asking && (
    <Modal open onClose={() => setAsking(null)} title={asking.name} subtitle="Choose a size">
      <ul className="space-y-2">
        {asking.variants.map((v) => (
          <li key={v._id}>
            <button type="button" onClick={() => { onPick(asItem(asking, v)); setAsking(null) }} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-left hover:border-gold-400 hover:bg-gold-50">
              <span><span className="block text-sm font-semibold text-slate-900">{v.name || "Standard"}</span><span className="text-xs text-slate-500">{count(v.stock)} in stock</span></span>
              <span className="text-sm font-bold">{money(v.price)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
  return [choose, dialog]
}

/** Finds an item by its exact barcode or SKU. Returns null when there is none. */
export async function itemByCode(api, code) {
  try {
    const { product, variant } = await api.get(`/products/code/${encodeURIComponent(code)}`)
    return asItem(product, variant)
  } catch (err) {
    if (err.response?.status === 404) return null
    throw err
  }
}

/** Type or scan to add a product. */
export function ItemSearch({ onPick, placeholder = "Search or scan a product" }) {
  const { api } = usePos()
  const [text, setText] = useState("")
  const [found, setFound] = useState([])
  const done = (item) => { onPick(item); setText("") }
  const [choose, dialog] = useSizeChoice(done)
  const query = text.trim()
  useEffect(() => {
    if (query.length < 2) { setFound([]); return undefined }
    let gone = false
    const timer = setTimeout(() => api.get("/products", { q: query, limit: 8 }).then(({ items }) => { if (!gone) setFound(items) }).catch(() => {}), 250)
    return () => { gone = true; clearTimeout(timer) }
  }, [query, api])
  const scan = async (event) => {
    if (event.key !== "Enter") return
    event.preventDefault()
    if (!query) return
    try {
      const item = await itemByCode(api, query)
      if (item) done(item)
      else if (found.length === 1) choose(found[0])
    } catch (err) { toast.error(err.message) }
  }
  return (
    <div className="relative">
      <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
      <input name="scan" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={scan} placeholder={placeholder} aria-label={placeholder} className={`${inputClass} pl-9`} />
      {query.length >= 2 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-border bg-white shadow-lg divide-y divide-border">
          {found.map((p) => (
            <li key={p._id}>
              <button type="button" onClick={() => choose(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-gold-50">
                <Picture src={p.images?.[0]} className="w-8 h-8" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block text-xs text-slate-500">{p.variants.length > 1 ? `${p.variants.length} sizes` : `${count(p.variants[0].stock)} in stock`}</span></span>
              </button>
            </li>
          ))}
          {!found.length && <li className="px-3 py-2 text-sm text-slate-500">Nothing found</li>}
        </ul>
      )}
      {dialog}
    </div>
  )
}

/* ---------- credit customers and suppliers ---------- */

const PARTY = { name: "", phone: "", email: "", address: "", gstin: "", creditLimit: "" }

export function PartyForm({ kind, party, name = "", onClose, onSaved }) {
  const { api } = usePos()
  const [v, setV] = useState(() => (party ? Object.fromEntries(Object.keys(PARTY).map((k) => [k, party[k] || ""])) : { ...PARTY, name }))
  const { busy, run } = useAction()
  const bind = (field) => ({ value: v[field], onChange: (value) => setV((now) => ({ ...now, [field]: value })) })
  const save = async () => {
    const body = { ...v, creditLimit: Number(v.creditLimit) || 0 }
    const saved = await run(() => (party ? api.patch(`/parties/${party._id}`, body) : api.post("/parties", { ...body, kind })), { done: "Saved" })
    if (saved) onSaved(saved)
  }
  const isCustomer = kind === "customer"
  return (
    <FormModal open onClose={onClose} title={`${party ? "Edit" : "Add"} ${isCustomer ? "customer" : "supplier"}`} onSave={save} busy={busy}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Name" required><TextInput required maxLength={120} {...bind("name")} /></Field>
        <Field label="Phone"><TextInput type="tel" inputMode="numeric" maxLength={15} {...bind("phone")} /></Field>
        <Field label="Email"><TextInput type="email" maxLength={120} {...bind("email")} /></Field>
        <Field label="GSTIN"><TextInput maxLength={20} {...bind("gstin")} /></Field>
        {isCustomer && <Field label="Credit limit" hint="Empty means no limit"><NumberInput prefix="₹" {...bind("creditLimit")} /></Field>}
        <Field label="Address" className="sm:col-span-2"><TextArea rows={2} maxLength={300} {...bind("address")} /></Field>
      </div>
    </FormModal>
  )
}

export function PartyPicker({ kind, value, onChange }) {
  const { api } = usePos()
  const [text, setText] = useState("")
  const [found, setFound] = useState(null)
  const [adding, setAdding] = useState(false)
  const box = useRef(null)
  const label = kind === "customer" ? "customer" : "supplier"
  const open = found !== null
  useEffect(() => {
    if (!open) return undefined
    let gone = false
    const timer = setTimeout(() => api.get("/parties", { kind, q: text.trim(), limit: 8 }).then(({ items }) => { if (!gone) setFound(items) }).catch(() => {}), 200)
    return () => { gone = true; clearTimeout(timer) }
  }, [open, text, kind, api])
  useEffect(() => {
    if (!open) return undefined
    const outside = (e) => { if (!box.current?.contains(e.target)) setFound(null) }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [open])
  const pick = (party) => { onChange(party); setFound(null); setText("") }

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-gold-300 bg-gold-50 px-3 py-2 text-sm">
        <span className="min-w-0"><span className="block truncate font-semibold text-slate-900">{value.name}</span><span className="text-xs text-slate-600">{[value.phone, value.balance > 0 && `${kind === "customer" ? "owes" : "you owe"} ${money(value.balance)}`].filter(Boolean).join(" · ")}</span></span>
        <button type="button" aria-label={`Remove ${label}`} onClick={() => onChange(null)} className="p-1 text-slate-500 hover:text-red-700"><X className="w-4 h-4" /></button>
      </div>
    )
  }
  return (
    <div ref={box} className="relative">
      <div className="flex gap-2">
        <input name="find" value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setFound((f) => f || [])} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }} placeholder={`Find a ${label}`} aria-label={`Find a ${label}`} className={inputClass} />
        <Button variant="outline" size="icon" aria-label={`Add a ${label}`} onClick={() => setAdding(true)}><UserPlus /></Button>
      </div>
      {open && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-white shadow-lg divide-y divide-border">
          {found.map((p) => (
            <li key={p._id}><button type="button" onClick={() => pick(p)} className="flex w-full justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-gold-50"><span className="min-w-0 truncate"><b>{p.name}</b> {p.phone}</span>{p.balance > 0 && <span className="shrink-0 text-amber-800">{money(p.balance)}</span>}</button></li>
          ))}
          {!found.length && <li className="px-3 py-2 text-sm text-slate-500">No {label} found</li>}
        </ul>
      )}
      {adding && <PartyForm kind={kind} name={text.trim()} onClose={() => setAdding(false)} onSaved={(party) => { setAdding(false); pick(party) }} />}
    </div>
  )
}
