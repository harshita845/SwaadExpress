// The customer's grocery orders (web: Grocery/user/pages/Orders.jsx).
import { router } from "expo-router";
import { ChevronRight, LifeBuoy, RotateCw, ShoppingBag } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import Text from "../../components/ui/Text";
import { toast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { groceryUser } from "../../api/grocery";
import { GroceryScreen, RoundButton } from "../../components/grocery/frame";
import { formatDateTime, isLive, money, ORDER_WORDS, statusColor } from "../../components/grocery/format";
import { useAction, useQuery } from "../../components/grocery/hooks";
import { openOrder } from "../../components/grocery/links";
import ServiceSwitch from "../../components/grocery/ServiceSwitch";
import { useStore } from "../../components/grocery/store";
import { Card, Empty, GButton, Loaded, Picture, Skeleton, usePalette } from "../../components/grocery/ui";

/** Puts an old order's items back in the cart and opens it. */
export function useReorder() {
  const { setCart, openStoreConflict } = useStore();
  const { busy, run } = useAction();
  const reorder = (orderId) =>
    run(
      async () => {
        try {
          const { cart, skipped } = await groceryUser.post(`/orders/${orderId}/reorder`);
          setCart(cart);
          if (skipped.length) toast(`Not available now: ${skipped.join(", ")}`);
          router.push("/grocery/cart");
        } catch (err) {
          if (openStoreConflict(err, {
            run: async () => {
              const { cart, skipped } = await groceryUser.post(`/orders/${orderId}/reorder`);
              setCart(cart);
              if (skipped.length) toast(`Not available now: ${skipped.join(", ")}`);
              router.push("/grocery/cart");
            },
          })) return;
          throw err;
        }
      },
      { key: orderId },
    );
  return { busy, reorder };
}

function OrderCard({ order, busy, onReorder }) {
  const p = usePalette();
  const live = isLive(order.status);
  const names = order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ");
  const tone = statusColor(order.status, p.isDark);
  return (
    <Card style={[{ padding: 16 }, live && { borderColor: "#D4AF37" }]}>
      <Pressable onPress={() => openOrder(order._id)} accessibilityRole="button" accessibilityLabel={`Order ${order.orderNumber}`}>
        <View style={styles.head}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "800", color: p.text }}>
              {order.seller?.shopName}
            </Text>
            <Text style={{ marginTop: 2, fontSize: 13, color: p.soft }}>
              {order.orderNumber} · {formatDateTime(order.createdAt)}
            </Text>
          </View>
          <View style={styles.status}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: tone }}>{order.returnStatus && order.returnStatus !== "none" ? "Return" : ORDER_WORDS[order.status][0]}</Text>
            <ChevronRight size={16} color={tone} />
          </View>
        </View>
        <View style={styles.pictures}>
          {order.items.slice(0, 4).map((i) => (
            <Picture key={i.variantId} src={i.image} style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: "#ffffff" }} />
          ))}
          {order.items.length > 4 ? <Text style={{ fontSize: 14, fontWeight: "700", color: p.soft }}>+{order.items.length - 4}</Text> : null}
        </View>
        <Text numberOfLines={1} style={{ marginTop: 10, fontSize: 14, color: p.soft }}>
          {names}
        </Text>
      </Pressable>
      <View style={[styles.foot, { borderTopColor: p.divider }]}>
        <Text style={{ fontSize: 16, fontWeight: "800", color: p.text }}>{money(order.total)}</Text>
        {live ? (
          <Pressable onPress={() => openOrder(order._id)} hitSlop={8} accessibilityRole="button">
            <Text style={{ fontSize: 15, fontWeight: "700", color: p.gold }}>Track order</Text>
          </Pressable>
        ) : (
          <GButton tone="quiet" icon={RotateCw} title="Order again" busy={busy} onPress={() => onReorder(order._id)} style={{ paddingVertical: 8 }} textStyle={{ fontSize: 15 }} />
        )}
      </View>
    </Card>
  );
}

function OrdersList() {
  const [limit, setLimit] = useState(15);
  const query = useQuery(() => groceryUser.get("/orders", { limit }), [limit], { every: 30000, orders: true });
  const { busy, reorder } = useReorder();
  return (
    <Loaded
      query={query}
      skeleton={
        <View style={{ gap: 16, paddingHorizontal: 16 }}>
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} style={{ height: 176 }} />
          ))}
        </View>
      }
    >
      {({ items, total }) =>
        items.length ? (
          <FlatList
            data={items}
            keyExtractor={(o) => o._id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 16 }}
            renderItem={({ item }) => <OrderCard order={item} busy={busy === item._id} onReorder={reorder} />}
            ListFooterComponent={
              total > items.length && limit < 100 ? (
                <View style={{ alignItems: "center", marginTop: 4 }}>
                  <GButton tone="line" title="Show more" busy={query.loading} onPress={() => setLimit(limit + 15)} />
                </View>
              ) : null
            }
          />
        ) : (
          <Empty icon={ShoppingBag} title="No grocery orders yet" text="Your orders will show up here.">
            <GButton title="Start shopping" onPress={() => router.navigate("/grocery")} />
          </Empty>
        )
      }
    </Loaded>
  );
}

export default function GroceryOrdersScreen() {
  const { isAuthenticated } = useAuth();
  return (
    <GroceryScreen
      title="Your grocery orders"
      back="/grocery"
      scroll={false}
      action={<RoundButton icon={LifeBuoy} label="Help" onPress={() => (isAuthenticated ? router.push("/grocery/help") : router.push({ pathname: "/login", params: { from: "/grocery/orders" } }))} />}
    >
      <ServiceSwitch side="grocery" foodPath="/orders" groceryPath="/grocery/orders" style={{ marginHorizontal: 16, marginBottom: 16, maxWidth: 320, alignSelf: "flex-start", width: 240 }} />
      {isAuthenticated ? <OrdersList /> : <LoggedOut />}
    </GroceryScreen>
  );
}

function LoggedOut() {
  return (
    <Empty icon={ShoppingBag} title="Log in to see your orders" text="Your grocery orders will show up here.">
      <GButton title="Log in" onPress={() => router.push({ pathname: "/login", params: { from: "/grocery/orders" } })} />
    </Empty>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  status: { flexDirection: "row", alignItems: "center", gap: 2 },
  pictures: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  foot: { marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, paddingTop: 12 },
});
