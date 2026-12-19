// Grocery/pos/pickers.jsx
import { ScanLine, Search, UserPlus, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, TextInput as RNTextInput, View } from "react-native";
import { count, money } from "../lib/format";
import { useAction } from "../lib/hooks";
import { Button, Field, FormModal, Modal, NumberInput, Text, TextArea, TextInput, toast, ui } from "../ui";
import { Picture } from "../ui/inputs";
import Scanner from "../ui/Scanner";
import { amber, colors, gold, shadowLg, slate } from "../ui/theme";
import { usePos } from "./context";

/** One size of a product, as a row of a bill or a purchase. */
export const asItem = (product, variant) => ({
  productId: product._id, variantId: variant._id, name: product.name, variantName: variant.name, image: product.images?.[0] || "", gstRate: product.gstRate || 0,
  price: variant.price, mrp: variant.mrp, wholesalePrice: variant.wholesalePrice, purchaseRate: variant.purchaseRate, stock: variant.stock, rackCode: variant.rackCode,
});

/** A product with several sizes asks which one. `choose(product)` then calls `onPick(item)`. */
export function useSizeChoice(onPick) {
  const [asking, setAsking] = useState(null);
  const choose = (product) => (product.variants.length === 1 ? onPick(asItem(product, product.variants[0])) : setAsking(product));
  const dialog = asking ? (
    <Modal open onClose={() => setAsking(null)} title={asking.name} subtitle="Choose a size">
      <View style={{ gap: 8 }}>
        {asking.variants.map((v) => (
          <Pressable key={v._id} onPress={() => { onPick(asItem(asking, v)); setAsking(null); }} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: 10, borderWidth: 1, borderColor: pressed ? gold[400] : colors.border, backgroundColor: pressed ? gold[50] : "#FFFFFF", paddingHorizontal: 16, paddingVertical: 12 }]}>
            <View>
              <Text size={14} weight={600}>{v.name || "Standard"}</Text>
              <Text size={12} color={slate[500]}>{count(v.stock)} in stock</Text>
            </View>
            <Text size={14} weight={700}>{money(v.price)}</Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  ) : null;
  return [choose, dialog];
}

/** Finds an item by its exact barcode or SKU. Returns null when there is none. */
export async function itemByCode(api, code) {
  try {
    const { product, variant } = await api.get(`/products/code/${encodeURIComponent(code)}`);
    return asItem(product, variant);
  } catch (err) {
    if (err.response?.status === 404) return null;
    throw err;
  }
}

/** Type or scan to add a product. */
export function ItemSearch({ onPick, placeholder = "Search or scan a product" }) {
  const { api } = usePos();
  const [text, setText] = useState("");
  const [found, setFound] = useState([]);
  const [scanning, setScanning] = useState(false);
  const done = (item) => {
    onPick(item);
    setText("");
  };
  const [choose, dialog] = useSizeChoice(done);
  const query = text.trim();
  useEffect(() => {
    if (query.length < 2) return undefined;
    let gone = false;
    const timer = setTimeout(() => api.get("/products", { q: query, limit: 8 }).then(({ items }) => { if (!gone) setFound(items); }).catch(() => {}), 250);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [query, api]);
  const lookUp = async (code) => {
    if (!code) return;
    try {
      const item = await itemByCode(api, code);
      if (item) done(item);
      else {
        const { items } = await api.get("/products", { q: code, limit: 2 });
        if (items.length === 1) {
          choose(items[0]);
          setText("");
        } else if (!items.length) toast.error(`Nothing found for ${code}`);
        else setText(code);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <View style={{ zIndex: 20 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={[ui.input, ui.inputRow, { flex: 1 }]}>
          <Search size={16} color={slate[400]} />
          <RNTextInput value={text} onChangeText={setText} onSubmitEditing={() => lookUp(query)} returnKeyType="search" placeholder={placeholder} placeholderTextColor={slate[400]} accessibilityLabel={placeholder} style={[ui.inputBare, { marginLeft: 8 }]} />
        </View>
        <Button variant="outline" size="icon" icon={ScanLine} accessibilityLabel="Scan with the camera" onPress={() => setScanning(true)} style={{ minHeight: 40, width: 40 }} />
      </View>
      {query.length >= 2 ? (
        <View style={[{ marginTop: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF" }, shadowLg]}>
          {found.map((p, i) => (
            <Pressable key={p._id} onPress={() => choose(p)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }, pressed && { backgroundColor: gold[50] }]}>
              <Picture src={p.images?.[0]} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text size={14} weight={500} numberOfLines={1}>{p.name}</Text>
                <Text size={12} color={slate[500]}>{p.variants.length > 1 ? `${p.variants.length} sizes` : `${count(p.variants[0].stock)} in stock`}</Text>
              </View>
            </Pressable>
          ))}
          {!found.length ? <Text size={14} color={slate[500]} style={{ paddingHorizontal: 12, paddingVertical: 8 }}>Nothing found</Text> : null}
        </View>
      ) : null}
      <Scanner open={scanning} onClose={() => setScanning(false)} onCode={(code) => { setScanning(false); lookUp(code); }} />
      {dialog}
    </View>
  );
}

/* ---------- credit customers and suppliers ---------- */

const PARTY = { name: "", phone: "", email: "", address: "", gstin: "", creditLimit: "" };

export function PartyForm({ kind, party, name = "", onClose, onSaved }) {
  const { api } = usePos();
  const [v, setV] = useState(() => (party ? Object.fromEntries(Object.keys(PARTY).map((k) => [k, party[k] === undefined || party[k] === null ? "" : String(party[k])])) : { ...PARTY, name }));
  const { busy, run } = useAction();
  const bind = (field) => ({ value: v[field], onChange: (value) => setV((now) => ({ ...now, [field]: value })) });
  const save = async () => {
    const body = { ...v, creditLimit: Number(v.creditLimit) || 0 };
    const saved = await run(() => (party ? api.patch(`/parties/${party._id}`, body) : api.post("/parties", { ...body, kind })), { done: "Saved" });
    if (saved) onSaved(saved);
  };
  const isCustomer = kind === "customer";
  return (
    <FormModal open onClose={onClose} title={`${party ? "Edit" : "Add"} ${isCustomer ? "customer" : "supplier"}`} onSave={save} busy={busy}>
      <Field label="Name" required><TextInput required maxLength={120} {...bind("name")} /></Field>
      <Field label="Phone"><TextInput type="tel" inputMode="numeric" maxLength={15} {...bind("phone")} /></Field>
      <Field label="Email"><TextInput type="email" maxLength={120} {...bind("email")} /></Field>
      <Field label="GSTIN"><TextInput maxLength={20} {...bind("gstin")} /></Field>
      {isCustomer ? <Field label="Credit limit" hint="Empty means no limit"><NumberInput prefix="₹" {...bind("creditLimit")} /></Field> : null}
      <Field label="Address"><TextArea rows={2} maxLength={300} {...bind("address")} /></Field>
    </FormModal>
  );
}

export function PartyPicker({ kind, value, onChange }) {
  const { api } = usePos();
  const [text, setText] = useState("");
  const [found, setFound] = useState(null);
  const [adding, setAdding] = useState(false);
  const label = kind === "customer" ? "customer" : "supplier";
  const open = found !== null;
  useEffect(() => {
    if (!open) return undefined;
    let gone = false;
    const timer = setTimeout(() => api.get("/parties", { kind, q: text.trim(), limit: 8 }).then(({ items }) => { if (!gone) setFound(items); }).catch(() => {}), 200);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [open, text, kind, api]);
  const pick = (party) => {
    onChange(party);
    setFound(null);
    setText("");
  };

  if (value) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 10, borderWidth: 1, borderColor: gold[300], backgroundColor: gold[50], paddingHorizontal: 12, paddingVertical: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={14} weight={600} numberOfLines={1}>{value.name}</Text>
          <Text size={12} color={slate[600]}>{[value.phone, value.balance > 0 && `${kind === "customer" ? "owes" : "you owe"} ${money(value.balance)}`].filter(Boolean).join(" · ")}</Text>
        </View>
        <Pressable accessibilityLabel={`Remove ${label}`} onPress={() => onChange(null)} hitSlop={8} style={{ padding: 4 }}><X size={16} color={slate[500]} /></Pressable>
      </View>
    );
  }
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <RNTextInput value={text} onChangeText={setText} onFocus={() => setFound((f) => f || [])} onBlur={() => setTimeout(() => setFound(null), 200)} placeholder={`Find a ${label}`} placeholderTextColor={slate[400]} accessibilityLabel={`Find a ${label}`} style={[ui.input, { flex: 1 }]} />
        <Button variant="outline" size="icon" icon={UserPlus} accessibilityLabel={`Add a ${label}`} onPress={() => setAdding(true)} style={{ minHeight: 40, width: 40 }} />
      </View>
      {open ? (
        <View style={[{ marginTop: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF" }, shadowLg]}>
          {found.map((p, i) => (
            <Pressable key={p._id} onPress={() => pick(p)} style={({ pressed }) => [{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: colors.border }, pressed && { backgroundColor: gold[50] }]}>
              <Text size={14} numberOfLines={1} style={{ flex: 1 }}><Text size={14} weight={700}>{p.name}</Text> {p.phone}</Text>
              {p.balance > 0 ? <Text size={14} color={amber[800]}>{money(p.balance)}</Text> : null}
            </Pressable>
          ))}
          {!found.length ? <Text size={14} color={slate[500]} style={{ paddingHorizontal: 12, paddingVertical: 8 }}>No {label} found</Text> : null}
        </View>
      ) : null}
      {adding ? <PartyForm kind={kind} name={text.trim()} onClose={() => setAdding(false)} onSaved={(party) => { setAdding(false); pick(party); }} /> : null}
    </View>
  );
}
