// Grocery/shared/ProductForm.jsx. The web's <datalist> suggestions (brands, GST rates) become a row
// of choices under the field.
import { Plus, Trash2 } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { dayKey } from "../lib/format";
import { useForm, useQuery } from "../lib/hooks";
import { Button, Card, Field, Form, Grid, NumberInput, Text, TextArea, TextInput, Toggle } from "../ui";
import { DateInput, Uploader } from "../ui/inputs";
import { colors, gold, radius, red, slate } from "../ui/theme";
import { CategorySelect } from "./categories";

const OPTION = { name: "", mrp: "", price: "", stock: "", lowStockAt: 5, purchaseRate: "", wholesalePrice: "", sku: "", barcode: "", rackCode: "" };
const NEW = {
  name: "", brand: "", description: "", images: [], categoryId: "", subcategoryId: "", variants: [OPTION], maxPerOrder: 10, hsnCode: "", gstRate: 0,
  isReturnable: true, isActive: true, manufacturedAt: "", expiresAt: "", showDates: false,
};
const GST = ["0", "5", "12", "18", "28", "40"];
const dateOf = (value) => (value ? dayKey(value) : "");
const fromProduct = (p) => ({
  ...Object.fromEntries(Object.keys(NEW).map((k) => [k, p[k] ?? NEW[k]])),
  manufacturedAt: dateOf(p.manufacturedAt), expiresAt: dateOf(p.expiresAt),
  variants: p.variants.map((v) => ({ _id: v._id, ...Object.fromEntries(Object.keys(OPTION).map((k) => [k, v[k] ?? ""])) })),
});

/** Suggestions that match what is typed, like a browser's datalist. */
function Suggestions({ items, value, onPick }) {
  const text = String(value ?? "").toLowerCase();
  const shown = items.filter((s) => String(s).toLowerCase().includes(text) && String(s) !== String(value)).slice(0, 12);
  if (!shown.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingTop: 6 }}>
      {shown.map((s) => (
        <Pressable key={s} onPress={() => onPick(String(s))} style={{ borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: gold[50], paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text size={12} color={gold[800]}>{s}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function OptionFields({ option, onChange, onRemove, number }) {
  const bind = (field) => ({ value: option[field], onChange: (value) => onChange({ ...option, [field]: value }) });
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: -4 }}>
        <Text size={14} weight={600}>{option.name || `Option ${number}`}</Text>
        {onRemove ? (
          <Pressable accessibilityLabel={`Remove option ${number}`} onPress={onRemove} hitSlop={6} style={({ pressed }) => [{ padding: 6, borderRadius: 6 }, pressed && { backgroundColor: red[50] }]}>
            <Trash2 size={16} color={slate[500]} />
          </Pressable>
        ) : null}
      </View>
      <Field label="Size or pack"><TextInput maxLength={80} placeholder="1 kg" {...bind("name")} /></Field>
      <Grid>
        <Field label="MRP" required><NumberInput prefix="₹" required min="0.01" {...bind("mrp")} /></Field>
        <Field label="Selling price" required><NumberInput prefix="₹" required min="0.01" max={option.mrp || undefined} {...bind("price")} /></Field>
        {option._id
          ? <Field label="In stock"><Text size={14} weight={600} style={{ paddingVertical: 8 }}>{option.stock}</Text></Field>
          : <Field label="Opening stock"><NumberInput {...bind("stock")} /></Field>}
        <Field label="Warn when below"><NumberInput {...bind("lowStockAt")} /></Field>
        <Field label="Buying price"><NumberInput prefix="₹" {...bind("purchaseRate")} /></Field>
        <Field label="Wholesale price"><NumberInput prefix="₹" {...bind("wholesalePrice")} /></Field>
      </Grid>
      <Field label="Rack"><TextInput maxLength={40} {...bind("rackCode")} /></Field>
      <Field label="Barcode"><TextInput maxLength={60} {...bind("barcode")} /></Field>
      <Field label="SKU"><TextInput maxLength={60} {...bind("sku")} /></Field>
    </View>
  );
}

/** Adds or edits a product. `api` answers /brands; `onSave` gets the values the server expects. */
export default function ProductForm({ api, product, categories, onSave, onCancel, busy, children }) {
  const { values: v, set, bind } = useForm(() => (product ? fromProduct(product) : NEW));
  const brands = useQuery(() => api.get("/brands", { limit: 200 }));
  const subs = categories.find((c) => c._id === v.categoryId)?.children || [];
  const setOption = (index, next) => set("variants", v.variants.map((o, i) => (i === index ? next : o)));
  const save = () => {
    const number = (value, fallback = 0) => (value === "" || value === null ? fallback : Number(value));
    onSave({
      ...v, maxPerOrder: number(v.maxPerOrder, 10), gstRate: number(v.gstRate),
      variants: v.variants.map(({ stock, ...o }) => ({
        ...o, mrp: number(o.mrp), price: number(o.price), purchaseRate: number(o.purchaseRate), wholesalePrice: number(o.wholesalePrice), lowStockAt: number(o.lowStockAt),
        ...(o._id ? {} : { stock: number(stock) }), // the stock of an existing option is changed on its own
      })),
    });
  };
  return (
    <Form onSubmit={save}>
      {children}
      <Card title="Product">
        <View style={{ gap: 12 }}>
          <Field label="Name" required><TextInput required maxLength={160} {...bind("name")} /></Field>
          <Field label="Category" required>
            <CategorySelect required list={categories} types={["category"]} emptyLabel="Choose a category" value={v.categoryId} onChange={(id) => { set("categoryId", id); set("subcategoryId", ""); }} />
          </Field>
          <Field label="Subcategory">
            <CategorySelect accessibilityLabel="Subcategory" disabled={!subs.length} list={subs.map((s) => ({ ...s, level: 0 }))} emptyLabel={subs.length ? "None" : "No subcategories"} value={v.subcategoryId} onChange={(id) => set("subcategoryId", id)} />
          </Field>
          <Field label="Brand">
            <TextInput maxLength={80} {...bind("brand")} />
            <Suggestions items={(brands.data?.items || []).map((b) => b.name)} value={v.brand} onPick={(name) => set("brand", name)} />
          </Field>
          <Field label="Most per order"><NumberInput min="1" max="1000" step="1" {...bind("maxPerOrder")} /></Field>
          <Field label="Description"><TextArea rows={4} maxLength={5000} {...bind("description")} /></Field>
        </View>
      </Card>
      <Card
        title="Sizes, prices and stock"
        actions={v.variants.length < 30 ? <Button size="sm" variant="outline" icon={Plus} onPress={() => set("variants", [...v.variants, OPTION])}>Add a size</Button> : null}
      >
        <View style={{ gap: 12 }}>
          {v.variants.map((option, index) => (
            <OptionFields key={option._id || `new-${index}`} number={index + 1} option={option} onChange={(next) => setOption(index, next)} onRemove={v.variants.length > 1 ? () => set("variants", v.variants.filter((_, i) => i !== index)) : null} />
          ))}
          <Text size={12} color={slate[500]}>Prices include GST. {product ? "To change the stock of a saved size, use Stock on the product list." : ""}</Text>
        </View>
      </Card>
      <Card title="Pictures"><Uploader max={10} folder="grocery/products" hint="The first picture is shown in lists" {...bind("images")} /></Card>
      <Card title="Tax and dates">
        <Grid>
          <Field label="GST">
            <NumberInput suffix="%" max="100" {...bind("gstRate")} />
            <Suggestions items={GST} value={String(v.gstRate ?? "")} onPick={(rate) => set("gstRate", rate)} />
          </Field>
          <Field label="HSN code"><TextInput maxLength={12} {...bind("hsnCode")} /></Field>
          <Field label="Made on"><DateInput max={v.expiresAt || undefined} {...bind("manufacturedAt")} /></Field>
          <Field label="Use before"><DateInput min={v.manufacturedAt || undefined} {...bind("expiresAt")} /></Field>
        </Grid>
      </Card>
      <Card title="Settings">
        <Toggle label="On sale" hint="Off hides it from customers" checked={v.isActive} onChange={(on) => set("isActive", on)} />
        <Toggle label="Can be returned" checked={v.isReturnable} onChange={(on) => set("isReturnable", on)} />
        <Toggle label="Show dates to customers" checked={v.showDates} onChange={(on) => set("showDates", on)} />
      </Card>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <Button variant="outline" onPress={onCancel}>Cancel</Button>
        <Button submit busy={busy}>{product ? "Save product" : "Add product"}</Button>
      </View>
    </Form>
  );
}
