// The bill of a cart or an order (web: Grocery/user/Bill.jsx). `totals` uses the server's field names.
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { money } from "./format";
import { usePalette } from "./ui";

export default function Bill({ totals, paidLabel = "To pay" }) {
  const p = usePalette();
  const rows = [
    ["Items", totals.subtotal, totals.mrpTotal > totals.subtotal && totals.mrpTotal],
    ["Coupon", -totals.couponDiscount],
    ["Delivery", totals.deliveryFee, false, true],
    ["Handling", totals.handlingFee],
    ["Platform fee", totals.platformFee],
    ["Rider tip", totals.tip],
    ["Paid from wallet", -totals.walletPaid],
  ].filter(([, value, , always]) => always || value);
  return (
    <View style={{ gap: 6 }}>
      {rows.map(([label, value, was]) => (
        <View key={label} style={styles.row}>
          <Text style={{ fontSize: 13, color: p.body }}>{label}</Text>
          <Text style={{ fontSize: 13, color: value < 0 ? p.green : p.body, fontVariant: ["tabular-nums"] }}>
            {was ? <Text style={{ fontSize: 12, color: "#99a1af", textDecorationLine: "line-through" }}>{`${money(was)}  `}</Text> : null}
            {label === "Delivery" && !value ? "Free" : money(value)}
          </Text>
        </View>
      ))}
      <View style={[styles.row, styles.total, { borderTopColor: p.isDark ? "#3A3120" : "#DCCFAF" }]}>
        <Text style={{ fontSize: 15, fontWeight: "800", color: p.text }}>{paidLabel}</Text>
        <Text style={{ fontSize: 15, fontWeight: "800", color: p.text, fontVariant: ["tabular-nums"] }}>{money(totals.payable)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", gap: 16 },
  total: { borderTopWidth: 1, borderStyle: "dashed", paddingTop: 10, marginTop: 2 },
});
