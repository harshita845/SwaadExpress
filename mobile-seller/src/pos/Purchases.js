// Grocery/pos/Purchases.jsx
import { router, useLocalSearchParams } from "expo-router";
import { Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import Period from "../components/Period";
import { count, dayKey, daysAgo, formatDate, money } from "../lib/format";
import { useAction, useFilters, useQuery } from "../lib/hooks";
import { Button, Card, ConfirmButton, Empty, Facts, Field, Grid, goBack, ListCard, Loaded, NumberInput, Page, Pill, Table, Text, TextInput, toast } from "../ui";
import { DateInput, Select } from "../ui/inputs";
import { colors, gold, slate } from "../ui/theme";
import { sizeName, usePos } from "./context";
import { add, less, round2 } from "./math";
import { ItemSearch, PartyPicker } from "./pickers";

const PurchasePill = ({ status }) => (status === "completed" ? <Pill label="Received" tone="green" /> : <Pill status={status} />);

export function Purchases() {
  const { api, base } = usePos();
  const [f, setFilters] = useFilters({ from: daysAgo(29), to: dayKey() });
  const query = useQuery(() => api.get("/purchases", f), [JSON.stringify(f)]);
  return (
    <Page title="Purchases" subtitle="Stock bought from suppliers" actions={<Button variant="primary" icon={Plus} onPress={() => router.push(`${base}/purchases/new`)}>Add purchase</Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(p) => router.push(`${base}/purchases/${p._id}`)} empty={<Empty title="No purchases in these days" />}
        filters={(
          <>
            <Period from={f.from} to={f.to} onChange={setFilters} />
            <Field label="Status" style={{ width: 144 }}><Select accessibilityLabel="Status" value={f.status} onChange={(status) => setFilters({ status })} options={[["", "All"], ["draft", "Draft"], ["completed", "Received"], ["cancelled", "Cancelled"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Date", w: 104, cell: (p) => formatDate(p.purchasedAt) },
          { title: "Supplier", w: 130, cell: (p) => <Text size={14} weight={600}>{p.supplierName || "No supplier"}</Text> },
          { title: "Invoice", cell: (p) => p.invoiceNumber || "-" },
          { title: "Items", right: true, cell: (p) => p.items.length },
          { title: "Total", right: true, cell: (p) => <Text size={14} weight={700}>{money(p.total)}</Text> },
          { title: "Paid", right: true, cell: (p) => money(p.paid) },
          { title: "Status", cell: (p) => <PurchasePill status={p.status} /> },
        ]}
      />
    </Page>
  );
}

const today = () => dayKey();
const fromSaved = (p) => ({
  supplier: p.supplierId ? { _id: p.supplierId, name: p.supplierName } : null, invoiceNumber: p.invoiceNumber || "", day: dayKey(p.purchasedAt), note: p.note || "", paid: p.paid ? String(p.paid) : "",
  items: p.items.map((i) => ({ productId: i.productId, variantId: i.variantId, name: i.name, quantity: String(i.quantity), rate: String(i.rate), gstRate: String(i.gstRate ?? "") })),
});

function PurchaseForm({ saved }) {
  const { api, base } = usePos();
  const [v, setV] = useState(() => (saved ? fromSaved(saved) : { supplier: null, invoiceNumber: "", day: today(), note: "", paid: "", items: [] }));
  const set = (changes) => setV((now) => ({ ...now, ...changes }));
  const { busy, run } = useAction();
  const setItem = (variantId, changes) => setV((now) => ({ ...now, items: now.items.map((i) => (i.variantId === variantId ? { ...i, ...changes } : i)) }));
  const pick = (item) => setV((now) => (now.items.some((i) => i.variantId === item.variantId)
    ? { ...now, items: now.items.map((i) => (i.variantId === item.variantId ? { ...i, quantity: String(Number(i.quantity || 0) + 1) } : i)) }
    : { ...now, items: [...now.items, { productId: item.productId, variantId: item.variantId, name: sizeName(item), quantity: "1", rate: item.purchaseRate ? String(item.purchaseRate) : "", gstRate: String(item.gstRate ?? "") }] }));
  const total = add(0, ...v.items.map((i) => round2(Number(i.quantity || 0) * Number(i.rate || 0))));
  const save = async (complete) => {
    if (!v.items.length) {
      toast.error("Add at least one product");
      return;
    }
    if (v.items.some((i) => !(Number(i.quantity) > 0) || i.rate === "")) {
      toast.error("Enter a quantity and a price for every product");
      return;
    }
    const body = {
      supplierId: v.supplier?._id || null, invoiceNumber: v.invoiceNumber, note: v.note, paid: Number(v.paid) || 0, complete,
      purchasedAt: v.day === today() ? new Date().toISOString() : new Date(`${v.day}T12:00:00+05:30`).toISOString(),
      items: v.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: Number(i.quantity), rate: Number(i.rate), gstRate: Number(i.gstRate) || 0 })),
    };
    const done = await run(() => (saved ? api.put(`/purchases/${saved._id}`, body) : api.post("/purchases", body)), { key: complete ? "complete" : "draft", done: complete ? "Stock added" : "Draft saved" });
    if (done) goBack(`${base}/purchases`);
  };
  return (
    <>
      <Card title="Products">
        <ItemSearch onPick={pick} />
        {!v.items.length ? <Empty title="No products yet"><Text size={14} color={slate[500]} align="center">Scan or search for what was bought.</Text></Empty> : (
          <View style={{ marginTop: 16 }}>
            {v.items.map((i, index) => (
              <View key={i.variantId} style={{ gap: 8, paddingVertical: 12, borderTopWidth: index ? 1 : 0, borderColor: colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text size={14} weight={600} style={{ flex: 1 }}>{i.name}</Text>
                  <Button variant="ghost" size="icon" icon={Trash2} accessibilityLabel={`Remove ${i.name}`} onPress={() => set({ items: v.items.filter((x) => x.variantId !== i.variantId) })} />
                </View>
                <Grid columns={3} gap={8}>
                  <Field label="Quantity"><NumberInput value={i.quantity} onChange={(quantity) => setItem(i.variantId, { quantity })} /></Field>
                  <Field label="Price each"><NumberInput prefix="₹" value={i.rate} onChange={(rate) => setItem(i.variantId, { rate })} /></Field>
                  <Field label="GST"><NumberInput max="100" suffix="%" value={i.gstRate} onChange={(gstRate) => setItem(i.variantId, { gstRate })} /></Field>
                </Grid>
                <Text size={14} weight={700} align="right">{money(Number(i.quantity || 0) * Number(i.rate || 0))}</Text>
              </View>
            ))}
          </View>
        )}
        <Text size={12} color={slate[500]} style={{ marginTop: 8 }}>Prices include GST. The price becomes the buying price of the product.</Text>
      </Card>
      <Card title="Purchase">
        <View style={{ gap: 12 }}>
          <Field label="Supplier"><PartyPicker kind="supplier" value={v.supplier} onChange={(supplier) => set({ supplier })} /></Field>
          <Grid>
            <Field label="Invoice number"><TextInput maxLength={60} value={v.invoiceNumber} onChange={(invoiceNumber) => set({ invoiceNumber })} /></Field>
            <Field label="Date"><DateInput required max={today()} value={v.day} onChange={(day) => day && set({ day })} /></Field>
          </Grid>
          <Field label="Note"><TextInput maxLength={300} value={v.note} onChange={(note) => set({ note })} /></Field>
          <Field label="Paid now" hint={total > 0 && less(total, Number(v.paid || 0)) > 0 ? `${money(less(total, Number(v.paid || 0)))} will be owed to the supplier` : ""}><NumberInput prefix="₹" value={v.paid} onChange={(paid) => set({ paid })} /></Field>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text size={20} weight={700}>Total</Text>
            <Text size={20} weight={700}>{money(total)}</Text>
          </View>
          <Button size="lg" busy={busy === "complete"} disabled={Boolean(busy)} onPress={() => save(true)}>Receive and add to stock</Button>
          <Button variant="outline" size="lg" busy={busy === "draft"} disabled={Boolean(busy)} onPress={() => save(false)}>Save as draft</Button>
        </View>
      </Card>
    </>
  );
}

const PurchaseView = ({ purchase: p }) => {
  const { base, can } = usePos();
  return (
    <>
      <Card title="Products" flush>
        <Table
          rows={p.items} rowKey={(i) => i.variantId}
          columns={[{ title: "Product", w: 104, cell: (i) => i.name }, { title: "Qty", right: true, cell: (i) => count(i.quantity) }, { title: "Price", right: true, cell: (i) => money(i.rate) }, { title: "GST", right: true, cell: (i) => `${i.gstRate}%` }, { title: "Amount", right: true, cell: (i) => money(i.lineTotal) }]}
        />
      </Card>
      <Card title="Purchase">
        <Facts rows={[
          ["Supplier", p.supplierId && (can("parties") || can("pos")) ? <Text key="s" size={14} color={gold[700]} onPress={() => router.push(`${base}/suppliers/${p.supplierId}`)}>{p.supplierName}</Text> : p.supplierName || "None"],
          ["Invoice", p.invoiceNumber], ["Date", formatDate(p.purchasedAt)], ["Added by", p.byName], ["Note", p.note], ["GST included", money(p.gstTotal)], ["Total", money(p.total), true], ["Paid", money(p.paid)], p.total > p.paid && ["Bought on credit", money(less(p.total, p.paid))],
        ]} />
      </Card>
    </>
  );
};

export function PurchaseEdit() {
  const { id } = useLocalSearchParams();
  const { api, base } = usePos();
  const isNew = id === "new";
  const query = useQuery(() => (isNew ? Promise.resolve({ status: "new" }) : api.get(`/purchases/${id}`)), [id]);
  const status = query.data?.status;
  return (
    <Page
      back={`${base}/purchases`} title={isNew ? "Add purchase" : "Purchase"}
      actions={status && !isNew ? (
        <>
          <PurchasePill status={status} />
          {status !== "cancelled" ? <ConfirmButton variant="outline" danger title="Cancel this purchase?" confirmLabel="Cancel purchase" body={status === "completed" ? "The items are taken out of stock again, and the amount on credit is taken off the supplier's account." : "The draft is closed. Stock does not change."} done="Purchase cancelled" onConfirm={async () => query.setData(await api.post(`/purchases/${id}/cancel`))}>Cancel purchase</ConfirmButton> : null}
        </>
      ) : null}
    >
      <Loaded query={query}>{(p) => (isNew ? <PurchaseForm /> : p.status === "draft" ? <PurchaseForm key={p._id} saved={p} /> : <PurchaseView purchase={p} />)}</Loaded>
    </Page>
  );
}
