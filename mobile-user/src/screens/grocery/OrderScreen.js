// One grocery order: progress, codes, rider, return, items and bill (web: Grocery/user/pages/Order.jsx).
import { router, useLocalSearchParams } from "expo-router";
import { Bike, Check, CircleX, LifeBuoy, MapPin, Phone, RotateCcw, RotateCw, Star, Store } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native";
import Text from "../../components/ui/Text";
import { inputFont } from "../../components/ui/primitives";
import DeliveryTrackingMap from "../../components/orders/DeliveryTrackingMap";
import { groceryUser } from "../../api/grocery";
import { withProtected } from "../../navigation/Protected";
import Bill from "../../components/grocery/Bill";
import { GroceryScreen } from "../../components/grocery/frame";
import { formatDateTime, formatTime, isLive, money, ORDER_WORDS, PAYMENT, RETURN_WORDS, STEPS, statusColor } from "../../components/grocery/format";
import { useAction, useQuery } from "../../components/grocery/hooks";
import { openProduct } from "../../components/grocery/links";
import Photos from "../../components/grocery/Photos";
import { Card, GButton, GoldFill, INK, Loaded, Picture, Sheet, Stepper, usePalette } from "../../components/grocery/ui";
import { useReorder } from "./OrdersScreen";

const call = (phone) => Linking.openURL(`tel:${String(phone).replace(/[^\d+]/g, "")}`).catch(() => {});

function Box({ title, children, style }) {
  const p = usePalette();
  return (
    <Card style={[{ padding: 16 }, style]}>
      {title ? <Text style={{ marginBottom: 12, fontSize: 14, fontWeight: "800", color: p.text }}>{title}</Text> : null}
      {children}
    </Card>
  );
}

function Steps({ order }) {
  const p = usePalette();
  const at = Object.fromEntries(order.statusHistory.map((h) => [h.status, h.at]));
  const reached = STEPS.indexOf(order.status);
  return (
    <View>
      {STEPS.map((step, i) => {
        const done = i <= reached;
        return (
          <View key={step} style={styles.step} accessibilityState={{ selected: i === reached }}>
            <View style={{ alignItems: "center" }}>
              <View style={[styles.dot, done ? { borderWidth: 0, overflow: "hidden" } : { borderColor: p.isDark ? "#364153" : "#d1d5dc" }]}>
                {done ? <GoldFill radius={12} /> : null}
                {done ? <Check size={14} color={INK} strokeWidth={4} /> : null}
              </View>
              {i < STEPS.length - 1 ? <View style={[styles.line, { backgroundColor: i < reached ? "#B8902A" : p.isDark ? "#1e2939" : "#e5e7eb" }]} /> : null}
            </View>
            <View style={styles.stepText}>
              <Text style={{ fontSize: 14, fontWeight: done ? "700" : "400", color: done ? p.text : p.soft }}>{step === "placed" ? "Order placed" : ORDER_WORDS[step][0]}</Text>
              {at[step] && done ? <Text style={{ fontSize: 12, color: p.soft }}>{formatTime(at[step])}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Person({ icon: Icon, title, note, phone }) {
  const p = usePalette();
  return (
    <View style={styles.person}>
      <View style={[styles.personIcon, { backgroundColor: p.tintStrong }]}>
        <Icon size={20} color={p.gold} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: p.text }}>
          {title}
        </Text>
        {note ? (
          <Text numberOfLines={1} style={{ fontSize: 12, color: p.soft }}>
            {note}
          </Text>
        ) : null}
      </View>
      {phone ? (
        <Pressable onPress={() => call(phone)} accessibilityRole="button" accessibilityLabel={`Call ${title}`} style={styles.callButton}>
          <GoldFill radius={20} />
          <Phone size={16} color={INK} />
        </Pressable>
      ) : null}
    </View>
  );
}
const riderNote = (rider) => [rider.vehicleType, rider.vehicleNumber].filter(Boolean).join(" · ") || "Your rider";

function Code({ code, text }) {
  return (
    <View style={styles.code}>
      <GoldFill radius={16} />
      <Text style={{ fontSize: 12, fontWeight: "700", color: INK, textAlign: "center" }}>{text}</Text>
      <Text style={{ marginTop: 4, fontSize: 30, fontWeight: "800", letterSpacing: 10.5, color: INK, textAlign: "center" }} testID="otp">
        {code}
      </Text>
    </View>
  );
}

function Tracking({ order }) {
  const [lng, lat] = order.seller.location?.coordinates || [];
  const { rider } = order;
  return (
    <View style={{ height: 288, borderRadius: 16, overflow: "hidden" }}>
      <DeliveryTrackingMap
        orderId={order._id}
        orderTrackingIds={[order._id]}
        restaurantCoords={{ lat, lng }}
        customerCoords={{ lat: order.address.lat, lng: order.address.lng }}
        order={{ status: order.status, restaurantLogo: order.seller.logo, deliveryState: rider?.lat ? { currentLocation: { lat: rider.lat, lng: rider.lng } } : null }}
      />
    </View>
  );
}

function Pick({ on, onPress, children }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={[styles.pick, { borderColor: on ? "#B8902A" : p.border, backgroundColor: on ? p.tint : "transparent" }]}
    >
      <Text style={{ fontSize: 14, fontWeight: "600", color: p.text }}>{children}</Text>
    </Pressable>
  );
}

const REASONS = ["Ordered by mistake", "Want to change something", "It takes too long", "Other"];
function CancelSheet({ order, onDone, onClose }) {
  const p = usePalette();
  const [reason, setReason] = useState(REASONS[0]);
  const { busy, run } = useAction();
  const cancel = async () => {
    const next = await run(() => groceryUser.post(`/orders/${order._id}/cancel`, { reason }), { done: "Order cancelled" });
    if (next) onDone(next);
  };
  return (
    <Sheet title="Cancel this order?" onClose={onClose} footer={<GButton tone="danger" title="Cancel order" busy={Boolean(busy)} onPress={cancel} />}>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel="Reason">
        {REASONS.map((r) => (
          <Pick key={r} on={r === reason} onPress={() => setReason(r)}>
            {r}
          </Pick>
        ))}
      </View>
      {order.payment.method !== "cod" ? <Text style={{ marginTop: 16, fontSize: 12, color: p.soft }}>The money goes to your SwaadExpress wallet right away.</Text> : null}
    </Sheet>
  );
}

function Field({ label, value, onChange, maxLength, placeholder, rows = 3 }) {
  const p = usePalette();
  return (
    <View>
      {label ? <Text style={{ fontSize: 14, fontWeight: "700", color: p.text, marginBottom: 8 }}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor="#99a1af"
        accessibilityLabel={label || placeholder}
        multiline
        textAlignVertical="top"
        style={[styles.input, inputFont, { minHeight: rows * 22 + 24, borderColor: p.border, backgroundColor: p.input, color: p.text }]}
      />
    </View>
  );
}

function ReturnSheet({ order, onDone, onClose }) {
  const p = usePalette();
  const [counts, setCounts] = useState({});
  const [reason, setReason] = useState("");
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const { busy, run } = useAction();
  const items = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));
  const send = async () => {
    const next = await run(() => groceryUser.post(`/orders/${order._id}/return`, { items, reason: reason.trim(), images }), { done: "Return requested" });
    if (next) onDone(next);
  };
  return (
    <Sheet
      title="Return items"
      onClose={onClose}
      footer={<GButton title="Request return" busy={Boolean(busy)} disabled={!items.length || !reason.trim() || uploading} onPress={send} />}
    >
      <View style={{ gap: 12 }}>
        {order.items.map((item) => (
          <View key={item._id} style={styles.returnRow}>
            <Picture src={item.image} style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: "#ffffff" }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: p.text }}>
                {item.name}
              </Text>
              <Text style={{ fontSize: 12, color: p.soft }}>{item.isReturnable ? `You bought ${item.quantity}` : "Cannot be returned"}</Text>
            </View>
            {item.isReturnable ? <Stepper label={item.name} quantity={counts[item._id]} max={item.quantity} onChange={(n) => setCounts({ ...counts, [item._id]: n })} /> : null}
          </View>
        ))}
      </View>
      <View style={{ marginTop: 20 }}>
        <Field label="What is wrong?" value={reason} onChange={setReason} maxLength={500} />
      </View>
      <Text style={{ marginTop: 16, marginBottom: 8, fontSize: 14, fontWeight: "700", color: p.text }}>Photos</Text>
      <Photos value={images} onChange={setImages} onBusy={setUploading} />
      <Text style={{ marginTop: 16, fontSize: 12, color: p.soft }}>A rider collects the items. The refund goes to your wallet once the shop has checked them.</Text>
    </Sheet>
  );
}

function ReviewSheet({ order, item, onDone, onClose }) {
  const p = usePalette();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const { busy, run } = useAction();
  const send = async () => {
    const ok = await run(() => groceryUser.post("/reviews", { orderId: order._id, productId: item.productId, rating, comment: comment.trim(), images }), {
      done: "Thank you for your review",
    });
    if (ok) onDone();
  };
  return (
    <Sheet title={`Review ${item.name}`} onClose={onClose} footer={<GButton title="Send review" busy={Boolean(busy)} disabled={!rating || uploading} onPress={send} />}>
      <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)} accessibilityRole="radio" accessibilityState={{ checked: n === rating }} accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`} hitSlop={4}>
            <Star size={36} color={n <= rating ? "#D4AF37" : p.isDark ? "#4a5565" : "#d1d5dc"} fill={n <= rating ? "#D4AF37" : "transparent"} />
          </Pressable>
        ))}
      </View>
      <View style={{ marginTop: 20, marginBottom: 16 }}>
        <Field value={comment} onChange={setComment} maxLength={1000} placeholder="Tell others about it (optional)" />
      </View>
      <Photos value={images} onChange={setImages} onBusy={setUploading} />
    </Sheet>
  );
}

function Details({ order, setOrder, reload }) {
  const p = usePalette();
  const [sheet, setSheet] = useState(null);
  const { busy, reorder } = useReorder();
  const close = () => setSheet(null);
  const finish = (next) => {
    setOrder(next);
    close();
  };
  const [words, note] = ORDER_WORDS[order.status];
  const cancelled = order.status === "cancelled";
  const ret = order.return;
  // Like quick-commerce apps: the map shows the shop and home from the moment the order is placed;
  // the rider joins it once one accepts.
  const mapOn = isLive(order.status) && order.status !== "payment_pending" && order.seller.location?.coordinates?.length === 2 && Number.isFinite(Number(order.address?.lat));

  return (
    <View style={{ gap: 16 }}>
      <Box>
        <Text style={{ fontSize: 20, fontWeight: "800", color: statusColor(order.status, p.isDark) }}>{words}</Text>
        <Text style={{ fontSize: 14, color: p.soft }}>
          {cancelled ? order.cancelReason || "This order was cancelled." : note}
          {isLive(order.status) && order.etaLabel ? ` Usually in ${order.etaLabel}.` : ""}
        </Text>
        {order.refundedAmount > 0 ? <Text style={{ marginTop: 8, fontSize: 14, fontWeight: "600", color: p.green }}>{money(order.refundedAmount)} was added to your wallet.</Text> : null}
        {!cancelled && order.status !== "payment_pending" ? (
          <View style={{ marginTop: 20 }}>
            <Steps order={order} />
          </View>
        ) : null}
      </Box>
      {order.deliveryOtp ? <Code code={order.deliveryOtp} text="Give this code to the rider when you get your order" /> : null}
      {mapOn ? <Tracking order={order} /> : null}
      {order.rider ? (
        <Box>
          <Person icon={Bike} title={order.rider.name || "Your rider"} note={riderNote(order.rider)} phone={order.rider.phone} />
        </Box>
      ) : null}
      {ret ? (
        <Box title="Return">
          <Text style={{ fontSize: 14, fontWeight: "600", color: p.text }}>{RETURN_WORDS[ret.status]}</Text>
          {ret.note ? <Text style={{ marginTop: 4, fontSize: 14, color: p.soft }}>{ret.note}</Text> : null}
          <Text style={{ marginTop: 4, fontSize: 12, color: p.soft }}>Refund: {money(ret.refundAmount)}</Text>
          {ret.otp ? (
            <View style={{ marginTop: 16 }}>
              <Code code={ret.otp} text="Give this code to the rider when they collect the items" />
            </View>
          ) : null}
          {ret.rider ? (
            <View style={{ marginTop: 16 }}>
              <Person icon={Bike} title={ret.rider.name || "Rider"} note={riderNote(ret.rider)} phone={ret.rider.phone} />
            </View>
          ) : null}
        </Box>
      ) : null}
      <Box title={`${order.items.length} item${order.items.length > 1 ? "s" : ""}`}>
        {order.items.map((item, i) => (
          <View
            key={item._id}
            style={[styles.item, i > 0 && { borderTopWidth: 1, borderTopColor: p.divider }, i === 0 && { paddingTop: 0 }, i === order.items.length - 1 && { paddingBottom: 0 }]}
          >
            <Pressable onPress={() => openProduct(item.productId)} accessibilityRole="button" accessibilityLabel={item.name}>
              <Picture src={item.image} style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: "#ffffff" }} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: "600", color: p.text }}>
                {item.name}
              </Text>
              <Text style={{ fontSize: 12, lineHeight: 20, color: p.soft }}>{[item.variantName, `${item.quantity} × ${money(item.price)}`].filter(Boolean).join(" · ")}</Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>{money(item.lineTotal)}</Text>
              {item.canReview ? (
                <Pressable onPress={() => setSheet({ type: "review", item })} hitSlop={6} accessibilityRole="button">
                  <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold }}>Write a review</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}
      </Box>
      <Box>
        <Person icon={Store} title={order.seller.shopName} note="Shop" phone={isLive(order.status) ? order.seller.phone : ""} />
      </Box>
      <Box title={order.status === "delivered" ? "Delivered to" : "Deliver to"}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <MapPin size={20} color={p.gold} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>{order.address.label}</Text>
            <Text style={{ fontSize: 12, color: p.soft }}>{[order.address.line, order.address.landmark, order.address.city, order.address.pincode].filter(Boolean).join(", ")}</Text>
          </View>
        </View>
      </Box>
      <Box title="Bill">
        <Bill totals={order.pricing} paidLabel={order.payment.method === "cod" ? (order.status === "delivered" ? "Paid in cash" : "Pay the rider") : "Paid"} />
        <Text style={{ marginTop: 12, fontSize: 12, color: p.soft }}>
          {PAYMENT[order.payment.method]} · {formatDateTime(order.createdAt)}
        </Text>
      </Box>
      <View style={{ gap: 10 }}>
        {order.canCancel ? <GButton tone="danger" icon={CircleX} title="Cancel order" onPress={() => setSheet({ type: "cancel" })} /> : null}
        {order.canReturn ? <GButton tone="line" icon={RotateCcw} title="Return items" onPress={() => setSheet({ type: "return" })} /> : null}
        {order.canReturn ? <Text style={{ textAlign: "center", fontSize: 12, color: p.soft }}>You can return until {formatDateTime(order.returnWindowEndsAt)}</Text> : null}
        {!isLive(order.status) ? <GButton icon={RotateCw} title="Order again" busy={Boolean(busy)} onPress={() => reorder(order)} /> : null}
        <GButton
          tone="quiet"
          icon={LifeBuoy}
          title="Get help"
          onPress={() => router.push({ pathname: "/grocery/help", params: { orderId: order._id, number: order.orderNumber } })}
        />
      </View>
      {sheet?.type === "cancel" ? <CancelSheet order={order} onDone={finish} onClose={close} /> : null}
      {sheet?.type === "return" ? <ReturnSheet order={order} onDone={finish} onClose={close} /> : null}
      {sheet?.type === "review" ? (
        <ReviewSheet
          order={order}
          item={sheet.item}
          onDone={() => {
            reload();
            close();
          }}
          onClose={close}
        />
      ) : null}
    </View>
  );
}

function GroceryOrderScreen() {
  const { id } = useLocalSearchParams();
  const query = useQuery(() => groceryUser.get(`/orders/${id}`), [id], { every: 20000, orders: true });
  return (
    <GroceryScreen title="Order" subtitle={query.data?.orderNumber} back="/grocery/orders">
      <Loaded query={query}>{(order) => <Details order={order} setOrder={query.setData} reload={query.reload} />}</Loaded>
    </GroceryScreen>
  );
}

export default withProtected(GroceryOrderScreen);

const styles = StyleSheet.create({
  step: { flexDirection: "row", gap: 12 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  line: { width: 2, flex: 1, minHeight: 20 },
  stepText: { flex: 1, flexDirection: "row", justifyContent: "space-between", gap: 12, paddingBottom: 16 },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  personIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  callButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  code: { borderRadius: 16, padding: 16, overflow: "hidden" },
  pick: { borderRadius: 12, borderWidth: 1, padding: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14 },
  returnRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  stars: { flexDirection: "row", justifyContent: "center", gap: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
});
