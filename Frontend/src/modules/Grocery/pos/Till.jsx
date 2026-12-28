import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Minus, PauseCircle, Pencil, Plus, Printer, ScanLine, ShoppingCart, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@food/utils/utils"
import { useAction, useQuery } from "../shared/hooks"
import { count, formatDateTime, money } from "../shared/format"
import { Button, Card, Empty, Field, FormModal, Loaded, Modal, NumberInput, Picture, TextInput, Toggle, inputClass } from "../shared/ui"
import { MODES, modeOptions, sizeName, usePos } from "./context"
import { add, billTotals, less, lineTotal } from "./math"
import { PartyPicker, itemByCode, useSizeChoice } from "./pickers"
import { printBill } from "./receipt"
import { TILL_KEY, newBill, readDraft } from "./draft"

/* ---------- windows ---------- */

function LineEditor({ line, onClose, onSave }) {
  const [v, setV] = useState({ quantity: line.quantity, price: line.price, discount: line.discount || "" })
  const bind = (field) => ({ value: v[field], onChange: (value) => setV((now) => ({ ...now, [field]: value })) })
  const save = () => {
    const next = { quantity: Number(v.quantity), price: Number(v.price), discount: Number(v.discount) || 0 }
    if (lineTotal(next) < 0) { toast.error("The discount is more than the price"); return }
    onSave(next)
  }
  return (
    <FormModal open onClose={onClose} title={line.name} subtitle={line.variantName} onSave={save}>
      <Field label="Quantity" required hint="Parts are fine, for example 0.5"><NumberInput required min="0.001" autoFocus {...bind("quantity")} /></Field>
      <Field label="Price for one" required hint={line.mrp ? `MRP ${money(line.mrp)}` : ""}><NumberInput prefix="₹" required {...bind("price")} /></Field>
      {line.wholesalePrice > 0 && <Button variant="outline" size="sm" onClick={() => setV((now) => ({ ...now, price: line.wholesalePrice }))}>Use wholesale price {money(line.wholesalePrice)}</Button>}
      <Field label="Discount on this line"><NumberInput prefix="₹" {...bind("discount")} /></Field>
    </FormModal>
  )
}

function OtherItem({ onClose, onAdd }) {
  const [v, setV] = useState({ name: "", price: "", gstRate: "" })
  const bind = (field) => ({ value: v[field], onChange: (value) => setV((now) => ({ ...now, [field]: value })) })
  return (
    <FormModal open onClose={onClose} title="Other item" subtitle="For something that is not in your product list" saveLabel="Add to bill" onSave={() => onAdd({ name: v.name.trim(), variantName: "", price: Number(v.price), gstRate: Number(v.gstRate) || 0 })}>
      <Field label="Name" required><TextInput required maxLength={160} autoFocus {...bind("name")} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price" required><NumberInput prefix="₹" required {...bind("price")} /></Field>
        <Field label="GST included"><NumberInput suffix="%" max="100" {...bind("gstRate")} /></Field>
      </div>
    </FormModal>
  )
}

/** Takes the payment. A negative total means money goes back to the customer. */
function Payment({ total, customer, busy, onClose, onPay }) {
  const due = Math.abs(total)
  const refund = total < 0
  const modes = [...modeOptions, ...(customer ? [["credit", refund ? "Lower what they owe" : MODES.credit]] : [])]
  const [mode, setMode] = useState("cash")
  const [split, setSplit] = useState(false)
  const [parts, setParts] = useState({})
  const [given, setGiven] = useState("")
  const shared = add(0, ...modes.map(([key]) => Number(parts[key]) || 0))
  const left = less(due, shared)
  const pay = () => {
    const rows = due === 0 ? [] : split ? modes.map(([key]) => ({ mode: key, amount: Number(parts[key]) || 0 })).filter((p) => p.amount > 0) : [{ mode, amount: due }]
    onPay(rows.map((p) => ({ ...p, amount: refund ? -p.amount : p.amount })))
  }
  return (
    <Modal
      open onClose={onClose} title={refund ? "Give money back" : "Take payment"}
      footer={<Button size="lg" className="w-full" busy={busy} disabled={split && left !== 0} onClick={pay}>{due === 0 ? "Save bill" : refund ? `Given back ${money(due)}` : `Received ${money(due)}`}</Button>}
    >
      <p className="text-center text-4xl font-bold text-slate-900">{money(due)}</p>
      {due > 0 && (
        <div className="mt-5 space-y-4">
          {!split ? (
            <>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How is it paid">
                {modes.map(([key, label]) => <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => setMode(key)} className={cn("rounded-lg border px-3 py-3 text-sm font-semibold", mode === key ? "border-gold-500 bg-gold-100 text-gold-900" : "border-border text-slate-700 hover:bg-gold-50")}>{label}</button>)}
              </div>
              {mode === "cash" && !refund && (
                <Field label="Cash given"><NumberInput prefix="₹" value={given} onChange={setGiven} /></Field>
              )}
              {mode === "cash" && Number(given) > due && <p className="rounded-lg bg-green-50 px-3 py-2 text-center text-lg font-bold text-green-800">Change {money(less(Number(given), due))}</p>}
            </>
          ) : (
            <>
              {modes.map(([key, label]) => <Field key={key} label={label}><NumberInput prefix="₹" value={parts[key] ?? ""} onChange={(value) => setParts({ ...parts, [key]: value })} /></Field>)}
              <p className={cn("text-center text-sm font-semibold", left === 0 ? "text-green-700" : "text-red-700")}>{left === 0 ? "Adds up" : left > 0 ? `${money(left)} left` : `${money(-left)} too much`}</p>
            </>
          )}
          <Toggle label="Paid in more than one way" checked={split} onChange={setSplit} />
          {!customer && <p className="text-xs text-slate-500">To sell on credit, choose a customer on the bill first.</p>}
        </div>
      )}
    </Modal>
  )
}

const Saved = ({ bill, shop, settings, onClose }) => (
  <Modal open onClose={onClose} title="Bill saved" subtitle={bill.invoiceNumber} footer={<><Button variant="outline" onClick={() => printBill(bill, shop, settings)}><Printer />Print</Button><Button onClick={onClose} autoFocus>Next bill</Button></>}>
    <p className="text-center text-4xl font-bold text-slate-900">{money(Math.abs(bill.total))}</p>
    <p className="mt-2 text-center text-sm text-slate-500">{bill.payments.map((p) => `${MODES[p.mode]} ${money(Math.abs(p.amount))}`).join(" · ") || "Nothing to pay"}</p>
  </Modal>
)

const Held = ({ held, onClose, onOpen, onDelete, busy }) => (
  <Modal open onClose={onClose} title="Bills on hold">
    {!held.length ? <Empty title="No bills on hold" /> : (
      <ul className="divide-y divide-border">
        {held.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-3 py-3">
            <span className="text-sm"><b className="block text-slate-900">{h.draft.customer?.name || h.draft.customerName || "Walk-in customer"}</b><span className="text-slate-500">{count(h.draft.lines.length)} items · {formatDateTime(h.at)}</span></span>
            <span className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => onDelete(h)} aria-label="Delete"><Trash2 /></Button><Button size="sm" disabled={busy} onClick={() => onOpen(h)}>Open</Button></span>
          </li>
        ))}
      </ul>
    )}
  </Modal>
)

/* ---------- the bill on the right ---------- */

function Line({ line, onChange, onEdit, onRemove }) {
  const quantity = Number(line.quantity)
  return (
    <li className="py-3 first:pt-0">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onEdit} className="min-w-0 text-left"><span className="block text-sm font-semibold text-slate-900 break-words">{line.name}</span><span className="text-xs text-slate-500">{[line.variantName, `${money(line.price)} each`, line.discount > 0 && `${money(line.discount)} off`].filter(Boolean).join(" · ")}</span></button>
        <span className="shrink-0 text-sm font-bold tabular-nums">{money(lineTotal(line))}</span>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center rounded-lg border border-border">
          <button type="button" aria-label={`One less ${line.name}`} onClick={() => (quantity > 1 ? onChange({ quantity: quantity - 1 }) : onRemove())} className="p-2 hover:bg-gold-50"><Minus className="w-4 h-4" /></button>
          <span className="min-w-10 text-center text-sm font-bold tabular-nums">{line.quantity}</span>
          <button type="button" aria-label={`One more ${line.name}`} onClick={() => onChange({ quantity: quantity + 1 })} className="p-2 hover:bg-gold-50"><Plus className="w-4 h-4" /></button>
        </div>
        <span className="flex items-center gap-1">
          {line.productId && quantity > line.stock && <span className="mr-1 text-xs font-medium text-amber-800">Only {count(line.stock)} counted</span>}
          <button type="button" aria-label={`Change ${line.name}`} onClick={onEdit} className="p-2 text-slate-500 hover:text-gold-700"><Pencil className="w-4 h-4" /></button>
          <button type="button" aria-label={`Remove ${line.name}`} onClick={onRemove} className="p-2 text-slate-500 hover:text-red-700"><Trash2 className="w-4 h-4" /></button>
        </span>
      </div>
    </li>
  )
}

function TillScreen({ settings, changeHeld }) {
  const { api, base, shop } = usePos()
  const navigate = useNavigate()
  const key = TILL_KEY(shop._id)
  const [draft, setDraft] = useState(() => readDraft(key))
  const [find, setFind] = useState("")
  const [show, setShow] = useState("products") // on a phone: products or the bill
  const [open, setOpen] = useState("") // "pay", "held", "other" or a line's key
  const [saved, setSaved] = useState(null)
  const search = useRef(null)
  const { busy, run } = useAction()
  const [q, setQ] = useState("")
  const products = useQuery(() => api.get("/products", { q, limit: 60 }), [q])
  const totals = billTotals(draft, settings.roundToRupee)
  const held = settings.heldBills || []
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(draft)) } catch { /* private mode */ } }, [key, draft])
  useEffect(() => { const timer = setTimeout(() => setQ(find.trim()), 250); return () => clearTimeout(timer) }, [find])

  const set = (changes) => setDraft((d) => ({ ...d, ...changes }))
  const changeLine = (lineKey, changes) => setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === lineKey ? { ...l, ...changes } : l)) }))
  const addItem = (item) => setDraft((d) => {
    const same = item.variantId && d.lines.find((l) => l.variantId === item.variantId)
    if (same) return { ...d, lines: d.lines.map((l) => (l === same ? { ...l, quantity: Number(l.quantity) + 1 } : l)) }
    return { ...d, lines: [...d.lines, { ...item, key: crypto.randomUUID(), quantity: 1, discount: 0 }] }
  })
  const [choose, sizeDialog] = useSizeChoice(addItem)
  const scan = async (event) => {
    event.preventDefault()
    const code = find.trim()
    if (!code) return
    try {
      const item = await itemByCode(api, code)
      if (item) { addItem(item); setFind("") }
      else {
        const { items } = await api.get("/products", { q: code, limit: 2 })
        if (items.length === 1) { choose(items[0]); setFind("") }
        else if (!items.length) toast.error(`Nothing found for ${code}`)
      }
    } catch (err) { toast.error(err.message) }
    search.current?.focus()
  }
  const clear = () => { setDraft(newBill()); setShow("products") }
  const pay = async (payments) => {
    const bill = await run(() => api.post("/bills", {
      clientId: draft.clientId, customerId: draft.customer?._id || null, customerName: draft.customerName, customerPhone: draft.customerPhone, note: draft.note,
      items: draft.lines.map((l) => ({ productId: l.productId || null, variantId: l.variantId || null, name: l.name, quantity: Number(l.quantity), price: Number(l.price), discount: Number(l.discount) || 0, gstRate: l.gstRate })),
      billDiscount: Number(draft.billDiscount) || 0, payments,
      exchange: draft.exchange ? { billId: draft.exchange.bill._id, items: draft.exchange.items } : null,
    }))
    if (bill) { setOpen(""); setSaved(bill); clear(); products.reload() }
  }
  const hold = async () => {
    const ok = await run(() => changeHeld((list) => [...list, { id: draft.clientId, at: new Date().toISOString(), draft }]), { done: "Bill is on hold" })
    if (ok) clear()
  }
  const dropHeld = (h) => run(() => changeHeld((list) => list.filter((x) => x.id !== h.id)))
  const openHeld = async (h) => {
    if (draft.lines.length) { toast.error("Finish, hold or clear the bill on screen first"); return }
    if (await dropHeld(h)) { setDraft(h.draft); setOpen("") }
  }
  const editing = draft.lines.find((l) => l.key === open)
  const empty = !draft.lines.length && !draft.exchange
  const tooMuch = Number(draft.billDiscount || 0) > totals.subtotal

  return (
    <div className="p-4 lg:p-6 pb-24 lg:pb-6">
      <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
        <section className={cn("min-w-0 space-y-4", show === "bill" && "hidden lg:block")}>
          <form onSubmit={scan} className="flex gap-2">
            <span className="relative flex-1">
              <ScanLine className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gold-600" />
              <input ref={search} autoFocus type="search" name="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Scan a barcode or type a name" aria-label="Scan a barcode or type a name" className={cn(inputClass, "py-3 pl-11 text-base")} />
            </span>
            <Button variant="outline" className="h-auto" onClick={() => setOpen("other")}><Plus />Other item</Button>
          </form>
          <Loaded query={products}>
            {({ items }) => (!items.length ? <Card><Empty title="No products found">Only products that are on sale are shown here.</Empty></Card> : (
              <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {items.map((p) => {
                  const stock = p.variants.reduce((sum, v) => sum + v.stock, 0)
                  return (
                    <li key={p._id}>
                      <button type="button" onClick={() => choose(p)} className="flex h-full w-full flex-col rounded-xl border border-border bg-white p-3 text-left shadow-sm hover:border-gold-400 hover:shadow-md">
                        <Picture src={p.images?.[0]} className="mb-2 h-20 w-full object-contain" />
                        <span className="line-clamp-2 text-sm font-semibold text-slate-900">{p.name}</span>
                        <span className="mt-auto flex items-end justify-between gap-2 pt-2"><span className="text-sm font-bold text-gold-800">{money(Math.min(...p.variants.map((v) => v.price)))}</span><span className={cn("text-xs", stock <= 0 ? "font-semibold text-red-700" : "text-slate-500")}>{p.variants.length > 1 ? `${p.variants.length} sizes` : `${count(stock)} left`}</span></span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ))}
          </Loaded>
        </section>

        <Card
          className={cn("lg:sticky lg:top-4", show === "products" && "hidden lg:block")} title="Bill"
          actions={<span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setOpen("held")}><PauseCircle />On hold{held.length ? ` (${held.length})` : ""}</Button>{!empty && <Button size="sm" variant="ghost" onClick={clear}>Clear</Button>}</span>}
        >
          {draft.exchange && (
            <div className="mb-3 rounded-lg border border-gold-300 bg-gold-50 p-3 text-sm">
              <p className="flex justify-between font-semibold text-slate-900"><span>Taken back from {draft.exchange.bill.invoiceNumber}</span><span>-{money(totals.credit)}</span></p>
              <ul className="mt-1 text-xs text-slate-600">{draft.exchange.items.map(({ itemId, quantity }) => <li key={itemId}>{quantity} x {sizeName(draft.exchange.bill.items.find((i) => i._id === itemId))}</li>)}</ul>
            </div>
          )}
          {empty ? <Empty title="No items yet">Scan or tap a product to add it.</Empty> : (
            <ul className="max-h-[45vh] overflow-y-auto divide-y divide-border">
              {draft.lines.map((l) => <Line key={l.key} line={l} onChange={(c) => changeLine(l.key, c)} onEdit={() => setOpen(l.key)} onRemove={() => set({ lines: draft.lines.filter((x) => x.key !== l.key) })} />)}
            </ul>
          )}
          <div className="mt-3 space-y-3 border-t border-border pt-3">
            <PartyPicker kind="customer" value={draft.customer} onChange={(customer) => set({ customer })} />
            {!draft.customer && (
              <div className="grid grid-cols-2 gap-2">
                <TextInput aria-label="Customer's name" placeholder="Name" maxLength={120} value={draft.customerName} onChange={(customerName) => set({ customerName })} />
                <TextInput aria-label="Customer's phone" placeholder="Phone" type="tel" maxLength={15} value={draft.customerPhone} onChange={(customerPhone) => set({ customerPhone })} />
              </div>
            )}
            <div className="space-y-1.5 text-sm">
              <p className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="tabular-nums">{money(totals.subtotal)}</span></p>
              <label className="flex items-center justify-between gap-4"><span className="text-slate-500">Discount</span><span className="w-28"><NumberInput prefix="₹" className="py-1 text-right" value={draft.billDiscount} onChange={(billDiscount) => set({ billDiscount })} /></span></label>
              {tooMuch && <p className="text-xs text-red-700">The discount is more than the bill</p>}
              {totals.roundOff !== 0 && <p className="flex justify-between"><span className="text-slate-500">Round off</span><span className="tabular-nums">{money(totals.roundOff)}</span></p>}
              <p className="flex justify-between text-xl font-bold text-slate-900"><span>{totals.total < 0 ? "To give back" : "Total"}</span><span className="tabular-nums">{money(Math.abs(totals.total))}</span></p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="lg" disabled={!draft.lines.length || Boolean(draft.exchange) || Boolean(busy)} onClick={hold}>Hold</Button>
              <Button size="lg" className="flex-1" disabled={empty || tooMuch} onClick={() => setOpen("pay")}>{totals.total < 0 ? "Give back" : "Take payment"}</Button>
            </div>
          </div>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-[var(--seller-tabs,0px)] z-30 border-t border-border bg-white p-3 lg:hidden">
        <Button size="lg" className="w-full" onClick={() => setShow(show === "products" ? "bill" : "products")}>
          {show === "products" ? <><ShoppingCart />See bill · {count(totals.items)} items · {money(Math.abs(totals.total))}</> : "Add more products"}
        </Button>
      </div>

      {sizeDialog}
      {editing && <LineEditor line={editing} onClose={() => setOpen("")} onSave={(changes) => { changeLine(editing.key, changes); setOpen("") }} />}
      {open === "other" && <OtherItem onClose={() => setOpen("")} onAdd={(item) => { addItem(item); setOpen("") }} />}
      {open === "pay" && <Payment total={totals.total} customer={draft.customer} busy={Boolean(busy)} onClose={() => setOpen("")} onPay={pay} />}
      {open === "held" && <Held held={held} busy={Boolean(busy)} onClose={() => setOpen("")} onOpen={openHeld} onDelete={dropHeld} />}
      {saved && <Saved bill={saved} shop={shop} settings={settings} onClose={() => { setSaved(null); if (saved.exchangeOf) navigate(`${base}/bills/${saved._id}`); else search.current?.focus() }} />}
    </div>
  )
}

export default function Till() {
  const { api } = usePos()
  const settings = useQuery(() => api.get("/settings"))
  // Another till may have held a bill since this page was opened, so the list is read again first.
  const changeHeld = async (change) => {
    const { heldBills } = await api.get("/settings")
    settings.setData(await api.patch("/settings", { heldBills: change(heldBills) }))
  }
  return <Loaded query={settings}>{(data) => <TillScreen settings={data} changeHeld={changeHeld} />}</Loaded>
}
