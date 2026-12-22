import { useState } from "react"
import { Check, Copy, Plus, Sparkles, Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useForm, useQuery } from "../../shared/hooks"
import { count, formatDate, formatDateTime, fromLocalInput, money, toLocalInput } from "../../shared/format"
import { Button, ConfirmButton, Empty, Field, FormModal, ListCard, NumberInput, Page, Pill, SearchBox, Select, TextInput, Toggle } from "../../shared/ui"
import { CategoryTicks, useCategories } from "../pickers"

const WEEK = 7 * 24 * 60 * 60 * 1000
const blank = () => ({ code: "", title: "", description: "", type: "percent", value: "", maxDiscount: 0, minOrder: 0, usageLimit: 0, perUserLimit: 1, firstOrderOnly: false, categoryIds: [], startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + WEEK).toISOString(), isActive: true, isHidden: false })
const offer = (c) => (c.type === "free_delivery" ? "Free delivery" : c.type === "percent" ? `${c.value || 0}% off${c.maxDiscount ? `, up to ${money(c.maxDiscount)}` : ""}` : `${money(c.value || 0)} off`)
const stubBadge = (c) => (c.type === "free_delivery" ? ["FREE", "DELIVERY"] : c.type === "percent" ? [`${c.value || 0}%`, "OFF"] : [money(c.value || 0), "OFF"])

const PRESETS = [
  { label: "First Order 20%", code: "WELCOME20", title: "20% off your first order", type: "percent", value: 20, maxDiscount: 100, minOrder: 199, perUserLimit: 1, firstOrderOnly: true },
  { label: "Free Delivery", code: "FREEDEL", title: "Free delivery on your basket", type: "free_delivery", value: 0, maxDiscount: 0, minOrder: 149, perUserLimit: 3, firstOrderOnly: false },
  { label: "Flat ₹50 Off", code: "SAVE50", title: "Flat ₹50 off groceries", type: "flat", value: 50, maxDiscount: 0, minOrder: 299, perUserLimit: 2, firstOrderOnly: false },
  { label: "Mega ₹100 Off", code: "MEGA100", title: "Big basket ₹100 savings", type: "flat", value: 100, maxDiscount: 0, minOrder: 599, perUserLimit: 1, firstOrderOnly: false },
  { label: "Weekend 15%", code: "WEEKEND15", title: "Weekend special 15% off", type: "percent", value: 15, maxDiscount: 150, minOrder: 399, perUserLimit: 2, firstOrderOnly: false },
]

function CouponPreview({ coupon }) {
  const [top, bottom] = stubBadge(coupon)
  const worth = offer(coupon)
  const meta = [coupon.title && worth, coupon.minOrder > 0 && `on orders above ${money(coupon.minOrder)}`, coupon.firstOrderOnly && "first order only", coupon.endsAt && `until ${formatDate(coupon.endsAt)}`].filter(Boolean).join(", ")
  return (
    <div className="sm:col-span-2">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Sparkles className="h-3.5 w-3.5 text-gold-600" />Live customer preview</p>
      <div className="relative flex max-w-[300px] items-stretch overflow-hidden rounded-2xl border border-[#D4AF37]/60 bg-white shadow-sm">
        <span aria-hidden className="pointer-events-none absolute -top-2 left-[74px] z-10 h-4 w-4 rounded-full border border-[#D4AF37]/40 bg-white" />
        <span aria-hidden className="pointer-events-none absolute -bottom-2 left-[74px] z-10 h-4 w-4 rounded-full border border-[#D4AF37]/40 bg-white" />
        <span className="flex w-[82px] shrink-0 flex-col items-center justify-center bg-gold-gradient px-2 py-3 text-center text-[#17130B]">
          <span className="text-base font-black leading-none">{top}</span>
          <span className="mt-1 text-[10px] font-extrabold tracking-widest opacity-80">{bottom}</span>
        </span>
        <div className="min-w-0 flex-1 border-l-2 border-dashed border-[#E6D6A6] p-3">
          <p className="truncate text-sm font-extrabold text-slate-900">{coupon.title || worth}</p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">{meta || "Set offer details below"}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-[#B8902A]/60 bg-[#FBF7EB] px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-[#8C6914]">
              {(coupon.code || "CODE").toUpperCase()}
              <Copy className="h-3 w-3" />
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#067647]"><Check className="h-3 w-3" />Tap to apply</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Draft, upcoming, running or over, from the dates and the switch. */
export function timeState({ startsAt, endsAt }, on = true) {
  const now = Date.now()
  if (new Date(endsAt) <= now) return ["Over", "gray"]
  if (!on) return ["Switched off", "gray"]
  return new Date(startsAt) > now ? ["Starts later", "amber"] : ["Running", "green"]
}

function CouponForm({ coupon, categories, onClose, onSaved }) {
  const { busy, run } = useAction()
  const { values: v, bind, set } = useForm(() => Object.fromEntries(Object.entries(blank()).map(([k, d]) => [k, coupon[k] ?? d])))
  const date = (field) => ({ value: toLocalInput(v[field]), onChange: (text) => text && set(field, fromLocalInput(text)) })
  const applyPreset = (p) => {
    set("code", p.code)
    set("title", p.title)
    set("type", p.type)
    set("value", p.value)
    set("maxDiscount", p.maxDiscount)
    set("minOrder", p.minOrder)
    set("perUserLimit", p.perUserLimit)
    set("firstOrderOnly", p.firstOrderOnly)
  }
  const save = async () => {
    const body = { ...v, code: String(v.code || "").trim().toUpperCase(), value: v.type === "free_delivery" ? 0 : v.value, maxDiscount: v.type === "flat" ? 0 : v.maxDiscount }
    if (await run(() => (coupon._id ? adminApi.patch(`/coupons/${coupon._id}`, body) : adminApi.post("/coupons", body)), { done: "Coupon saved" })) onSaved()
  }
  return (
    <FormModal open wide onClose={onClose} busy={busy} onSave={save} title={coupon._id ? `Edit ${coupon.code}` : "Add coupon"} subtitle="The discount is paid by SwaadExpress, not by the shop">
      <div className="grid sm:grid-cols-2 gap-4">
        {!coupon._id && (
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-semibold text-slate-600">Quick templates</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition active:scale-95 ${v.code === p.code ? "border-[#B8902A] bg-[#FBF7EB] text-[#8C6914]" : "border-border bg-white text-slate-700 hover:border-[#D4AF37] hover:bg-[#FFFDF6]"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <CouponPreview coupon={v} />
        <Field label="Code" required hint="3 to 30 letters and numbers"><TextInput required pattern="[A-Za-z0-9_\-]{3,30}" title="3 to 30 letters and numbers" name="coupon-code" autoComplete="off" spellCheck={false} className="uppercase" autoFocus {...bind("code")} /></Field>
        <Field label="Title shown to customers"><TextInput maxLength={120} autoComplete="off" placeholder="20% off your first order" {...bind("title")} /></Field>
        <Field label="Discount"><Select {...bind("type")} options={[["percent", "Percent"], ["flat", "Fixed amount"], ["free_delivery", "Free delivery"]]} /></Field>
        {v.type !== "free_delivery" && <Field label={v.type === "percent" ? "Percent off" : "Amount off"} required><NumberInput required min={v.type === "percent" ? 1 : 0.01} max={v.type === "percent" ? 100 : undefined} suffix={v.type === "percent" ? "%" : "₹"} {...bind("value")} /></Field>}
        {v.type !== "flat" && <Field label="Most it can take off" hint="0 means no limit"><NumberInput prefix="₹" {...bind("maxDiscount")} /></Field>}
        <Field label="Smallest order"><NumberInput prefix="₹" {...bind("minOrder")} /></Field>
        <Field label="Uses in total" hint="0 means no limit"><NumberInput step="1" {...bind("usageLimit")} /></Field>
        <Field label="Uses per customer" hint="0 means no limit"><NumberInput step="1" {...bind("perUserLimit")} /></Field>
        <Field label="Starts" required><TextInput type="datetime-local" required {...date("startsAt")} /></Field>
        <Field label="Ends" required><TextInput type="datetime-local" required {...date("endsAt")} /></Field>
        <Field group label="Only for these categories" hint="None ticked means everything" className="sm:col-span-2"><CategoryTicks list={categories} value={v.categoryIds} onChange={(ids) => set("categoryIds", ids)} /></Field>
        <Field label="Details" className="sm:col-span-2"><TextInput maxLength={500} {...bind("description")} /></Field>
        <div className="sm:col-span-2 divide-y divide-border">
          <Toggle label="First grocery order only" checked={v.firstOrderOnly} onChange={(on) => set("firstOrderOnly", on)} />
          <Toggle label="Keep out of the coupon list" hint="It still works when the code is typed" checked={v.isHidden} onChange={(on) => set("isHidden", on)} />
          <Toggle label="Switched on" checked={v.isActive} onChange={(on) => set("isActive", on)} />
        </div>
      </div>
    </FormModal>
  )
}

export default function Coupons() {
  const [f, setFilters] = useFilters()
  const [editing, setEditing] = useState(null)
  const categories = useCategories()
  const query = useQuery(() => adminApi.get("/coupons", { page: f.page, q: f.q }), [JSON.stringify(f)])
  return (
    <Page title="Coupons" subtitle="Codes customers use on grocery orders" actions={<Button onClick={() => setEditing({})}><Plus />Add coupon</Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={setEditing} empty={<Empty title="No coupons yet" />}
        filters={<SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Coupon code" />}
        columns={[
          { title: "Code", cell: (c) => <><span className="font-semibold text-slate-900">{c.code}</span><span className="block text-xs text-slate-500">{c.title}</span></> },
          { title: "Offer", cell: (c) => <>{offer(c)}{c.minOrder > 0 && <span className="block text-xs text-slate-500">Orders from {money(c.minOrder)}</span>}</> },
          { title: "Used", right: true, cell: (c) => `${count(c.usedCount)}${c.usageLimit ? ` of ${count(c.usageLimit)}` : ""}` },
          { title: "Valid", cell: (c) => <span className="text-xs">{formatDateTime(c.startsAt)}<br />to {formatDateTime(c.endsAt)}</span> },
          { title: "Status", cell: (c) => { const [label, tone] = timeState(c, c.isActive); return <span className="flex flex-wrap gap-1"><Pill label={label} tone={tone} />{c.isHidden && <Pill label="Unlisted" tone="gray" />}</span> } },
          { title: "", right: true, cell: (c) => <ConfirmButton size="icon-sm" variant="ghost" danger aria-label={`Delete ${c.code}`} title={`Delete ${c.code}?`} body="Orders that already used it are not changed." confirmLabel="Delete" done="Coupon deleted" onConfirm={async () => { await adminApi.del(`/coupons/${c._id}`); query.reload() }}><Trash2 /></ConfirmButton> },
        ]}
      />
      {editing && <CouponForm coupon={editing} categories={categories.list} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); query.reload() }} />}
    </Page>
  )
}
