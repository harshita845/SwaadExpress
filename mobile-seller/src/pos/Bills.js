// Grocery/pos/Bills.jsx
import { router, useLocalSearchParams } from "expo-router";
import { Printer, Undo2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import Period from "../components/Period";
import { count, dayKey, daysAgo, formatDateTime, money } from "../lib/format";
import { useFilters, useQuery } from "../lib/hooks";
import { printBill } from "../lib/print";
import { Button, Card, ConfirmButton, Empty, Facts, Field, FormModal, ListCard, Loaded, NumberInput, Page, Pill, SearchBox, Table, Text, toast, Toggle } from "../ui";
import { Select } from "../ui/inputs";
import { colors, gold, red, slate } from "../ui/theme";
import { MODES, sizeName, usePos } from "./context";
import { newBill, readDraft, saveDraft, TILL_KEY } from "./draft";
import { exchangeValue } from "./math";

const paidWith = (bill) => [...new Set(bill.payments.map((p) => MODES[p.mode]))].join(", ") || "-";
const BillPill = ({ bill }) => (bill.status === "cancelled" ? <Pill status="cancelled" /> : bill.exchangeOf ? <Pill label="Exchange" tone="bronze" /> : <Pill label="Paid" tone="green" />);
const left = (item) => Math.round((item.quantity - item.returnedQuantity) * 1000) / 1000;

export function Bills() {
  const { api, base } = usePos();
  const [f, setFilters] = useFilters({ from: daysAgo(6), to: dayKey() });
  const query = useQuery(() => api.get("/bills", f), [JSON.stringify(f)]);
  return (
    <Page title="Bills">
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(b) => router.push(`${base}/bills/${b._id}`)} empty={<Empty title="No bills found" />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Bill number, name or phone" />
            {!f.q ? <Period from={f.from} to={f.to} onChange={setFilters} /> : null}
            <Field label="Status"><Select accessibilityLabel="Status" value={f.status} onChange={(status) => setFilters({ status })} options={[["", "All"], ["completed", "Paid"], ["cancelled", "Cancelled"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Bill", w: 150, cell: (b) => <Text size={14} weight={600}>{b.invoiceNumber}</Text> },
          { title: "Time", w: 170, cell: (b) => formatDateTime(b.billedAt) },
          { title: "Customer", w: 160, cell: (b) => (
            <View>
              <Text size={14} color={slate[700]}>{b.customerName}</Text>
              {b.customerPhone ? <Text size={12} color={slate[500]}>{b.customerPhone}</Text> : null}
            </View>
          ) },
          { title: "Items", right: true, w: 70, cell: (b) => b.items.length },
          { title: "Paid with", cell: paidWith },
          { title: "Total", right: true, cell: (b) => <Text size={14} weight={700}>{money(b.total)}</Text> },
          { title: "Billed by", cell: (b) => b.byName },
          { title: "Status", cell: (b) => <BillPill bill={b} /> },
        ]}
      />
    </Page>
  );
}

/** Chooses what comes back. The till then opens with its value set against the new bill. */
function ExchangeModal({ bill, onClose, onStart }) {
  const items = bill.items.filter((i) => left(i) > 0);
  const [back, setBack] = useState({});
  const [restock, setRestock] = useState({});
  const chosen = items.filter((i) => Number(back[i._id]) > 0).map((i) => ({ itemId: i._id, quantity: Number(back[i._id]), restock: Boolean(i.productId) && restock[i._id] !== false }));
  const start = () => {
    if (!chosen.length) {
      toast.error("Enter how many are coming back");
      return;
    }
    onStart({ bill: { _id: bill._id, invoiceNumber: bill.invoiceNumber, subtotal: bill.subtotal, billDiscount: bill.billDiscount, items: bill.items }, items: chosen });
  };
  return (
    <FormModal open onClose={onClose} title="Exchange or return" subtitle="Enter how many of each item are coming back" saveLabel="Open the till" onSave={start}>
      {items.map((i, index) => (
        <View key={i._id} style={{ paddingTop: index ? 12 : 0, borderTopWidth: index ? 1 : 0, borderColor: colors.border, gap: 8 }}>
          <Field label={sizeName(i)} hint={`Up to ${count(left(i))}, sold at ${money(i.price)}`}><NumberInput max={left(i)} value={back[i._id] ?? ""} onChange={(value) => setBack({ ...back, [i._id]: value })} /></Field>
          {i.productId && Number(back[i._id]) > 0 ? <Toggle label="Can be sold again" hint="Puts it back in stock" checked={restock[i._id] !== false} onChange={(on) => setRestock({ ...restock, [i._id]: on })} /> : null}
        </View>
      ))}
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text size={16} weight={700}>Worth</Text>
        <Text size={16} weight={700}>{money(exchangeValue({ bill, items: chosen }))}</Text>
      </View>
      <Text size={12} color={slate[500]}>Add the new items on the till, or none to give the money back.</Text>
    </FormModal>
  );
}

export function BillDetail() {
  const { id } = useLocalSearchParams();
  const { api, base, shop, can } = usePos();
  const [exchanging, setExchanging] = useState(false);
  const query = useQuery(() => api.get(`/bills/${id}`), [id]);
  const settings = useQuery(() => api.get("/settings"));
  const bill = query.data;
  const open = bill?.status === "completed" && can("pos");
  const startExchange = async (exchange) => {
    const key = TILL_KEY(shop._id);
    if ((await readDraft(key)).lines.length) {
      toast.error("Finish, hold or clear the bill on the till first");
      return;
    }
    const customer = bill.customerId ? { _id: bill.customerId, name: bill.customerName, phone: bill.customerPhone } : null;
    await saveDraft(key, newBill({ exchange, customer, ...(customer ? {} : { customerName: bill.customerName === "Walk-in customer" ? "" : bill.customerName, customerPhone: bill.customerPhone }) }));
    setExchanging(false);
    router.push(`${base}/till`);
  };
  return (
    <Page
      back={`${base}/bills`} title={bill?.invoiceNumber || "Bill"} subtitle={bill ? `${formatDateTime(bill.billedAt)}, by ${bill.byName}` : ""}
      actions={bill ? (
        <>
          <BillPill bill={bill} />
          <Button variant="outline" icon={Printer} disabled={!settings.data} onPress={() => printBill(bill, shop, settings.data)}>Print</Button>
          {open && bill.items.some((i) => left(i) > 0) ? <Button variant="outline" icon={Undo2} onPress={() => setExchanging(true)}>Exchange or return</Button> : null}
          {open && !bill.exchangeOf && !bill.items.some((i) => i.returnedQuantity > 0) ? (
            <ConfirmButton variant="outline" danger title={`Cancel ${bill.invoiceNumber}?`} confirmLabel="Cancel bill" body="The items go back in stock and any credit is taken off the customer's account. Give back money already paid yourself." ask={{ label: "Reason", required: true }} done="Bill cancelled" onConfirm={async (reason) => query.setData(await api.post(`/bills/${id}/cancel`, { reason }))}>Cancel bill</ConfirmButton>
          ) : null}
        </>
      ) : null}
    >
      <Loaded query={query}>
        {(b) => (
          <>
            <Card title="Items" flush>
              <Table
                rows={b.items} empty={<Empty title="Nothing new was sold"><Text size={14} color={slate[500]} align="center">Only goods were taken back on this bill.</Text></Empty>}
                columns={[
                  { title: "Item", w: 180, cell: (i) => (
                    <View>
                      <Text size={14} color={slate[700]}>{sizeName(i)}</Text>
                      {i.returnedQuantity > 0 ? <Text size={12} color={slate[500]}>{count(i.returnedQuantity)} came back</Text> : null}
                    </View>
                  ) },
                  { title: "Price", right: true, w: 90, cell: (i) => money(i.price) },
                  { title: "Qty", right: true, w: 60, cell: (i) => count(i.quantity) },
                  { title: "Discount", right: true, w: 90, cell: (i) => (i.discount ? `-${money(i.discount)}` : "-") },
                  { title: "Amount", right: true, w: 100, cell: (i) => money(i.lineTotal) },
                ]}
              />
            </Card>
            <Card title="Payment">
              <Facts rows={[
                ["Subtotal", money(b.subtotal)], b.billDiscount > 0 && ["Discount", `-${money(b.billDiscount)}`], b.exchangeCredit > 0 && ["Goods taken back", `-${money(b.exchangeCredit)}`], b.roundOff !== 0 && ["Round off", money(b.roundOff)],
                [b.total < 0 ? "Given back" : "Total", money(Math.abs(b.total)), true], ...b.payments.map((p) => [MODES[p.mode], money(p.amount)]), b.gstTotal !== 0 && ["GST included", money(b.gstTotal)],
                b.exchangeOf && ["First bill", <Text key="first" size={14} color={gold[700]} onPress={() => router.push(`${base}/bills/${b.exchangeOf}`)}>Open</Text>],
              ]} />
            </Card>
            <Card title="Customer">
              {b.customerId ? (
                <Text size={14} weight={600} color={gold[700]} onPress={() => router.push(`${base}/customers/${b.customerId}`)}>{b.customerName}</Text>
              ) : <Text size={14} weight={600}>{b.customerName}</Text>}
              <Text size={14} color={slate[600]}>{b.customerPhone}</Text>
              {b.cancelReason ? <Text size={14} color={red[700]} style={{ marginTop: 12, backgroundColor: "#FEF2F2", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>Cancelled: {b.cancelReason}</Text> : null}
            </Card>
          </>
        )}
      </Loaded>
      {exchanging ? <ExchangeModal bill={bill} onClose={() => setExchanging(false)} onStart={startExchange} /> : null}
    </Page>
  );
}
