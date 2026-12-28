// Grocery/pos/Till.jsx at phone width: the products or the bill, with a button at the bottom to switch,
// as the web shows below 1024 px. The camera scanner stands in for the USB scanner.
import { router } from "expo-router";
import { Minus, PauseCircle, Pencil, Plus, Printer, ScanLine, ShoppingCart, Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput as RNTextInput, View } from "react-native";
import { count, formatDateTime, money } from "../lib/format";
import { useAction, useQuery } from "../lib/hooks";
import { uuid } from "../lib/uuid";
import { printBill } from "../lib/print";
import { Button, Card, Empty, Field, FormModal, Grid, Loaded, Modal, NumberInput, Spinner, Text, TextInput, toast, Toggle, ui } from "../ui";
import { Picture } from "../ui/inputs";
import Scanner from "../ui/Scanner";
import { amber, colors, gold, green, radius, red, shadow, slate } from "../ui/theme";
import { MODES, modeOptions, sizeName, usePos } from "./context";
import { newBill, readDraft, saveDraft, TILL_KEY } from "./draft";
import { add, billTotals, less, lineTotal } from "./math";
import { itemByCode, PartyPicker, useSizeChoice } from "./pickers";

/* ---------- windows ---------- */

function LineEditor({ line, onClose, onSave }) {
  const [v, setV] = useState({ quantity: String(line.quantity), price: String(line.price), discount: line.discount ? String(line.discount) : "" });
  const bind = (field) => ({ value: v[field], onChange: (value) => setV((now) => ({ ...now, [field]: value })) });
  const save = () => {
    const next = { quantity: Number(v.quantity), price: Number(v.price), discount: Number(v.discount) || 0 };
    if (lineTotal(next) < 0) {
      toast.error("The discount is more than the price");
      return;
    }
    onSave(next);
  };
  return (
    <FormModal open onClose={onClose} title={line.name} subtitle={line.variantName} onSave={save}>
      <Field label="Quantity" required hint="Parts are fine, for example 0.5"><NumberInput required min="0.001" autoFocus {...bind("quantity")} /></Field>
      <Field label="Price for one" required hint={line.mrp ? `MRP ${money(line.mrp)}` : ""}><NumberInput prefix="₹" required {...bind("price")} /></Field>
      {line.wholesalePrice > 0 ? <Button variant="outline" size="sm" style={{ alignSelf: "flex-start" }} onPress={() => setV((now) => ({ ...now, price: String(line.wholesalePrice) }))}>{`Use wholesale price ${money(line.wholesalePrice)}`}</Button> : null}
      <Field label="Discount on this line"><NumberInput prefix="₹" {...bind("discount")} /></Field>
    </FormModal>
  );
}

function OtherItem({ onClose, onAdd }) {
  const [v, setV] = useState({ name: "", price: "", gstRate: "" });
  const bind = (field) => ({ value: v[field], onChange: (value) => setV((now) => ({ ...now, [field]: value })) });
  return (
    <FormModal open onClose={onClose} title="Other item" subtitle="For something that is not in your product list" saveLabel="Add to bill" onSave={() => onAdd({ name: v.name.trim(), variantName: "", price: Number(v.price), gstRate: Number(v.gstRate) || 0 })}>
      <Field label="Name" required><TextInput required maxLength={160} autoFocus {...bind("name")} /></Field>
      <Grid>
        <Field label="Price" required><NumberInput prefix="₹" required {...bind("price")} /></Field>
        <Field label="GST included"><NumberInput suffix="%" max="100" {...bind("gstRate")} /></Field>
      </Grid>
    </FormModal>
  );
}

/** Takes the payment. A negative total means money goes back to the customer. */
function Payment({ total, customer, busy, onClose, onPay }) {
  const due = Math.abs(total);
  const refund = total < 0;
  const modes = [...modeOptions, ...(customer ? [["credit", refund ? "Lower what they owe" : MODES.credit]] : [])];
  const [mode, setMode] = useState("cash");
  const [split, setSplit] = useState(false);
  const [parts, setParts] = useState({});
  const [given, setGiven] = useState("");
  const shared = add(0, ...modes.map(([key]) => Number(parts[key]) || 0));
  const left = less(due, shared);
  const pay = () => {
    const rows = due === 0 ? [] : split ? modes.map(([key]) => ({ mode: key, amount: Number(parts[key]) || 0 })).filter((p) => p.amount > 0) : [{ mode, amount: due }];
    onPay(rows.map((p) => ({ ...p, amount: refund ? -p.amount : p.amount })));
  };
  return (
    <Modal
      open onClose={onClose} title={refund ? "Give money back" : "Take payment"}
      footer={<Button size="lg" style={{ flex: 1 }} busy={busy} disabled={split && left !== 0} onPress={pay}>{due === 0 ? "Save bill" : refund ? `Given back ${money(due)}` : `Received ${money(due)}`}</Button>}
    >
      <Text size={36} weight={700} align="center" style={{ lineHeight: 44 }}>{money(due)}</Text>
      {due > 0 ? (
        <View style={{ marginTop: 20, gap: 16 }}>
          {!split ? (
            <>
              <Grid gap={8}>
                {modes.map(([key, label]) => (
                  <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: mode === key }} onPress={() => setMode(key)} style={{ borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12, alignItems: "center", borderColor: mode === key ? gold[500] : colors.border, backgroundColor: mode === key ? gold[100] : "#FFFFFF" }}>
                    <Text size={14} weight={600} color={mode === key ? gold[900] : slate[700]}>{label}</Text>
                  </Pressable>
                ))}
              </Grid>
              {mode === "cash" && !refund ? <Field label="Cash given"><NumberInput prefix="₹" value={given} onChange={setGiven} /></Field> : null}
              {mode === "cash" && Number(given) > due ? <Text size={18} weight={700} color={green[800]} align="center" style={{ backgroundColor: green[50], borderRadius: 10, paddingVertical: 8 }}>Change {money(less(Number(given), due))}</Text> : null}
            </>
          ) : (
            <>
              {modes.map(([key, label]) => <Field key={key} label={label}><NumberInput prefix="₹" value={parts[key] ?? ""} onChange={(value) => setParts({ ...parts, [key]: value })} /></Field>)}
              <Text size={14} weight={600} align="center" color={left === 0 ? green[700] : red[700]}>{left === 0 ? "Adds up" : left > 0 ? `${money(left)} left` : `${money(-left)} too much`}</Text>
            </>
          )}
          <Toggle label="Paid in more than one way" checked={split} onChange={setSplit} />
          {!customer ? <Text size={12} color={slate[500]}>To sell on credit, choose a customer on the bill first.</Text> : null}
        </View>
      ) : null}
    </Modal>
  );
}

const Saved = ({ bill, shop, settings, onClose }) => (
  <Modal open onClose={onClose} title="Bill saved" subtitle={bill.invoiceNumber} footer={<><Button variant="outline" icon={Printer} onPress={() => printBill(bill, shop, settings)}>Print</Button><Button onPress={onClose}>Next bill</Button></>}>
    <Text size={36} weight={700} align="center" style={{ lineHeight: 44 }}>{money(Math.abs(bill.total))}</Text>
    <Text size={14} color={slate[500]} align="center" style={{ marginTop: 8 }}>{bill.payments.map((p) => `${MODES[p.mode]} ${money(Math.abs(p.amount))}`).join(" · ") || "Nothing to pay"}</Text>
  </Modal>
);

const Held = ({ held, onClose, onOpen, onDelete, busy }) => (
  <Modal open onClose={onClose} title="Bills on hold">
    {!held.length ? <Empty title="No bills on hold" /> : held.map((h, i) => (
      <View key={h.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
        <View style={{ flex: 1 }}>
          <Text size={14} weight={700}>{h.draft.customer?.name || h.draft.customerName || "Walk-in customer"}</Text>
          <Text size={14} color={slate[500]}>{count(h.draft.lines.length)} items · {formatDateTime(h.at)}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button size="sm" variant="outline" icon={Trash2} disabled={busy} accessibilityLabel="Delete" onPress={() => onDelete(h)} />
          <Button size="sm" disabled={busy} onPress={() => onOpen(h)}>Open</Button>
        </View>
      </View>
    ))}
  </Modal>
);

/* ---------- the bill ---------- */

function Line({ line, onChange, onEdit, onRemove, first }) {
  const quantity = Number(line.quantity);
  return (
    <View style={{ paddingVertical: 12, paddingTop: first ? 0 : 12, borderTopWidth: first ? 0 : 1, borderColor: colors.border }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <Pressable onPress={onEdit} style={{ flex: 1, minWidth: 0 }}>
          <Text size={14} weight={600}>{line.name}</Text>
          <Text size={12} color={slate[500]}>{[line.variantName, `${money(line.price)} each`, line.discount > 0 && `${money(line.discount)} off`].filter(Boolean).join(" · ")}</Text>
        </Pressable>
        <Text size={14} weight={700}>{money(lineTotal(line))}</Text>
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.border }}>
          <Pressable accessibilityLabel={`One less ${line.name}`} onPress={() => (quantity > 1 ? onChange({ quantity: quantity - 1 }) : onRemove())} style={{ padding: 8 }}><Minus size={16} color={slate[700]} /></Pressable>
          <Text size={14} weight={700} align="center" style={{ minWidth: 40 }}>{line.quantity}</Text>
          <Pressable accessibilityLabel={`One more ${line.name}`} onPress={() => onChange({ quantity: quantity + 1 })} style={{ padding: 8 }}><Plus size={16} color={slate[700]} /></Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {line.productId && quantity > line.stock ? <Text size={12} weight={500} color={amber[800]} style={{ marginRight: 4 }}>Only {count(line.stock)} counted</Text> : null}
          <Pressable accessibilityLabel={`Change ${line.name}`} onPress={onEdit} style={{ padding: 8 }}><Pencil size={16} color={slate[500]} /></Pressable>
          <Pressable accessibilityLabel={`Remove ${line.name}`} onPress={onRemove} style={{ padding: 8 }}><Trash2 size={16} color={slate[500]} /></Pressable>
        </View>
      </View>
    </View>
  );
}

function TillScreen({ settings, changeHeld, start }) {
  const { api, base, shop } = usePos();
  const key = TILL_KEY(shop._id);
  const [draft, setDraft] = useState(start);
  const [find, setFind] = useState("");
  const [show, setShow] = useState("products"); // products or the bill
  const [open, setOpen] = useState(""); // "pay", "held", "other", "scan" or a line's key
  const [saved, setSaved] = useState(null);
  const { busy, run } = useAction();
  const [q, setQ] = useState("");
  const products = useQuery(() => api.get("/products", { q, limit: 60 }), [q]);
  const totals = billTotals(draft, settings.roundToRupee);
  const held = settings.heldBills || [];
  useEffect(() => {
    saveDraft(key, draft);
  }, [key, draft]);
  useEffect(() => {
    const timer = setTimeout(() => setQ(find.trim()), 250);
    return () => clearTimeout(timer);
  }, [find]);

  const set = (changes) => setDraft((d) => ({ ...d, ...changes }));
  const changeLine = (lineKey, changes) => setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === lineKey ? { ...l, ...changes } : l)) }));
  const addItem = (item) => setDraft((d) => {
    const same = item.variantId && d.lines.find((l) => l.variantId === item.variantId);
    if (same) return { ...d, lines: d.lines.map((l) => (l === same ? { ...l, quantity: Number(l.quantity) + 1 } : l)) };
    return { ...d, lines: [...d.lines, { ...item, key: uuid(), quantity: 1, discount: 0 }] };
  });
  const [choose, sizeDialog] = useSizeChoice(addItem);
  const scan = async (typed) => {
    const code = String(typed ?? find).trim();
    if (!code) return;
    try {
      const item = await itemByCode(api, code);
      if (item) {
        addItem(item);
        setFind("");
      } else {
        const { items } = await api.get("/products", { q: code, limit: 2 });
        if (items.length === 1) {
          choose(items[0]);
          setFind("");
        } else if (!items.length) toast.error(`Nothing found for ${code}`);
        else setFind(code);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };
  const clear = () => {
    setDraft(newBill());
    setShow("products");
  };
  const pay = async (payments) => {
    const bill = await run(() => api.post("/bills", {
      clientId: draft.clientId, customerId: draft.customer?._id || null, customerName: draft.customerName, customerPhone: draft.customerPhone, note: draft.note,
      items: draft.lines.map((l) => ({ productId: l.productId || null, variantId: l.variantId || null, name: l.name, quantity: Number(l.quantity), price: Number(l.price), discount: Number(l.discount) || 0, gstRate: l.gstRate })),
      billDiscount: Number(draft.billDiscount) || 0, payments,
      exchange: draft.exchange ? { billId: draft.exchange.bill._id, items: draft.exchange.items } : null,
    }));
    if (bill) {
      setOpen("");
      setSaved(bill);
      clear();
      products.reload();
    }
  };
  const hold = async () => {
    const ok = await run(() => changeHeld((list) => [...list, { id: draft.clientId, at: new Date().toISOString(), draft }]), { done: "Bill is on hold" });
    if (ok) clear();
  };
  const dropHeld = (h) => run(() => changeHeld((list) => list.filter((x) => x.id !== h.id)));
  const openHeld = async (h) => {
    if (draft.lines.length) {
      toast.error("Finish, hold or clear the bill on screen first");
      return;
    }
    if (await dropHeld(h)) {
      setDraft(h.draft);
      setOpen("");
      setShow("bill");
    }
  };
  const editing = draft.lines.find((l) => l.key === open);
  const empty = !draft.lines.length && !draft.exchange;
  const tooMuch = Number(draft.billDiscount || 0) > totals.subtotal;

  const productList = (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={[ui.input, ui.inputRow, { flex: 1, minHeight: 48, paddingLeft: 0 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Scan with the camera" onPress={() => setOpen("scan")} hitSlop={6} style={({ pressed }) => ({ alignSelf: "stretch", justifyContent: "center", paddingHorizontal: 10, borderTopLeftRadius: radius.lg - 1, borderBottomLeftRadius: radius.lg - 1, backgroundColor: pressed ? gold[100] : gold[50] })}>
            <ScanLine size={20} color={gold[600]} />
          </Pressable>
          <RNTextInput value={find} onChangeText={setFind} onSubmitEditing={() => scan()} returnKeyType="search" placeholder="Scan a barcode or type a name" placeholderTextColor={slate[400]} accessibilityLabel="Scan a barcode or type a name" style={[ui.inputBare, { marginLeft: 8, fontSize: 16 }]} />
        </View>
        <Button variant="outline" icon={Plus} style={{ minHeight: 48 }} onPress={() => setOpen("other")}>Other item</Button>
      </View>
      <Loaded query={products}>
        {({ items }) => (!items.length ? <Card><Empty title="No products found"><Text size={14} color={slate[500]} align="center">Only products that are on sale are shown here.</Text></Empty></Card> : (
          <Grid gap={12}>
            {items.map((p) => {
              const stock = p.variants.reduce((sum, v) => sum + v.stock, 0);
              return (
                <Pressable key={p._id} onPress={() => choose(p)} style={({ pressed }) => [{ flex: 1, borderRadius: 14, borderWidth: 1, borderColor: pressed ? gold[400] : colors.border, backgroundColor: "#FFFFFF", padding: 12 }, shadow]}>
                  <Picture src={p.images?.[0]} size={80} fit="contain" style={{ width: "100%", marginBottom: 8 }} />
                  <Text size={14} weight={600} numberOfLines={2}>{p.name}</Text>
                  <View style={{ marginTop: "auto", flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 8, paddingTop: 8 }}>
                    <Text size={14} weight={700} color={gold[800]}>{money(Math.min(...p.variants.map((v) => v.price)))}</Text>
                    <Text size={12} weight={stock <= 0 ? 600 : 400} color={stock <= 0 ? red[700] : slate[500]}>{p.variants.length > 1 ? `${p.variants.length} sizes` : `${count(stock)} left`}</Text>
                  </View>
                </Pressable>
              );
            })}
          </Grid>
        ))}
      </Loaded>
    </View>
  );

  const bill = (
    <Card
      title="Bill"
      actions={(
        <View style={{ flexDirection: "row", gap: 4 }}>
          <Button size="sm" variant="ghost" icon={PauseCircle} onPress={() => setOpen("held")}>{`On hold${held.length ? ` (${held.length})` : ""}`}</Button>
          {!empty ? <Button size="sm" variant="ghost" onPress={clear}>Clear</Button> : null}
        </View>
      )}
    >
      {draft.exchange ? (
        <View style={{ marginBottom: 12, borderRadius: 10, borderWidth: 1, borderColor: gold[300], backgroundColor: gold[50], padding: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text size={14} weight={600} style={{ flex: 1 }}>Taken back from {draft.exchange.bill.invoiceNumber}</Text>
            <Text size={14} weight={600}>-{money(totals.credit)}</Text>
          </View>
          {draft.exchange.items.map(({ itemId, quantity }) => <Text key={itemId} size={12} color={slate[600]}>{quantity} x {sizeName(draft.exchange.bill.items.find((i) => i._id === itemId))}</Text>)}
        </View>
      ) : null}
      {empty ? <Empty title="No items yet"><Text size={14} color={slate[500]} align="center">Scan or tap a product to add it.</Text></Empty> : draft.lines.map((l, i) => (
        <Line key={l.key} first={i === 0} line={l} onChange={(c) => changeLine(l.key, c)} onEdit={() => setOpen(l.key)} onRemove={() => set({ lines: draft.lines.filter((x) => x.key !== l.key) })} />
      ))}
      <View style={{ marginTop: 12, gap: 12, borderTopWidth: 1, borderColor: colors.border, paddingTop: 12 }}>
        <PartyPicker kind="customer" value={draft.customer} onChange={(customer) => set({ customer })} />
        {!draft.customer ? (
          <Grid gap={8}>
            <TextInput accessibilityLabel="Customer's name" placeholder="Name" maxLength={120} value={draft.customerName} onChange={(customerName) => set({ customerName })} />
            <TextInput accessibilityLabel="Customer's phone" placeholder="Phone" type="tel" maxLength={15} value={draft.customerPhone} onChange={(customerPhone) => set({ customerPhone })} />
          </Grid>
        ) : null}
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text size={14} color={slate[500]}>Subtotal</Text><Text size={14}>{money(totals.subtotal)}</Text></View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <Text size={14} color={slate[500]}>Discount</Text>
            <NumberInput prefix="₹" accessibilityLabel="Discount" style={{ width: 120 }} value={draft.billDiscount} onChange={(billDiscount) => set({ billDiscount })} />
          </View>
          {tooMuch ? <Text size={12} color={red[700]}>The discount is more than the bill</Text> : null}
          {totals.roundOff !== 0 ? <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text size={14} color={slate[500]}>Round off</Text><Text size={14}>{money(totals.roundOff)}</Text></View> : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text size={20} weight={700}>{totals.total < 0 ? "To give back" : "Total"}</Text>
            <Text size={20} weight={700}>{money(Math.abs(totals.total))}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="outline" size="lg" disabled={!draft.lines.length || Boolean(draft.exchange) || Boolean(busy)} onPress={hold}>Hold</Button>
          <Button size="lg" style={{ flex: 1 }} disabled={empty || tooMuch} onPress={() => setOpen("pay")}>{totals.total < 0 ? "Give back" : "Take payment"}</Button>
        </View>
      </View>
    </Card>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {show === "bill" ? bill : productList}
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF", padding: 12 }}>
        <Button size="lg" icon={show === "products" ? ShoppingCart : undefined} onPress={() => setShow(show === "products" ? "bill" : "products")}>
          {show === "products" ? `See bill · ${count(totals.items)} items · ${money(Math.abs(totals.total))}` : "Add more products"}
        </Button>
      </View>

      {sizeDialog}
      <Scanner open={open === "scan"} onClose={() => setOpen("")} onCode={(code) => { setOpen(""); scan(code); }} />
      {editing ? <LineEditor line={editing} onClose={() => setOpen("")} onSave={(changes) => { changeLine(editing.key, changes); setOpen(""); }} /> : null}
      {open === "other" ? <OtherItem onClose={() => setOpen("")} onAdd={(item) => { addItem(item); setOpen(""); }} /> : null}
      {open === "pay" ? <Payment total={totals.total} customer={draft.customer} busy={Boolean(busy)} onClose={() => setOpen("")} onPay={pay} /> : null}
      {open === "held" ? <Held held={held} busy={Boolean(busy)} onClose={() => setOpen("")} onOpen={openHeld} onDelete={dropHeld} /> : null}
      {saved ? <Saved bill={saved} shop={shop} settings={settings} onClose={() => { const was = saved; setSaved(null); if (was.exchangeOf) router.push(`${base}/bills/${was._id}`); }} /> : null}
    </View>
  );
}

export default function Till() {
  const { api, shop } = usePos();
  const settings = useQuery(() => api.get("/settings"));
  // The unfinished bill is read from the phone before the till opens.
  const [start, setStart] = useState(null);
  useEffect(() => {
    readDraft(TILL_KEY(shop._id)).then(setStart);
  }, [shop._id]);
  // Another till may have held a bill since this page was opened, so the list is read again first.
  const changeHeld = async (change) => {
    const { heldBills } = await api.get("/settings");
    settings.setData(await api.patch("/settings", { heldBills: change(heldBills) }));
  };
  if (!start) return <Spinner />;
  return <Loaded query={settings}>{(data) => <TillScreen settings={data} changeHeld={changeHeld} start={start} />}</Loaded>;
}
