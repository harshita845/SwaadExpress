import { useState } from "react"
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react"
import { cn } from "@food/utils/utils"
import { adminApi } from "../../shared/api"
import { useAction, useForm } from "../../shared/hooks"
import { money } from "../../shared/format"
import { Button, Card, ConfirmButton, Empty, Field, FormModal, Loaded, NumberInput, Page, Picture, Pill, Select, TextArea, TextInput, Toggle, Uploader } from "../../shared/ui"
import { useCategories } from "../pickers"

const CHILD = { header: "category", category: "subcategory" }
const NAMES = { header: "Main tab", category: "Category", subcategory: "Subcategory" }
const BLANK = { name: "", description: "", image: "", icon: "", headerColor: "", headerTextColor: "", commissionType: "inherit", commissionValue: 0, handlingFeeType: "none", handlingFeeValue: 0, isActive: true }

const commissionText = (c) => (c.commissionType === "inherit" ? (c.type === "header" ? "No commission" : "Same as above") : c.commissionType === "percent" ? `${c.commissionValue}% commission` : `${money(c.commissionValue)} per unit`)

function ColorInput({ value, onChange, fallback }) {
  return (
    <span className="flex gap-2">
      <input type="color" name="colour" aria-label="Pick a colour" value={/^#[0-9a-f]{6}$/i.test(value) ? value : fallback} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 shrink-0 rounded-lg border border-input bg-white p-1" />
      <TextInput value={value} onChange={onChange} placeholder="SwaadExpress default" />
    </span>
  )
}

function CategoryForm({ item, list, onClose, onSaved }) {
  const { busy, run } = useAction()
  const { values: v, bind, set } = useForm(() => ({ ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, item[k] ?? BLANK[k]])), parentId: item.parentId || "" }))
  const parentType = item.type === "category" ? "header" : "category"
  const save = async () => {
    const body = { ...v, parentId: item.type === "header" ? null : v.parentId }
    const saved = await run(() => (item._id ? adminApi.patch(`/categories/${item._id}`, body) : adminApi.post("/categories", { ...body, type: item.type, sortOrder: item.sortOrder })), { done: "Category saved" })
    if (saved) onSaved(saved)
  }
  return (
    <FormModal open onClose={onClose} wide busy={busy} onSave={save} title={`${item._id ? "Edit" : "Add"} ${NAMES[item.type].toLowerCase()}`}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Name" required><TextInput required maxLength={80} autoFocus {...bind("name")} /></Field>
        {item.type !== "header" && <Field label={`Inside ${NAMES[parentType].toLowerCase()}`} required><Select required {...bind("parentId")} options={[["", "Choose"], ...list.filter((c) => c.type === parentType).map((c) => [c._id, c.path])]} /></Field>}
        <Field label="Commission" hint="Taken from the shop on each sale">
          <Select {...bind("commissionType")} options={[["inherit", item.type === "header" ? "None" : "Same as the level above"], ["percent", "Percent of the price"], ["per_unit", "Amount per unit"]]} />
        </Field>
        {v.commissionType !== "inherit" && <Field label="Commission amount" required><NumberInput required max={v.commissionType === "percent" ? 100 : undefined} suffix={v.commissionType === "percent" ? "%" : "₹ / unit"} {...bind("commissionValue")} /></Field>}
        {item.type === "header" && (
          <>
            <Field label="Handling fee" hint="Charged to the customer for items of this tab" className="sm:col-start-1"><Select {...bind("handlingFeeType")} options={[["none", "None"], ["fixed", "Fixed amount"], ["percent", "Percent of the items"]]} /></Field>
            {v.handlingFeeType !== "none" && <Field label="Handling fee amount" required><NumberInput required max={v.handlingFeeType === "percent" ? 100 : undefined} suffix={v.handlingFeeType === "percent" ? "%" : "₹"} {...bind("handlingFeeValue")} /></Field>}
            <Field group label="Tab background" className="sm:col-start-1"><ColorInput value={v.headerColor} onChange={(c) => set("headerColor", c)} fallback="#F6EDCF" /></Field>
            <Field group label="Tab text"><ColorInput value={v.headerTextColor} onChange={(c) => set("headerTextColor", c)} fallback="#17130B" /></Field>
            <Field group label="Tab icon"><Uploader folder="grocery/categories" {...bind("icon")} /></Field>
          </>
        )}
        <Field group label="Picture"><Uploader folder="grocery/categories" {...bind("image")} /></Field>
        <Field label="Description" className="sm:col-span-2"><TextArea rows={2} maxLength={500} {...bind("description")} /></Field>
        <div className="sm:col-span-2"><Toggle label="Visible to customers" checked={v.isActive} onChange={(on) => set("isActive", on)} /></div>
      </div>
    </FormModal>
  )
}

export default function Categories() {
  const query = useCategories()
  const { busy, run } = useAction()
  const [closed, setClosed] = useState({})
  const [editing, setEditing] = useState(null)

  const move = (siblings, index, step) => {
    const ids = siblings.map((c) => c._id)
    ;[ids[index], ids[index + step]] = [ids[index + step], ids[index]]
    run(async () => { await adminApi.put("/categories/order", { ids }); await query.reload() })
  }
  const row = (c, index, siblings) => {
    const isOpen = !closed[c._id]
    const child = CHILD[c.type]
    return (
      <li key={c._id}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 pr-3 hover:bg-gold-50/50" style={{ paddingLeft: 12 + c.level * 28 }}>
          <button type="button" aria-label={isOpen ? "Close" : "Open"} aria-expanded={isOpen} onClick={() => setClosed((s) => ({ ...s, [c._id]: isOpen }))} className={cn("p-1 text-slate-500", !c.children.length && "invisible")}>{isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</button>
          <Picture src={c.image || c.icon} className="w-9 h-9" />
          <div className="flex-1 min-w-40">
            <p className={cn("text-sm text-slate-900", c.level === 0 ? "font-bold" : "font-medium")}>{c.name}</p>
            <p className="text-xs text-slate-500">{NAMES[c.type]} · {commissionText(c)}</p>
          </div>
          {!c.isActive && <Pill label="Hidden" tone="gray" />}
          <div className="flex items-center gap-1">
            {child && <Button size="sm" variant="ghost" onClick={() => setEditing({ type: child, parentId: c._id, sortOrder: c.children.length })}><Plus />{NAMES[child]}</Button>}
            <Button size="icon-sm" variant="ghost" aria-label={`Move ${c.name} up`} disabled={index === 0 || Boolean(busy)} onClick={() => move(siblings, index, -1)}><ArrowUp /></Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Move ${c.name} down`} disabled={index === siblings.length - 1 || Boolean(busy)} onClick={() => move(siblings, index, 1)}><ArrowDown /></Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil /></Button>
            <ConfirmButton size="icon-sm" variant="ghost" danger aria-label={`Delete ${c.name}`} title={`Delete ${c.name}?`} body="Only a category with no products and nothing inside it can be deleted." confirmLabel="Delete" done="Category deleted" onConfirm={async () => { await adminApi.del(`/categories/${c._id}`); query.reload() }}><Trash2 /></ConfirmButton>
          </div>
        </div>
        {isOpen && c.children.length > 0 && <ul>{c.children.map((x, i, all) => row({ ...x, level: c.level + 1 }, i, all))}</ul>}
      </li>
    )
  }
  return (
    <Page title="Categories" subtitle="Main tabs hold categories, categories hold subcategories" actions={<Button onClick={() => setEditing({ type: "header", sortOrder: query.data?.length || 0 })}><Plus />Add main tab</Button>}>
      <Loaded query={query}>
        {(tree) => (
          <Card flush className="overflow-hidden">
            {tree.length ? <ul className="divide-y divide-border -mt-3">{tree.map((c, i, all) => row({ ...c, level: 0 }, i, all))}</ul> : <Empty title="No categories yet">Start with a main tab such as Grocery or Dairy, then add categories inside it.</Empty>}
          </Card>
        )}
      </Loaded>
      {editing && <CategoryForm item={editing} list={query.list} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); query.reload() }} />}
    </Page>
  )
}
