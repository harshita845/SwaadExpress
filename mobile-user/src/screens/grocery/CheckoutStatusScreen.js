// Shown after checkout (web: Grocery/user/pages/CheckoutStatus.jsx). An order the shop turns down says so
// here, instead of still being on its way.
import { router, useLocalSearchParams } from "expo-router";
import { Check, CircleAlert, Loader2, Wallet, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import Screen from "../../components/ui/Screen";
import Text from "../../components/ui/Text";
import { groceryUser } from "../../api/grocery";
import { isLive, money, ORDER_WORDS, statusColor } from "../../components/grocery/format";
import { useQuery } from "../../components/grocery/hooks";
import { openOrder } from "../../components/grocery/links";
import { useStore } from "../../components/grocery/store";
import { Card, Empty, GButton, GoldFill, INK, Loaded, usePalette } from "../../components/grocery/ui";

/** While a payment is being confirmed the screen asks every 3 seconds, then only until the order has ended. */
const askAgain = (data) => (!data || data.paymentStatus === "created" ? 3000 : data.orders.some((o) => isLive(o.status)) ? 20000 : 0);

function Placed({ data, settings }) {
  const p = usePalette();
  const [scale] = useState(() => new Animated.Value(0));
  const { orders, total, walletPaid, payable, paymentMethod } = data;
  const ended = orders.length > 0 && orders.every((o) => !isLive(o.status)) ? orders[0].status : "";
  const cancelled = ended === "cancelled";
  const refunded = orders.reduce((sum, o) => sum + (o.refundedAmount || 0), 0);
  useEffect(() => {
    scale.setValue(0);
    Animated.spring(scale, { toValue: 1, stiffness: 220, damping: 15, useNativeDriver: true }).start();
  }, [scale, cancelled]);
  return (
    <View style={styles.placed}>
      <Animated.View style={[styles.tick, { transform: [{ scale }] }]}>
        {cancelled ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(220,38,38,0.1)" }]} /> : <GoldFill radius={48} />}
        {cancelled ? <X size={48} color={statusColor("cancelled", p.isDark)} strokeWidth={3} /> : <Check size={48} color={INK} strokeWidth={3} />}
      </Animated.View>
      <Text style={{ marginTop: 24, fontSize: 24, fontWeight: "800", color: p.text }}>{cancelled ? "Order cancelled" : ended ? "Order delivered" : "Order placed"}</Text>
      {ended ? (
        <Text style={{ marginTop: 4, fontSize: 14, color: p.soft, textAlign: "center" }}>{cancelled ? orders[0].cancelReason || "This order was cancelled." : ORDER_WORDS[ended][1]}</Text>
      ) : (
        <Text style={{ marginTop: 4, fontSize: 14, color: p.soft, textAlign: "center" }}>
          {settings?.etaLabel ? `It should reach you in about ${settings.etaLabel}.` : "The shop has your order."}{" "}
          {paymentMethod === "cod"
            ? `Please keep ${money(payable)} ready.`
            : `${money(total)} paid${walletPaid > 0 && payable > 0 ? `, ${money(walletPaid)} of it from your wallet` : ""}.`}
        </Text>
      )}
      {refunded > 0 ? <Text style={{ marginTop: 8, fontSize: 14, fontWeight: "600", color: p.green, textAlign: "center" }}>{money(refunded)} was added to your wallet.</Text> : null}
      <View style={{ marginTop: 24, width: "100%", gap: 12 }}>
        {orders.map((o) => (
          <Pressable key={o._id} onPress={() => openOrder(o._id)} accessibilityRole="button" accessibilityLabel={`${isLive(o.status) ? "Track" : "Open"} ${o.orderNumber}`}>
            <Card style={styles.order}>
              <View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>{o.orderNumber}</Text>
                <Text style={{ fontSize: 12, color: p.soft }}>{money(o.pricing.total)}</Text>
              </View>
              <Text style={{ fontSize: 14, fontWeight: "700", color: isLive(o.status) ? p.gold : statusColor(o.status, p.isDark) }}>{isLive(o.status) ? "Track" : ORDER_WORDS[o.status][0]}</Text>
            </Card>
          </Pressable>
        ))}
      </View>
      <GButton tone="line" title="Continue shopping" style={{ marginTop: 24 }} onPress={() => router.navigate("/grocery")} />
    </View>
  );
}

export default function GroceryCheckoutStatusScreen() {
  const p = usePalette();
  const { id } = useLocalSearchParams();
  const { reloadCart, settings } = useStore();
  const query = useQuery(() => groceryUser.get(`/checkout/${id}`), [id], { every: askAgain, orders: true });
  const status = query.data?.paymentStatus || "";
  const done = status === "paid" || status === "not_required";
  const reloaded = useRef(false);
  useEffect(() => {
    if (done && !reloaded.current) {
      reloaded.current = true;
      reloadCart();
    }
  }, [done, reloadCart]);

  const toCart = () => router.replace("/grocery/cart");
  return (
    <Screen background={p.page}>
      <Loaded query={query}>
        {(data) => {
          if (status === "created") return <Empty icon={Loader2} title="Confirming your payment" text="This usually takes a few seconds. Please keep this screen open." />;
          if (status === "late_refunded") {
            return (
              <Empty icon={Wallet} title="The money is in your wallet" text={`Your payment of ${money(data.payable)} arrived after the order had expired, so we added it to your SwaadExpress wallet.`}>
                <GButton title="Back to cart" onPress={toCart} />
              </Empty>
            );
          }
          if (!done) {
            return (
              <Empty icon={CircleAlert} title="The payment was not completed" text="No order was placed and your cart is still here. If money left your account, it will be added to your wallet.">
                <GButton title="Back to cart" onPress={toCart} />
              </Empty>
            );
          }
          return <Placed data={data} settings={settings} />;
        }}
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  placed: { alignItems: "center", paddingHorizontal: 16, paddingVertical: 48 },
  tick: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  order: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16 },
});
