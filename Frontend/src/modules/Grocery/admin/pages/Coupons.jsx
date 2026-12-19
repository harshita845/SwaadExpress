import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useForm, useQuery } from "../../shared/hooks"
import { count, formatDateTime, fromLocalInput, money, toLocalInput } from "../../shared/format"
import { Button, ConfirmButton, Empty, Field, FormModal, ListCard, NumberInput, Page, Pill, SearchBox, Select, TextInput, Toggle } from "../../shared/ui"
import { CategoryTicks, useCategories } from "../pickers"

const WEEK = 7 * 24 * 60 * 60 * 1000
const blank = () => ({ code: "", title: "", description: "", type: "percent", value: "", maxDiscount: 0, minOrder: 0, usageLimit: 0, perUserLimit: 1, firstOrderOnly: false, categoryIds: [], startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + WEEK).toISOString(), isActive: true, isHidden: false })
const offer = (c) => (c.type === "free_delivery" ? "Free delivery" : c.type === "percent" ? `${c.value}% off${c.maxDiscount ? `, up to ${money(c.maxDiscount)}` : ""}` : `${money(c.value)} off`)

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
  const save = async () => {
    const body = { ...v, value: v.type === "free_delivery" ? 0 : v.value, maxDiscount: v.type === "flat" ? 0 : v.maxDiscount }
    if (await run(() => (coupon._id ? adminApi.patch(`/coupons/${coupon._id}`, body) : adminApi.post("/coupons", body)), { done: "Coupon saved" })) onSaved()
  }
  return (
    <FormModal open wide onClose={onClose} busy={busy} onSave={save} title={coupon._id ? `Edit ${coupon.code}` : "Add coupon"} subtitle="The discount is paid by SwaadExpress, not by the shop">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Code" required hint="3 to 30 letters and numbers"><TextInput required pattern="[A-Za-z0-9_\-]{3,30}" title="3 to 30 letters and numbers" className="uppercase" autoFocus {...bind("code")} /></Field>
        <Field label="Title shown to customers"><TextInput maxLength={120} placeholder="20% off your first order" {...bind("title")} /></Field>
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
