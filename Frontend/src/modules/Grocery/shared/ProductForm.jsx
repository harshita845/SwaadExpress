import { useId } from "react"
import { Plus, Trash2 } from "lucide-react"
import { dayKey } from "./format"
import { useForm, useQuery } from "./hooks"
import { CategorySelect } from "./categories"
import { Button, Card, Field, NumberInput, TextArea, TextInput, Toggle, Uploader } from "./ui"

const OPTION = { name: "", mrp: "", price: "", stock: "", lowStockAt: 5, purchaseRate: "", wholesalePrice: "", sku: "", barcode: "", rackCode: "" }
const NEW = {
  name: "", brand: "", description: "", images: [], categoryId: "", subcategoryId: "", variants: [OPTION], maxPerOrder: 10, hsnCode: "", gstRate: 0,
  isReturnable: true, isActive: true, manufacturedAt: "", expiresAt: "", showDates: false,
}
const GST = ["0", "5", "12", "18", "28", "40"]
const dateOf = (value) => (value ? dayKey(value) : "")
const fromProduct = (p) => ({
  ...Object.fromEntries(Object.keys(NEW).map((k) => [k, p[k] ?? NEW[k]])),
  manufacturedAt: dateOf(p.manufacturedAt), expiresAt: dateOf(p.expiresAt),
  variants: p.variants.map((v) => ({ _id: v._id, ...Object.fromEntries(Object.keys(OPTION).map((k) => [k, v[k] ?? ""])) })),
})

function OptionFields({ option, onChange, onRemove, number }) {
  const bind = (field) => ({ value: option[field], onChange: (value) => onChange({ ...option, [field]: value }) })
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-900">{option.name || `Option ${number}`}</p>
        {onRemove && <button type="button" aria-label={`Remove option ${number}`} onClick={onRemove} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="w-4 h-4" /></button>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label="Size or pack" className="col-span-2 sm:col-span-1"><TextInput maxLength={80} placeholder="1 kg" {...bind("name")} /></Field>
        <Field label="MRP" required><NumberInput prefix="₹" required min="0.01" {...bind("mrp")} /></Field>
        <Field label="Selling price" required><NumberInput prefix="₹" required min="0.01" max={option.mrp || undefined} {...bind("price")} /></Field>
        {option._id
          ? <Field group label="In stock"><p className="py-2 text-sm font-semibold text-slate-900">{option.stock}</p></Field>
          : <Field label="Opening stock"><NumberInput {...bind("stock")} /></Field>}
        <Field label="Warn when below"><NumberInput {...bind("lowStockAt")} /></Field>
        <Field label="Buying price"><NumberInput prefix="₹" {...bind("purchaseRate")} /></Field>
        <Field label="Wholesale price"><NumberInput prefix="₹" {...bind("wholesalePrice")} /></Field>
        <Field label="Rack"><TextInput maxLength={40} {...bind("rackCode")} /></Field>
        <Field label="Barcode" className="col-span-2">
          {/* A scanner presses Enter after the number; that must not send the form */}
          <TextInput maxLength={60} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }} {...bind("barcode")} />
        </Field>
        <Field label="SKU" className="col-span-2"><TextInput maxLength={60} {...bind("sku")} /></Field>
      </div>
    </div>
  )
}

/**
 * Adds or edits a product. `api` answers /brands; `children` go above the form (the admin chooses
 * the shop there). `onSave` gets the values the server expects.
 */
export default function ProductForm({ api, product, categories, onSave, onCancel, busy, children }) {
  const { values: v, set, bind } = useForm(() => (product ? fromProduct(product) : NEW))
  const brandList = useId()
  const brands = useQuery(() => api.get("/brands", { limit: 200 }))
  const subs = categories.find((c) => c._id === v.categoryId)?.children || []
  const setOption = (index, next) => set("variants", v.variants.map((o, i) => (i === index ? next : o)))
  const save = (event) => {
    event.preventDefault()
    const number = (value, fallback = 0) => (value === "" || value === null ? fallback : Number(value))
    onSave({
      ...v, maxPerOrder: number(v.maxPerOrder, 10), gstRate: number(v.gstRate),
      variants: v.variants.map(({ stock, ...o }) => ({
        ...o, mrp: number(o.mrp), price: number(o.price), purchaseRate: number(o.purchaseRate), wholesalePrice: number(o.wholesalePrice), lowStockAt: number(o.lowStockAt),
        ...(o._id ? {} : { stock: number(stock) }), // the stock of an existing option is changed on its own
      })),
    })
  }
  return (
    <form onSubmit={save} className="space-y-4">
      {children}
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card title="Product">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Name" required className="sm:col-span-2"><TextInput required maxLength={160} {...bind("name")} /></Field>
              <Field label="Category" required><CategorySelect required list={categories} types={["category"]} emptyLabel="Choose a category" value={v.categoryId} onChange={(id) => { set("categoryId", id); set("subcategoryId", "") }} /></Field>
              <Field label="Subcategory"><CategorySelect disabled={!subs.length} list={subs.map((s) => ({ ...s, level: 0 }))} emptyLabel={subs.length ? "None" : "No subcategories"} value={v.subcategoryId} onChange={(id) => set("subcategoryId", id)} /></Field>
              <Field label="Brand">
                <TextInput maxLength={80} list={brandList} {...bind("brand")} />
                <datalist id={brandList}>{(brands.data?.items || []).map((b) => <option key={b._id} value={b.name} />)}</datalist>
              </Field>
              <Field label="Most per order"><NumberInput min="1" max="1000" step="1" {...bind("maxPerOrder")} /></Field>
              <Field label="Description" className="sm:col-span-2"><TextArea rows={4} maxLength={5000} {...bind("description")} /></Field>
            </div>
          </Card>
          <Card
            title="Sizes, prices and stock"
            actions={v.variants.length < 30 && <Button size="sm" variant="outline" onClick={() => set("variants", [...v.variants, OPTION])}><Plus />Add a size</Button>}
          >
            <div className="space-y-3">
              {v.variants.map((option, index) => (
                <OptionFields key={option._id || `new-${index}`} number={index + 1} option={option} onChange={(next) => setOption(index, next)} onRemove={v.variants.length > 1 ? () => set("variants", v.variants.filter((_, i) => i !== index)) : null} />
              ))}
              <p className="text-xs text-slate-500">Prices include GST. {product && "To change the stock of a saved size, use Stock on the product list."}</p>
            </div>
          </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <Card title="Pictures"><Uploader max={10} folder="grocery/products" hint="The first picture is shown in lists" {...bind("images")} /></Card>
          <Card title="Tax and dates">
            <div className="grid grid-cols-2 gap-3">
              <Field label="GST">
                <NumberInput suffix="%" max="100" list={`${brandList}-gst`} {...bind("gstRate")} />
                <datalist id={`${brandList}-gst`}>{GST.map((rate) => <option key={rate} value={rate} />)}</datalist>
              </Field>
              <Field label="HSN code"><TextInput maxLength={12} {...bind("hsnCode")} /></Field>
              <Field label="Made on"><TextInput type="date" max={v.expiresAt || undefined} {...bind("manufacturedAt")} /></Field>
              <Field label="Use before"><TextInput type="date" min={v.manufacturedAt || undefined} {...bind("expiresAt")} /></Field>
            </div>
          </Card>
          <Card title="Settings">
            <Toggle label="On sale" hint="Off hides it from customers" checked={v.isActive} onChange={(on) => set("isActive", on)} />
            <Toggle label="Can be returned" checked={v.isReturnable} onChange={(on) => set("isReturnable", on)} />
            <Toggle label="Show dates to customers" checked={v.showDates} onChange={(on) => set("showDates", on)} />
          </Card>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" busy={busy}>{product ? "Save product" : "Add product"}</Button>
      </div>
    </form>
  )
}
