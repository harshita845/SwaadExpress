// Seller/pages/OrderDetail.jsx
import { router, useLocalSearchParams } from "expo-router";
import { LifeBuoy, Phone, Printer } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { sellerApi } from "../api/seller";
import { refresh, SELLER_EVENT } from "../lib/events";
import { PAYMENT, STATUS, count, formatDateTime, money } from "../lib/format";
import { useAction, useQuery } from "../lib/hooks";
import { printPackingSlip } from "../lib/print";
import { useSession } from "../session";
import { Button, Card, ConfirmButton, Facts, Field, FormModal, Loaded, NumberInput, Page, Pill, Table, Text } from "../ui";
import { mediaUrl, Picture } from "../ui/inputs";
import { colors, gold, green, red, slate } from "../ui/theme";
import { ReturnPill } from "./Orders";

const BY = { SYSTEM: "Automatic", USER: "Customer", SELLER: "Shop", ADMIN: "SwaadExpress", DELIVERY_PARTNER: "Rider" };

/** The goods came back: how many of each can be sold again. */
function ReceivedModal({ order, onClose, onDone }) {
  const names = new Map(order.items.map((i) => [i._id, i]));
  const [back, setBack] = useState(() => Object.fromEntries(order.return.items.map((r) => [r.itemId, String(r.quantity)])));
  const { busy, run } = useAction();
  const save = async () => {
    const restock = order.return.items.map((r) => ({ itemId: r.itemId, quantity: Math.min(r.quantity, Math.max(0, Math.floor(Number(back[r.itemId]) || 0))) }));
    const data = await run(() => sellerApi.post(`/orders/${order._id}/return/received`, { restock }), { done: "Return accepted. The customer is refunded" });
    if (data) onDone(data);
  };
  return (
    <FormModal open onClose={onClose} title="Items received" subtitle={`The customer gets ${money(order.return.refundAmount)} back and it is taken from your earning`} saveLabel="Accept return" onSave={save} busy={busy}>
      {order.return.items.map((r) => (
        <Field key={r.itemId} label={`${names.get(r.itemId)?.name}, ${r.quantity} came back`} hint="How many can be sold again? They go back into stock.">
          <NumberInput step="1" max={r.quantity} value={back[r.itemId]} onChange={(value) => setBack({ ...back, [r.itemId]: value })} />
        </Field>
      ))}
    </FormModal>
  );
}

function ReturnCard({ order, act, onReceived }) {
  const r = order.return;
  const names = new Map(order.items.map((i) => [i._id, i]));
  return (
    <Card title="Return" actions={<ReturnPill status={r.status} />}>
      <View style={{ gap: 4, marginBottom: 12 }}>
        {r.items.map((row) => (
          <View key={row.itemId} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Text size={14} style={{ flexShrink: 1 }}>{row.quantity} x {names.get(row.itemId)?.name}</Text>
            <Text size={14}>{money(row.refund)}</Text>
          </View>
        ))}
      </View>
      <Facts rows={[["Refund", money(r.refundAmount), true], ["Reason", r.reason], ["Asked on", formatDateTime(r.requestedAt)], ["Note", r.note]]} />
      {r.images?.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {r.images.map((src) => (
            <Pressable key={src} onPress={() => Linking.openURL(mediaUrl(src)).catch(() => {})} accessibilityLabel="Open picture"><Picture src={src} size={64} /></Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        {r.status === "requested" ? (
          <>
            <ConfirmButton size="sm" title="Accept this return?" body="A rider collects the items from the customer and brings them to you." done="Return accepted" onConfirm={() => act("/return/decide", { approve: true })}>Accept return</ConfirmButton>
            <ConfirmButton size="sm" variant="outline" danger title="Refuse this return?" ask={{ label: "Reason, shown to the customer", required: true }} done="Return refused" onConfirm={(note) => act("/return/decide", { approve: false, note })}>Refuse</ConfirmButton>
          </>
        ) : null}
        {r.status === "dropped" ? (
          <>
            <Button size="sm" onPress={onReceived}>Items are fine</Button>
            <ConfirmButton size="sm" variant="outline" danger title="Report a problem?" body="SwaadExpress checks it and decides about the refund." ask={{ label: "What is wrong with the items?", required: true }} done="Sent to SwaadExpress" onConfirm={(note) => act("/return/dispute", { note })}>Report a problem</ConfirmButton>
          </>
        ) : null}
      </View>
      {r.status === "dropped" ? <Text size={12} color={slate[500]} style={{ marginTop: 8 }}>If you do nothing within 24 hours the customer is refunded.</Text> : null}
    </Card>
  );
}

export default function OrderDetail() {
  const { id } = useLocalSearchParams();
  const { seller } = useSession();
  const [receiving, setReceiving] = useState(false);
  const query = useQuery(() => sellerApi.get(`/orders/${id}`), [id], { every: 20000, event: SELLER_EVENT });
  const act = async (path, body) => {
    query.setData(await sellerApi.post(`/orders/${id}${path}`, body));
    refresh();
  };
  const o = query.data;
  return (
    <Page
      back="/orders" title={o?.orderNumber || "Order"} subtitle={o ? `Placed ${formatDateTime(o.createdAt)}` : ""}
      actions={o ? (
        <>
          <Pill status={o.status} />
          <Button size="sm" variant="outline" icon={Printer} onPress={() => printPackingSlip(o, seller)}>Packing slip</Button>
          <Button size="sm" variant="ghost" icon={LifeBuoy} onPress={() => router.push({ pathname: "/help", params: { orderId: o._id, number: o.orderNumber } })}>Get help</Button>
          {["placed", "accepted", "packed"].includes(o.status) ? (
            <ConfirmButton variant="outline" danger title="Cancel this order?" confirmLabel="Cancel order" body="The customer is told and refunded. Cancelling often lowers your shop's place in the app." ask={{ label: "Reason, shown to the customer", required: true }} done="Order cancelled" onConfirm={(reason) => act("/cancel", { reason })}>Cancel order</ConfirmButton>
          ) : null}
          {o.status === "placed" ? <ConfirmButton title="Accept this order?" body="A rider is called right away. Start packing." done="Order accepted" onConfirm={() => act("/accept")}>Accept</ConfirmButton> : null}
          {o.status === "accepted" ? <ConfirmButton title="Is everything packed?" body="The rider is told that the order is ready." done="Marked as packed" onConfirm={() => act("/packed")}>Mark packed</ConfirmButton> : null}
        </>
      ) : null}
    >
      <Loaded query={query}>
        {(order) => (
          <>
            <Card title={`Items (${count(order.items.reduce((n, i) => n + i.quantity, 0))})`} flush>
              <Table
                rows={order.items}
                columns={[
                  { title: "Item", w: 150, cell: (i) => (
                    // The name may use part of the cell's side space, so that a long word stays whole.
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginRight: -8 }}>
                      <Picture src={i.image} />
                      <View style={{ flex: 1 }}>
                        <Text size={14} weight={500}>{i.name}</Text>
                        {i.variantName ? <Text size={12} color={slate[500]}>{i.variantName}</Text> : null}
                      </View>
                    </View>
                  ) },
                  { title: "Qty", right: true, cell: (i) => <Text size={14} weight={700}>{i.quantity}</Text> },
                  { title: "Price", right: true, cell: (i) => money(i.price) },
                  { title: "Amount", right: true, cell: (i) => money(i.lineTotal) },
                ]}
              />
              <View style={{ borderTopWidth: 1, borderColor: colors.border, padding: 16 }}>
                <Facts rows={[["Items total", money(order.subtotal)], ["Commission", `-${money(order.commission)}`], ["You earn", money(order.earning), true], order.reversal > 0 && ["Taken back for returns", `-${money(order.reversal)}`], ["Paid out after", order.payoutAt && formatDateTime(order.payoutAt)]]} />
              </View>
            </Card>
            <Card title="Timeline">
              <View style={{ marginLeft: 6, borderLeftWidth: 1, borderColor: gold[200], gap: 16 }}>
                {order.statusHistory.map((s, index) => (
                  <View key={`${s.status}-${s.at}`} style={{ paddingLeft: 20 }}>
                    <View style={{ position: "absolute", left: -5, top: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: index === order.statusHistory.length - 1 ? gold[600] : gold[300] }} />
                    <Text size={14} weight={600}>{s.status === "placed" ? "Order placed" : STATUS[s.status]?.[0] || s.status}</Text>
                    <Text size={12} color={slate[500]}>{formatDateTime(s.at)} · {BY[s.byRole] || s.byRole}</Text>
                    {s.note ? <Text size={14} color={slate[600]}>{s.note}</Text> : null}
                  </View>
                ))}
              </View>
              {order.cancelReason ? <Text size={14} color={red[700]} style={{ marginTop: 16, backgroundColor: red[50], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>Cancelled: {order.cancelReason}</Text> : null}
            </Card>
            {order.return ? <ReturnCard order={order} act={act} onReceived={() => setReceiving(true)} /> : null}
            <Card title="Customer">
              <Text size={14} weight={600}>{order.customer.name}</Text>
              <Text size={14} color={slate[600]}>{order.customer.area} · {order.distanceKm} km away</Text>
              <Text size={14} color={slate[600]} style={{ marginTop: 4 }}>{PAYMENT[order.paymentMethod]}</Text>
              {order.instructions ? <Text size={14} style={{ marginTop: 8, backgroundColor: gold[50], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>{order.instructions}</Text> : null}
            </Card>
            <Card title="Rider">
              {order.rider ? (
                <View style={{ gap: 4 }}>
                  <Text size={14} weight={600}>{order.rider.name}</Text>
                  <Text size={14} color={slate[600]}>{[order.rider.vehicleType, order.rider.vehicleNumber].filter(Boolean).join(" · ")}</Text>
                  {order.rider.phone ? (
                    <Pressable onPress={() => Linking.openURL(`tel:${order.rider.phone}`).catch(() => {})} style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityRole="link">
                      <Phone size={14} color={gold[700]} />
                      <Text size={14} color={gold[700]}>Call {order.rider.phone}</Text>
                    </Pressable>
                  ) : null}
                  {order.riderArrivedAt ? <Text size={14} weight={500} color={green[700]}>At your shop since {formatDateTime(order.riderArrivedAt)}</Text> : null}
                </View>
              ) : <Text size={14} color={slate[500]}>{order.status === "placed" ? "A rider is called when you accept." : ["accepted", "packed"].includes(order.status) ? "Looking for a rider." : "No rider."}</Text>}
            </Card>
          </>
        )}
      </Loaded>
      {receiving ? <ReceivedModal order={o} onClose={() => setReceiving(false)} onDone={(data) => { setReceiving(false); query.setData(data); refresh(); }} /> : null}
    </Page>
  );
}
