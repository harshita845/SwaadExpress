// Grocery job pieces shared by the offer sheet, the job screen and the Orders tab
// (web Frontend/src/modules/Grocery/delivery/parts.jsx).
import {
  Banknote,
  CreditCard,
  MapPin,
  Navigation,
  Phone,
  ShoppingBasket,
  Store,
} from "lucide-react-native";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { gold, tw } from "../../theme/tokens";
import { p } from "../feed/palette";
import { isReturn, money } from "./store";

const mapLink = ({ lat, lng }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
const telLink = (phone) => {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  return /^\d{10}$/.test(digits) ? `tel:+91${digits}` : `tel:${digits}`;
};
const open = (url) => Linking.openURL(url).catch(() => {});

export function Tag({ job }) {
  return (
    <View style={styles.tag}>
      <ShoppingBasket size={12} color={gold[700]} />
      <Text style={styles.tagText}>
        {isReturn(job) ? "GROCERY RETURN" : "GROCERY"}
      </Text>
    </View>
  );
}

/** Pickup or drop: the shop or the customer, with directions and a call button. */
export function Stop({ job, side, active }) {
  const stop = job[side] || {};
  const isShop = (side === "pickup") !== isReturn(job);
  const Icon = isShop ? Store : MapPin;
  const name = stop.name || (isShop ? "Shop" : "Customer");
  return (
    <View style={[styles.stop, active ? styles.stopActive : null]}>
      <View style={styles.stopIcon}>
        <Icon size={16} color={gold[600]} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.stopLabel}>
          {side === "pickup" ? "PICK UP FROM" : "DELIVER TO"}{" "}
          {isShop ? "THE SHOP" : "THE CUSTOMER"}
        </Text>
        <Text style={styles.stopName} numberOfLines={1}>
          {name}
        </Text>
        {Boolean(stop.address) && (
          <Text style={styles.stopAddress}>{stop.address}</Text>
        )}
      </View>
      <View style={styles.stopActions}>
        {stop.lat != null && stop.lng != null && (
          <Pressable
            accessibilityLabel={`Directions to ${name}`}
            onPress={() => open(mapLink(stop))}
            style={[styles.round, { backgroundColor: tw.gray950 }]}
          >
            <Navigation size={16} color="#fff" />
          </Pressable>
        )}
        {Boolean(stop.phone) && (
          <Pressable
            accessibilityLabel={`Call ${name}`}
            onPress={() => open(telLink(stop.phone))}
            style={[styles.round, { backgroundColor: "#067647" }]}
          >
            <Phone size={16} color="#fff" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function CashStrip({ job }) {
  if (isReturn(job)) return null;
  const cod = Number(job.collectCash) > 0;
  const Icon = cod ? Banknote : CreditCard;
  const fg = cod ? p.amber900 : p.emerald900;
  return (
    <View
      style={[
        styles.cash,
        cod
          ? { borderColor: p.amber200, backgroundColor: p.amber50 }
          : { borderColor: p.emerald200, backgroundColor: p.emerald50 },
      ]}
    >
      <Icon size={16} color={fg} />
      <Text style={[styles.cashText, { color: fg }]}>
        {cod
          ? `Collect ${money(job.collectCash)} in cash`
          : "Already paid, collect nothing"}
      </Text>
    </View>
  );
}

export const itemCount = (job) => {
  const n = (job.items || []).length;
  return `${n} item${n === 1 ? "" : "s"}`;
};

export function JobInfo({ job }) {
  return (
    <View>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Tag job={job} />
          <Text style={styles.number}>{job.orderNumber}</Text>
          <Text style={styles.meta}>
            {[job.distanceKm > 0 && `${job.distanceKm} km`, itemCount(job)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        <View style={styles.earn}>
          <Text style={styles.earnValue}>{money(job.earning)}</Text>
          <Text style={styles.earnLabel}>You earn</Text>
        </View>
      </View>
      <View style={styles.stops}>
        <Stop job={job} side="pickup" />
        <Stop job={job} side="drop" />
      </View>
      <CashStrip job={job} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    borderRadius: 6,
    backgroundColor: gold[100],
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagText: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
    color: gold[700],
  },
  stop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tw.gray100,
    backgroundColor: tw.gray50,
    padding: 12,
  },
  stopActive: { borderColor: gold[400], backgroundColor: gold[50] },
  stopIcon: {
    marginTop: 2,
    height: 32,
    width: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: gold[100],
  },
  stopLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: gold[600],
  },
  stopName: { fontSize: 14, fontWeight: "700", color: tw.gray950 },
  stopAddress: { fontSize: 12, lineHeight: 19.5, color: tw.gray500 },
  stopActions: { gap: 8 },
  round: {
    height: 36,
    width: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  cash: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cashText: { fontSize: 12, fontWeight: "700" },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  number: { marginTop: 4, fontSize: 14, fontWeight: "900", color: tw.gray950 },
  meta: { fontSize: 12, fontWeight: "600", color: tw.gray500 },
  earn: { alignItems: "flex-end" },
  earnValue: { fontSize: 20, fontWeight: "900", color: "#067647" },
  earnLabel: { fontSize: 10, fontWeight: "600", color: tw.gray400 },
  stops: { marginTop: 12, gap: 8 },
});
