import { useState } from "react"
import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useForm, useQuery } from "../../shared/hooks"
import { Button, Card, ConfirmButton, Empty, Field, FormModal, Loaded, NumberInput, Page, Picture, Pill, Select, Tabs, TextArea, TextInput, Toggle, Uploader } from "../../shared/ui"
import BannerCard from "../../shared/BannerCard"
import { BANNER_PALETTE } from "../../shared/banner"
import { fromLocalInput, toLocalInput } from "../../shared/format"
import { CategorySelect } from "../../shared/categories"
import { CategoryTicks, EntityPicker, useCategories } from "../pickers"

const TYPES = {
  hero: ["Big banner", "Wide pictures at the top, one at a time"],
  banners: ["Banner row", "Smaller pictures side by side"],
  notice: ["Announcement", "Short lines that take turns, like a festival wish or late hours"],
  categories: ["Categories", "Shortcuts to all categories, or the ones you choose"],
  products: ["Products", "A row or grid of products"],
  offer: ["Offer block", "Products on a coloured background with a picture"],
  campaign: ["Sale with countdown", "Running campaigns with their products and the time left. Hidden while there is none"],
  coupons: ["Coupons", "Running coupons a customer can tap to use. Hidden while there is none"],
  brands: ["Brands", "Brands that shops near the customer sell"],
  sellers: ["Shops", "Shops that deliver to the customer"],
  again: ["Buy again", "Products this customer had delivered before. Only for signed-in customers"],
}
const NEW_BANNER = { style: "photo", image: "", title: "", subtitle: "", buttonText: "", backgroundColor: "", linkType: "none", linkValue: "", startsAt: null, endsAt: null, isActive: true }

const ColourField = ({ label = "Background colour", hint, value, onChange, swatches }) => (
  <Field group label={label} hint={hint}>
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input type="color" name="colour" aria-label={`Pick: ${label}`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#F7E7C6"} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-input bg-white p-1" />
        <TextInput aria-label={label} placeholder="#F7E7C6" pattern="#[0-9A-Fa-f]{6}" title="A colour like #F7E7C6" value={value} onChange={onChange} />
      </div>
      {swatches && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange("")}
            aria-pressed={!value}
            className={`h-6 rounded-full border px-2 text-[11px] font-semibold transition ${!value ? "border-gold-700 bg-gold-100 text-gold-900" : "border-border bg-white text-slate-600 hover:border-gold-400"}`}
          >
            Gold
          </button>
          {swatches.map(({ hex, name }) => (
            <button
              key={hex}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={value?.toUpperCase() === hex}
              onClick={() => onChange(hex)}
              style={{ backgroundColor: hex }}
              className={`h-6 w-6 rounded-full border transition ${value?.toUpperCase() === hex ? "scale-110 ring-2 ring-gold-600 ring-offset-1 border-white" : "border-black/15 hover:scale-105"}`}
            />
          ))}
        </div>
      )}
    </div>
  </Field>
)
const LINKS = [["none", "No link"], ["header", "Main tab"], ["category", "Category"], ["subcategory", "Subcategory"], ["product", "Product"], ["seller", "Shop"], ["campaign", "Campaign"], ["url", "Web address"]]
const BLANK = { type: "hero", title: "", subtitle: "", image: "", backgroundColor: "", banners: [], categoryIds: [], productIds: [], sellerIds: [], brandIds: [], campaignId: null, messages: [], autoplaySeconds: 4, sort: "popular", limit: 12, layout: "row", columns: 4, isActive: true }

/** What customers would see of this banner now; empty when it is simply on. */
function bannerState(b, now = Date.now()) {
  if (!b.isActive) return "Hidden"
  if (b.endsAt && new Date(b.endsAt) <= now) return "Ended"
  return b.startsAt && new Date(b.startsAt) > now ? "Scheduled" : ""
}

function BannerEditor({ banner, big, categories, campaigns, onChange, onRemove, onMove }) {
  const set = (changes) => onChange({ ...banner, ...changes })
  const picked = { value: banner.linkValue ? [banner.linkValue] : [], onChange: ([id]) => set({ linkValue: id || "" }), max: 1 }
  return (
    <div className="rounded-lg border border-border p-3 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-500">How customers see it {bannerState(banner) && <Pill label={bannerState(banner)} tone="gray" />}</span>
        <span className="flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Move banner up" disabled={!onMove[0]} onClick={onMove[0]}><ArrowUp /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Move banner down" disabled={!onMove[1]} onClick={onMove[1]}><ArrowDown /></Button>
          <Button size="sm" variant="ghost" className="text-red-700 hover:bg-red-50" onClick={onRemove}><Trash2 />Remove</Button>
        </span>
      </div>
      <div className="max-w-sm"><BannerCard banner={banner} big={big} /></div>
      <Uploader folder="grocery/banners" value={banner.image} onChange={(image) => set({ image })} hint={banner.style === "card" ? "A product picture on a white or clear background looks best" : "A wide picture, twice as wide as it is high"} />
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Look"><Select value={banner.style || "photo"} onChange={(style) => set({ style })} options={[["photo", "Full picture"], ["card", "Coloured card with a picture"]]} /></Field>
        {banner.style === "card" && <ColourField swatches={BANNER_PALETTE} hint="Pick an aesthetic preset or leave empty for SwaadExpress gold" value={banner.backgroundColor} onChange={(backgroundColor) => set({ backgroundColor })} />}
        <Field label="Title"><TextInput maxLength={120} value={banner.title} onChange={(title) => set({ title })} /></Field>
        <Field label="Second line"><TextInput maxLength={200} value={banner.subtitle} onChange={(subtitle) => set({ subtitle })} /></Field>
        <Field label="Button" hint="Empty shows no button"><TextInput maxLength={30} placeholder="Shop now" value={banner.buttonText} onChange={(buttonText) => set({ buttonText })} /></Field>
        <Field label="Opens"><Select value={banner.linkType} onChange={(linkType) => set({ linkType, linkValue: "" })} options={LINKS} /></Field>
        {["header", "category", "subcategory"].includes(banner.linkType) && <Field label="Which one" required><CategorySelect required list={categories} types={[banner.linkType]} emptyLabel="Choose" value={banner.linkValue} onChange={(linkValue) => set({ linkValue })} /></Field>}
        {banner.linkType === "product" && <Field group label="Which product"><EntityPicker kind="products" {...picked} /></Field>}
        {banner.linkType === "seller" && <Field group label="Which shop"><EntityPicker kind="sellers" {...picked} /></Field>}
        {banner.linkType === "campaign" && <Field label="Which campaign" required><Select required value={banner.linkValue} onChange={(linkValue) => set({ linkValue })} options={[["", "Choose"], ...campaigns.map((c) => [c._id, c.name])]} /></Field>}
        {banner.linkType === "url" && <Field label="Address" required><TextInput required placeholder="https://" value={banner.linkValue} onChange={(linkValue) => set({ linkValue })} /></Field>}
        <Field label="Show from" hint="Empty means right away"><TextInput type="datetime-local" value={toLocalInput(banner.startsAt)} onChange={(v) => set({ startsAt: fromLocalInput(v) || null })} /></Field>
        <Field label="Show until" hint="Empty means until you hide it"><TextInput type="datetime-local" min={toLocalInput(banner.startsAt)} value={toLocalInput(banner.endsAt)} onChange={(v) => set({ endsAt: fromLocalInput(v) || null })} /></Field>
      </div>
      <Toggle label="Visible" checked={banner.isActive} onChange={(isActive) => set({ isActive })} />
    </div>
  )
}

/** Says what is missing, in words; empty when the section can be saved. */
function problem(v) {
  if (["hero", "banners"].includes(v.type)) {
    if (!v.banners.length) return "Add at least one banner"
    if (v.banners.some((b) => !b.image)) return "Every banner needs a picture"
    if (v.banners.some((b) => b.linkType !== "none" && !b.linkValue)) return "Choose what each banner opens"
  }
  return v.type === "notice" && !v.messages.some((m) => m.trim()) ? "Write at least one line" : ""
}

function SectionForm({ section, categories, onClose, onSaved }) {
  const { busy, run } = useAction()
  const campaigns = useQuery(() => adminApi.get("/campaigns", { limit: 100 }))
  const { values: v, bind, set } = useForm(() => Object.fromEntries(Object.entries(BLANK).map(([k, d]) => [k, section[k] ?? d])))
  const isBanners = ["hero", "banners"].includes(v.type)
  const isProducts = ["products", "offer"].includes(v.type)
  const missing = problem(v)
  const swap = (a, b) => { const next = [...v.banners]; [next[a], next[b]] = [next[b], next[a]]; set("banners", next) }
  const save = async () => {
    const work = async () => {
      if (missing) throw new Error(missing)
      const body = { ...v, messages: v.messages.map((m) => m.trim()).filter(Boolean), banners: isBanners ? v.banners.map(({ _id, ...b }) => ({ ...NEW_BANNER, ...b })) : [] }
      return section._id ? adminApi.patch(`/sections/${section._id}`, body) : adminApi.post("/sections", { ...body, headerId: section.headerId, order: section.order })
    }
    if (await run(work, { done: "Section saved" })) onSaved()
  }
  return (
    <FormModal open wide onClose={onClose} busy={busy} onSave={save} title={section._id ? "Edit section" : "Add section"} subtitle={TYPES[v.type][1]}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Kind of section" className="sm:col-span-2"><Select {...bind("type")} options={Object.entries(TYPES).map(([k, [label]]) => [k, label])} /></Field>
        <Field label="Heading"><TextInput maxLength={120} {...bind("title")} /></Field>
        <Field label="Second line"><TextInput maxLength={200} {...bind("subtitle")} /></Field>
        {v.type === "offer" && (
          <>
            <Field group label="Picture"><Uploader folder="grocery/banners" {...bind("image")} /></Field>
          </>
        )}
        {!isBanners && v.type !== "campaign" && <ColourField label="Colour behind the section" hint={v.type === "offer" ? "Empty uses a light gold" : "Empty means none"} {...bind("backgroundColor")} />}
        {v.type === "notice" && <Field label="Lines" hint="One on each line, up to 10. They take turns." className="sm:col-span-2"><TextArea rows={4} value={v.messages.join("\n")} onChange={(text) => set("messages", text.split("\n").slice(0, 10).map((m) => m.slice(0, 160)))} /></Field>}
        {v.type === "campaign" && <Field label="Which campaign" className="sm:col-span-2"><Select value={v.campaignId || ""} onChange={(id) => set("campaignId", id || null)} options={[["", "Every running campaign"], ...(campaigns.data?.items || []).map((c) => [c._id, c.name])]} /></Field>}
        {v.type === "brands" && <Field group label="Chosen brands" hint="Empty means every brand sold near the customer" className="sm:col-span-2"><EntityPicker kind="brands" value={v.brandIds} onChange={(ids) => set("brandIds", ids)} /></Field>}
        {isBanners && <Field label="Slides by itself every" hint="0 means only by hand"><NumberInput min="0" max="30" step="1" suffix="sec" {...bind("autoplaySeconds")} /></Field>}
        {isBanners && (
          <div className="sm:col-span-2 space-y-3">
            {v.banners.map((b, i) => (
              <BannerEditor key={b._id || i} banner={b} big={v.type === "hero"} categories={categories} campaigns={campaigns.data?.items || []} onChange={(next) => set("banners", v.banners.map((x, n) => (n === i ? next : x)))} onRemove={() => set("banners", v.banners.filter((_, n) => n !== i))} onMove={[i > 0 && (() => swap(i, i - 1)), i < v.banners.length - 1 && (() => swap(i, i + 1))]} />
            ))}
            {v.banners.length < 20 && <Button variant="outline" onClick={() => set("banners", [...v.banners, { ...NEW_BANNER, _id: `new-${Date.now()}` }])}><Plus />Add banner</Button>}
          </div>
        )}
        {isProducts && <Field group label="Chosen products" hint="Leave empty to fill the row automatically from the rules below" className="sm:col-span-2"><EntityPicker kind="products" {...bind("productIds")} value={v.productIds} /></Field>}
        {(v.type === "categories" || (isProducts && !v.productIds.length)) && <Field group label={v.type === "categories" ? "Categories" : "Only from these categories"} hint="None ticked means all" className="sm:col-span-2"><CategoryTicks list={categories} value={v.categoryIds} onChange={(ids) => set("categoryIds", ids)} /></Field>}
        {(v.type === "sellers" || (isProducts && !v.productIds.length)) && <Field group label={v.type === "sellers" ? "Chosen shops" : "Only from these shops"} hint="Empty means all shops that deliver to the customer" className="sm:col-span-2"><EntityPicker kind="sellers" value={v.sellerIds} onChange={(ids) => set("sellerIds", ids)} /></Field>}
        {isProducts && !v.productIds.length && <Field label="Show first"><Select {...bind("sort")} options={[["popular", "Best selling"], ["newest", "Newest"], ["price_low", "Lowest price"], ["discount", "Biggest discount"]]} /></Field>}
        {!isBanners && !["categories", "notice", "again"].includes(v.type) && <Field label="How many to show"><NumberInput min="1" max="40" step="1" {...bind("limit")} /></Field>}
        {["categories", "products", "offer", "brands", "again"].includes(v.type) && <Field label="Layout"><Select {...bind("layout")} options={[["row", "One row that scrolls"], ["grid", "Grid"]]} /></Field>}
        {v.type === "categories" && v.layout === "grid" && <Field label="Columns on a phone"><NumberInput min="2" max="6" step="1" {...bind("columns")} /></Field>}
        <div className="sm:col-span-2"><Toggle label="Visible to customers" checked={v.isActive} onChange={(on) => set("isActive", on)} /></div>
      </div>
    </FormModal>
  )
}

const summary = (s) => {
  const n = (list, one, many) => `${list.length} ${list.length === 1 ? one : many}`
  if (["hero", "banners"].includes(s.type)) {
    const on = s.banners.filter((b) => !bannerState(b)).length
    return `${n(s.banners, "banner", "banners")}${on < s.banners.length ? `, ${on} showing now` : ""}`
  }
  if (s.type === "categories") return s.categoryIds.length ? n(s.categoryIds, "category", "categories") : "All categories"
  if (s.type === "notice") return n(s.messages, "line", "lines")
  if (s.type === "brands") return s.brandIds.length ? n(s.brandIds, "brand", "brands") : "All brands sold nearby"
  if (["campaign", "coupons", "again"].includes(s.type)) return "Filled automatically"
  if (s.type === "sellers") return s.sellerIds.length ? n(s.sellerIds, "shop", "shops") : "All nearby shops"
  return s.productIds.length ? `${n(s.productIds, "chosen product", "chosen products")}` : `Filled automatically, up to ${s.limit}`
}

export default function HomePage() {
  const [f, setFilters] = useFilters()
  const headerId = f.tab || ""
  const categories = useCategories()
  const { busy, run } = useAction()
  const [editing, setEditing] = useState(null)
  // headerId is sent even when empty: that asks for the home page itself
  const query = useQuery(() => adminApi.get(`/sections?headerId=${headerId}&limit=100`), [headerId])
  const move = (rows, index, step) => {
    const ids = rows.map((s) => s._id)
    ;[ids[index], ids[index + step]] = [ids[index + step], ids[index]]
    run(async () => { await adminApi.put("/sections/order", { ids }); await query.reload() })
  }
  return (
    <Page title="Home Page" subtitle="What customers see when they open Grocery, from top to bottom" actions={<Button disabled={!query.data} onClick={() => setEditing({ headerId: headerId || null, order: query.data.items.length })}><Plus />Add section</Button>}>
      <Tabs value={headerId} onChange={(tab) => setFilters({ tab })} tabs={[["", "Home"], ...(categories.data || []).map((c) => [c._id, c.name])]} />
      <Loaded query={query}>
        {({ items }) => (
          <Card flush>
            {items.length ? (
              <ul className="divide-y divide-border -mt-3">
                {items.map((s, i) => (
                  <li key={s._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <Picture src={s.banners[0]?.image || s.image} className="w-16 h-11" />
                    <div className="flex-1 min-w-40">
                      <p className="text-sm font-semibold text-slate-900">{s.title || TYPES[s.type][0]}</p>
                      <p className="text-xs text-slate-500">{TYPES[s.type][0]} · {summary(s)}</p>
                    </div>
                    {!s.isActive && <Pill label="Hidden" tone="gray" />}
                    <div className="flex items-center gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0 || Boolean(busy)} onClick={() => move(items, i, -1)}><ArrowUp /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === items.length - 1 || Boolean(busy)} onClick={() => move(items, i, 1)}><ArrowDown /></Button>
                      <Button size="sm" variant="outline" onClick={() => setEditing(s)}>Edit</Button>
                      <ConfirmButton size="icon-sm" variant="ghost" danger aria-label="Delete section" title="Delete this section?" confirmLabel="Delete" done="Section deleted" onConfirm={async () => { await adminApi.del(`/sections/${s._id}`); query.reload() }}><Trash2 /></ConfirmButton>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title={headerId ? "Filled automatically" : "No sections yet"}>
                {headerId ? "This tab shows its own categories, products and brands. Add a section to arrange it yourself." : (
                  <>
                    <span className="block">Add sections one by one, or start from a page made from your own categories.</span>
                    <Button className="mt-4" busy={Boolean(busy)} onClick={() => run(async () => { const { made } = await adminApi.post("/sections/starter"); if (!made) throw new Error("Add a category first"); await query.reload() }, { done: "Home page made" })}><Sparkles />Make it for me</Button>
                  </>
                )}
              </Empty>
            )}
          </Card>
        )}
      </Loaded>
      {editing && <SectionForm section={editing} categories={categories.list} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); query.reload() }} />}
    </Page>
  )
}
