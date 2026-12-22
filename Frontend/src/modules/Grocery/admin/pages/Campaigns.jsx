import { useState } from "react"
import { Plus, Store, Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useForm, useQuery } from "../../shared/hooks"
import { formatDateTime, fromLocalInput, money, toLocalInput } from "../../shared/format"
import { Button, ConfirmButton, Empty, Field, FormModal, ListCard, Loaded, Modal, NumberInput, Page, Pager, Picture, Pill, SearchBox, Select, Tabs, TextArea, TextInput, Uploader } from "../../shared/ui"
import { CategoryTicks, useCategories } from "../pickers"
import { timeState } from "./Coupons"

const DAY = 24 * 60 * 60 * 1000
const at = (days) => new Date(Date.now() + days * DAY).toISOString()
const blank = () => ({ name: "", description: "", bannerImage: "", discountType: "percent", discountValue: "", maxDiscount: 0, categoryIds: [], joinBy: at(3), startsAt: at(4), endsAt: at(11), status: "draft" })

const CAMPAIGN_PRESETS = [
  { label: "Winter Sale 15%", name: "Winter Grocery Fest", discountType: "percent", discountValue: 15, maxDiscount: 100, status: "published", description: "Join our winter grocery sale and boost store visibility." },
  { label: "Weekend ₹20 Off", name: "Weekend Mega Saver", discountType: "flat", discountValue: 20, maxDiscount: 0, status: "published", description: "Flat ₹20 off per unit on daily essentials for weekend shoppers." },
  { label: "Flash 25% Off", name: "Super Flash Sale", discountType: "percent", discountValue: 25, maxDiscount: 150, status: "published", description: "Limited-time 25% discount campaign on top-selling groceries." },
]

function CampaignForm({ campaign, categories, onClose, onSaved }) {
  const { busy, run } = useAction()
  const { values: v, bind, set } = useForm(() => Object.fromEntries(Object.entries(blank()).map(([k, d]) => [k, campaign[k] ?? d])))
  const date = (field) => ({ value: toLocalInput(v[field]), onChange: (text) => text && set(field, fromLocalInput(text)) })
  const applyPreset = (p) => {
    set("name", p.name)
    set("discountType", p.discountType)
    set("discountValue", p.discountValue)
    set("maxDiscount", p.maxDiscount)
    set("status", p.status)
    set("description", p.description)
  }
  const save = async () => {
    const body = { ...v, maxDiscount: v.discountType === "percent" ? v.maxDiscount : 0 }
    if (await run(() => (campaign._id ? adminApi.patch(`/campaigns/${campaign._id}`, body) : adminApi.post("/campaigns", body)), { done: "Campaign saved" })) onSaved()
  }
  return (
    <FormModal open wide onClose={onClose} busy={busy} onSave={save} title={campaign._id ? "Edit campaign" : "Add campaign"} subtitle="Sellers join with their own products and pay for the discount">
      <div className="grid sm:grid-cols-2 gap-4">
        {!campaign._id && (
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-semibold text-slate-600">Quick templates</p>
            <div className="flex flex-wrap gap-1.5">
              {CAMPAIGN_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition active:scale-95 ${v.name === p.name ? "border-[#B8902A] bg-[#FBF7EB] text-[#8C6914]" : "border-border bg-white text-slate-700 hover:border-[#D4AF37] hover:bg-[#FFFDF6]"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Name" required className="sm:col-span-2"><TextInput required maxLength={120} autoFocus placeholder="Diwali grocery sale" {...bind("name")} /></Field>
        <Field label="Discount"><Select {...bind("discountType")} options={[["percent", "Percent"], ["flat", "Fixed amount per unit"]]} /></Field>
        <Field label={v.discountType === "percent" ? "Percent off" : "Amount off"} required><NumberInput required min="0.01" max={v.discountType === "percent" ? 100 : undefined} suffix={v.discountType === "percent" ? "%" : "₹"} {...bind("discountValue")} /></Field>
        {v.discountType === "percent" && <Field label="Most it can take off per unit" hint="0 means no limit"><NumberInput prefix="₹" {...bind("maxDiscount")} /></Field>}
        <Field label="Sellers can join until" required><TextInput type="datetime-local" required {...date("joinBy")} /></Field>
        <Field label="Sale starts" required className="sm:col-start-1"><TextInput type="datetime-local" required {...date("startsAt")} /></Field>
        <Field label="Sale ends" required><TextInput type="datetime-local" required {...date("endsAt")} /></Field>
        <Field label="Status" hint="Sellers see it once published"><Select {...bind("status")} options={[["draft", "Draft"], ["published", "Published"], ["paused", "Paused"], ["cancelled", "Cancelled"]]} /></Field>
        <Field group label="Banner"><Uploader folder="grocery/campaigns" {...bind("bannerImage")} /></Field>
        <Field group label="Only for these categories" hint="None ticked means everything" className="sm:col-span-2"><CategoryTicks list={categories} value={v.categoryIds} onChange={(ids) => set("categoryIds", ids)} /></Field>
        <Field label="Message to sellers" className="sm:col-span-2"><TextArea rows={2} maxLength={500} {...bind("description")} /></Field>
      </div>
    </FormModal>
  )
}

function Entries({ campaign, onClose }) {
  const [page, setPage] = useState(1)
  const query = useQuery(() => adminApi.get(`/campaigns/${campaign._id}/entries`, { page }), [campaign._id, page])
  return (
    <Modal open wide onClose={onClose} title={campaign.name} subtitle="Shops that answered">
      <Loaded query={query}>
        {(data) => (data.items.length ? (
          <>
            <ul className="divide-y divide-border">
              {data.items.map((e) => (
                <li key={e._id} className="py-3">
                  <div className="flex items-center justify-between gap-3"><p className="font-semibold text-slate-900">{e.sellerId?.shopName || "Removed shop"} <span className="text-xs font-normal text-slate-500">{e.sellerId?.phone}</span></p><Pill status={e.status} /></div>
                  {e.productIds.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{e.productIds.map((p) => <span key={p._id} className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-xs"><Picture src={p.images?.[0]} className="w-6 h-6" />{p.name} · {money(p.minPrice)}</span>)}</div>}
                </li>
              ))}
            </ul>
            <Pager data={data} onPage={setPage} />
          </>
        ) : <Empty title="No shop has answered yet" />)}
      </Loaded>
    </Modal>
  )
}

export default function Campaigns() {
  const [f, setFilters] = useFilters()
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const categories = useCategories()
  const query = useQuery(() => adminApi.get("/campaigns", { page: f.page, q: f.q, status: f.status }), [JSON.stringify(f)])
  return (
    <Page title="Campaigns" subtitle="Sales that sellers join with their own products" actions={<Button onClick={() => setEditing({})}><Plus />Add campaign</Button>}>
      <Tabs value={f.status || ""} onChange={(status) => setFilters({ status })} tabs={[["", "All"], ["draft", "Drafts"], ["published", "Published"], ["paused", "Paused"], ["cancelled", "Cancelled"]]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={setEditing} empty={<Empty title="No campaigns here" />}
        filters={<SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Campaign name" />}
        columns={[
          { title: "Campaign", cell: (c) => <div className="flex items-center gap-3"><Picture src={c.bannerImage} /><span className="font-semibold text-slate-900">{c.name}</span></div> },
          { title: "Discount", cell: (c) => (c.discountType === "percent" ? `${c.discountValue}%` : money(c.discountValue)) },
          { title: "Join until", cell: (c) => formatDateTime(c.joinBy) },
          { title: "Sale", cell: (c) => <span className="text-xs">{formatDateTime(c.startsAt)}<br />to {formatDateTime(c.endsAt)}</span> },
          { title: "Status", cell: (c) => { const [label, tone] = timeState(c); return <span className="flex flex-wrap gap-1"><Pill status={c.status} />{c.status === "published" && <Pill label={label} tone={tone} />}</span> } },
          {
            title: "", right: true, cell: (c) => (
              <span className="flex justify-end gap-1">
                <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setViewing(c) }}><Store />Shops</Button>
                <ConfirmButton size="icon-sm" variant="ghost" danger aria-label={`Delete ${c.name}`} title={`Delete ${c.name}?`} body="Prices go back to normal at once. Orders already placed keep their price." confirmLabel="Delete" done="Campaign deleted" onConfirm={async () => { await adminApi.del(`/campaigns/${c._id}`); query.reload() }}><Trash2 /></ConfirmButton>
              </span>
            ),
          },
        ]}
      />
      {editing && <CampaignForm campaign={editing} categories={categories.list} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); query.reload() }} />}
      {viewing && <Entries campaign={viewing} onClose={() => setViewing(null)} />}
    </Page>
  )
}
