// Seller/NewOrders.jsx: rings and asks while an order waits for the shop. It reads the list itself,
// so an order is not missed when the live connection dropped. "Later" (closing the window) stops the
// ringing for that order only.
import { router } from "expo-router";
import { BellRing } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { sellerApi } from "../api/seller";
import { refresh, SELLER_EVENT } from "../lib/events";
import { money } from "../lib/format";
import { useAction, useNow, useQuery } from "../lib/hooks";
import { startRing, stopRing } from "../lib/ring";
import { useSession } from "../session";
import { Button, ConfirmButton, Modal, Text } from "../ui";
import { colors, gold, slate } from "../ui/theme";
import { cancelNativeOrderAlert } from "../../modules/order-alert";

const left = (until, now) => {
  const seconds = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export default function NewOrders() {
  const { can } = useSession();
  const allowed = can("orders");
  const query = useQuery(() => (allowed ? sellerApi.get("/orders", { status: "placed", limit: 20 }) : Promise.resolve({ items: [] })), [allowed], { every: 20000, event: SELLER_EVENT });
  const [later, setLater] = useState(() => new Set());
  const { busy, run } = useAction();
  const order = (query.data?.items || []).find((o) => !later.has(o._id));
  const now = useNow(Boolean(order));
  const orderId = order?._id;

  useEffect(() => {
    if (!order) return undefined;
    startRing(order);
    return () => stopRing();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rings again only for another order
  }, [orderId]);
  useEffect(() => () => stopRing(), []);

  if (!order) return null;
  const done = () => {
    stopRing();
    cancelNativeOrderAlert(order._id);
  };
  const accept = async () => {
    if (await run(() => sellerApi.post(`/orders/${order._id}/accept`), { done: "Order accepted. Start packing" })) {
      done();
      refresh();
      router.push(`/orders/${order._id}`);
    }
  };
  const waiting = query.data.items.length - later.size;
  return (
    <Modal
      open onClose={() => { done(); setLater(new Set([...later, order._id])); }} title="New order" subtitle={`${order.orderNumber}${waiting > 1 ? `, and ${waiting - 1} more waiting` : ""}`}
      footer={(
        <>
          <ConfirmButton variant="outline" danger title={`Turn down ${order.orderNumber}?`} confirmLabel="Turn down" body="The customer is told and refunded." ask={{ label: "Reason, shown to the customer", placeholder: "For example: items out of stock" }} done="Order turned down" onConfirm={async (reason) => { await sellerApi.post(`/orders/${order._id}/cancel`, { reason }); done(); refresh(); }}>Turn down</ConfirmButton>
          <Button busy={busy} onPress={accept}>Accept</Button>
        </>
      )}
    >
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 14, backgroundColor: gold[50], paddingHorizontal: 16, paddingVertical: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <BellRing size={20} color={gold[900]} />
            <Text size={14} weight={600} color={gold[900]}>Answer within</Text>
          </View>
          <Text size={24} weight={700} color={gold[900]}>{order.acceptBy ? left(order.acceptBy, now) : "-"}</Text>
        </View>
        <View>
          {order.items.map((i, index) => (
            <View key={i._id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 8, borderTopWidth: index ? 1 : 0, borderColor: colors.border }}>
              <Text size={14} style={{ flex: 1 }}><Text size={14} weight={700}>{i.quantity} x</Text> {i.name}{i.variantName ? <Text size={14} color={slate[500]}>, {i.variantName}</Text> : null}</Text>
              <Text size={14}>{money(i.lineTotal)}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderColor: colors.border, paddingTop: 12 }}>
          <Text size={14} weight={700}>Items total</Text>
          <Text size={14} weight={700}>{money(order.subtotal)}</Text>
        </View>
        <Text size={14} color={slate[600]}>{[order.customer.name, order.customer.area, `${order.distanceKm} km away`].filter(Boolean).join(" · ")}</Text>
        {order.instructions ? <Text size={14} style={{ borderRadius: 10, backgroundColor: slate[50], paddingHorizontal: 12, paddingVertical: 8 }}>{order.instructions}</Text> : null}
      </View>
    </Modal>
  );
}
