// Cart and checkout (web: Grocery/user/pages/Cart.jsx). One payment can cover orders from several shops.
import { router } from "expo-router";
import { Banknote, Check, CreditCard, MapPin, Plus, Store, Tag, TriangleAlert, Wallet, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import Text from "../../components/ui/Text";
import { inputFont } from "../../components/ui/primitives";
import { toast } from "../../components/ui/Toast";
import { groceryUser } from "../../api/grocery";
import { useProfile } from "../../context/ProfileContext";
import { useAppLocation } from "../../context/LocationContext";
import { isPaymentCancelled, openRazorpayCheckout } from "../../lib/razorpay";
import { store } from "../../storage";
import Bill from "../../components/grocery/Bill";
import { GroceryScreen } from "../../components/grocery/frame";
import { formatDate, money, offerText } from "../../components/grocery/format";
import { useAction, useQuery } from "../../components/grocery/hooks";
import { useStore } from "../../components/grocery/store";
import { Card, Choice, Empty, GButton, GoldFill, INK, Loaded, Picture, Price, Sheet, Stepper, usePalette } from "../../components/grocery/ui";

const TIPS = [10, 20, 30, 50];
const PAY_KEY = "grocery_pay";
const ADDR_KEY = "grocery_addr";

/* Saved addresses come from the food app; these turn one into what grocery checkout needs. */
const addressId = (address) => address?.id || address?._id || "";
function pointOf(address) {
  const [lng, lat] = address?.location?.coordinates || [];
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (lat || lng) ? { lat: Number(lat), lng: Number(lng) } : null;
}
function fromEffectiveLocation(loc) {
  const lat = Number(loc?.latitude);
  const lng = Number(loc?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (!lat && !lng)) return null;
  const label = String(loc?.label || loc?.area || loc?.mainTitle || "Current location").trim().slice(0, 30);
  const line = String(loc?.formattedAddress || loc?.address || [loc?.additionalDetails, loc?.street, loc?.area, loc?.city].filter(Boolean).join(", ") || "Pinned location").trim().slice(0, 500);
  return {
    id: "__current__",
    label,
    street: line,
    additionalDetails: "",
    city: String(loc?.city || "").trim().slice(0, 80),
    zipCode: String(loc?.pincode || loc?.zipCode || loc?.postalCode || "").trim().slice(0, 10),
    phone: String(loc?.phone || "").trim().slice(0, 20),
    location: { type: "Point", coordinates: [lng, lat] },
  };
}
const sameSpot = (a, b) => Boolean(a && b && Math.abs(a.lat - b.lat) < 0.0025 && Math.abs(a.lng - b.lng) < 0.0025);
const addressText = (address) => [address?.additionalDetails, address?.street, address?.city, address?.zipCode].filter(Boolean).join(", ");
const toDelivery = (address, profile) => ({
  ...pointOf(address),
  label: address.label || "Home",
  name: profile?.name || "",
  phone: address.phone || profile?.phone || "",
  line: [address.additionalDetails, address.street].filter(Boolean).join(", ") || address.city || "Pinned location",
  city: address.city || "",
  pincode: address.zipCode || "",
});
/** One key per attempt: tapping Pay twice, or a retry after a lost connection, makes one order. */
const newKey = () => `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
const addAddress = () => router.push({ pathname: "/address-selector", params: { backTo: "/grocery/cart" } });

function Box({ title, icon: Icon, action, children, style }) {
  const p = usePalette();
  return (
    <Card style={[{ padding: 12 }, style]}>
      {title ? (
        <View style={styles.boxHead}>
          <View style={styles.boxTitle}>
            {Icon ? <Icon size={16} color={p.gold} /> : null}
            <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>{title}</Text>
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

function LinkButton({ title, onPress }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold }}>{title}</Text>
    </Pressable>
  );
}

function Row({ item, problem, first, last }) {
  const p = usePalette();
  const { quantities, setQuantity } = useStore();
  const quantity = quantities[item.variantId] ?? 0;
  const set = (n) => setQuantity(item.productId, item.variantId, n);
  if (!quantity) return null;
  return (
    <View style={[styles.row, first ? { paddingTop: 0 } : { borderTopWidth: 1, borderTopColor: p.divider }, last && { paddingBottom: 0 }]}>
      <Picture src={item.image} style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: "#ffffff" }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ fontSize: 13, fontWeight: "600", lineHeight: 18, color: p.text }}>
          {item.name}
        </Text>
        {item.variantName ? <Text style={{ fontSize: 12, color: p.soft }}>{item.variantName}</Text> : null}
        {problem ? (
          <Text style={{ marginTop: 2, fontSize: 12, fontWeight: "600", color: p.red }}>{problem.charAt(0).toUpperCase() + problem.slice(1)}</Text>
        ) : (
          <Price price={item.price} mrp={item.mrp} />
        )}
      </View>
      <View style={styles.rowEnd}>
        {problem && !item.maxQuantity ? <LinkButton title="Remove" onPress={() => set(0)} /> : <Stepper compact label={item.name} quantity={quantity} max={item.maxQuantity} onChange={set} />}
        {!problem ? <Text style={{ fontSize: 13, fontWeight: "700", color: p.text, fontVariant: ["tabular-nums"] }}>{money(item.lineTotal)}</Text> : null}
        {problem && item.maxQuantity > 0 && item.maxQuantity < quantity ? <LinkButton title={`Take ${item.maxQuantity}`} onPress={() => set(item.maxQuantity)} /> : null}
      </View>
    </View>
  );
}

function AddressSheet({ addresses, selected, onPick, onClose }) {
  const p = usePalette();
  return (
    <Sheet title="Deliver to" onClose={onClose}>
      <View style={{ gap: 12 }}>
        {addresses.map((a) => {
          const id = addressId(a);
          const on = id === selected;
          return (
            <Pressable key={id} onPress={() => onPick(id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
              <Card style={[styles.addressRow, on && { borderColor: "#D4AF37" }]}>
                <MapPin size={20} color={p.gold} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>{a.label}</Text>
                  <Text style={{ fontSize: 12, color: p.soft }}>{addressText(a)}</Text>
                </View>
                {on ? <Check size={20} color={p.gold} /> : null}
              </Card>
            </Pressable>
          );
        })}
      </View>
      <GButton
        tone="line"
        icon={Plus}
        title="Add a new address"
        style={{ marginTop: 16 }}
        onPress={() => {
          onClose();
          addAddress();
        }}
      />
    </Sheet>
  );
}

const couponStub = (c) => (c.type === "free_delivery" ? ["FREE", "DELIVERY"] : c.type === "percent" ? [`${c.value}%`, "OFF"] : [money(c.value), "OFF"]);

function CouponSheet({ onPick, onClose }) {
  const p = usePalette();
  const [code, setCode] = useState("");
  const query = useQuery(() => groceryUser.get("/coupons"));
  const apply = () => {
    if (code.trim()) onPick(code.trim().toUpperCase());
  };
  return (
    <Sheet title="Coupons" onClose={onClose}>
      <View style={styles.codeRow}>
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder="Enter a coupon code"
          placeholderTextColor="#99a1af"
          autoCapitalize="characters"
          maxLength={30}
          accessibilityLabel="Coupon code"
          onSubmitEditing={apply}
          style={[styles.input, inputFont, { flex: 1, borderColor: p.border, backgroundColor: p.input, color: p.text }]}
        />
        <GButton title="Apply" disabled={!code.trim()} onPress={apply} style={{ paddingVertical: 10 }} />
      </View>
      <Loaded query={query}>
        {(coupons) =>
          coupons.length ? (
            <View style={{ gap: 10 }}>
              {coupons.map((c) => {
                const [top, bottom] = couponStub(c);
                return (
                  <Pressable key={c.code} onPress={() => onPick(c.code)} accessibilityRole="button" style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
                    <Card style={styles.couponTicket}>
                      <View pointerEvents="none" style={[styles.couponNotch, { top: -8, backgroundColor: p.card, borderColor: p.border }]} />
                      <View pointerEvents="none" style={[styles.couponNotch, { bottom: -8, backgroundColor: p.card, borderColor: p.border }]} />
                      <View style={styles.couponStub}>
                        <GoldFill />
                        <Text style={{ fontSize: 14, fontWeight: "900", color: INK, lineHeight: 16 }}>{top}</Text>
                        <Text style={{ marginTop: 2, fontSize: 9, fontWeight: "800", letterSpacing: 0.9, color: INK, opacity: 0.8 }}>{bottom}</Text>
                      </View>
                      <View style={[styles.couponTicketBody, { borderLeftColor: p.isDark ? "#3A3222" : "#E6D6A6" }]}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "800", color: p.text }}>{c.title || offerText(c)}</Text>
                          <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 15, color: p.soft }}>
                            {[c.title && offerText(c), c.minOrder > 0 && `on orders above ${money(c.minOrder)}`, `until ${formatDate(c.endsAt)}`].filter(Boolean).join(", ")}
                          </Text>
                          <View style={[styles.couponCodePill, { backgroundColor: p.tint }]}>
                            <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1, color: p.gold }}>{c.code}</Text>
                          </View>
                        </View>
                        <View style={[styles.couponApplyPill, { backgroundColor: p.tintStrong }]}>
                          <Text style={{ fontSize: 12, fontWeight: "800", color: p.gold }}>Apply</Text>
                        </View>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={{ paddingVertical: 24, textAlign: "center", fontSize: 14, color: p.soft }}>No coupons right now.</Text>
          )
        }
      </Loaded>
    </Sheet>
  );
}

export default function GroceryCartScreen() {
  const p = usePalette();
  const { settings, cart, reloadCart, savingCart, itemCount, quantities, coupon: couponCode, setCoupon: setCouponCode } = useStore();
  const { addresses = [], userProfile } = useProfile();
  const { effectiveLocation, setSavedLocation } = useAppLocation();
  const { busy, run } = useAction();

  const [chosenId, setChosenId] = useState("");
  const [sheet, setSheet] = useState("");
  const [tip, setTip] = useState(0);
  const [useWallet, setUseWallet] = useState(false);
  const [method, setMethod] = useState("");
  const [instructions, setInstructions] = useState("");
  useEffect(() => {
    store.get(PAY_KEY, "").then((saved) => setMethod((now) => now || saved || ""));
    store.get(ADDR_KEY, "").then((saved) => setChosenId((now) => now || saved || ""));
  }, []);

  useEffect(() => {
    reloadCart();
  }, [reloadCart]);

  const usable = addresses.filter(pointOf);
  const activeLoc = fromEffectiveLocation(effectiveLocation);
  const activePoint = pointOf(activeLoc);
  const matchedSaved = activePoint ? usable.find((a) => sameSpot(pointOf(a), activePoint)) : null;
  const pickedSaved = chosenId ? usable.find((a) => addressId(a) === chosenId) : null;
  const address =
    pickedSaved && (!activePoint || sameSpot(pointOf(pickedSaved), activePoint))
      ? pickedSaved
      : matchedSaved || activeLoc || pickedSaved || usable.find((a) => a.isDefault) || usable[0] || null;
  const point = pointOf(address);

  const selectAddress = (id) => {
    setChosenId(id);
    store.set(ADDR_KEY, id);
    const found = usable.find((a) => addressId(a) === id);
    const pt = pointOf(found);
    if (found && pt && setSavedLocation) {
      const line = addressText(found);
      setSavedLocation({
        latitude: pt.lat,
        longitude: pt.lng,
        address: line,
        formattedAddress: line,
        city: found.city || "",
        state: found.state || "",
        pincode: found.zipCode || "",
        area: found.label || found.city || "Saved address",
        mainTitle: found.label || found.city || "Saved address",
      });
    }
    closeSheet();
  };
  const contents = JSON.stringify(
    (cart?.shops || [])
      .flatMap((s) => s.items)
      .concat(cart?.issues || [])
      .map((i) => [i.variantId, i.quantity]),
  );

  const quoteQuery = useQuery(
    () => (contents === "[]" ? Promise.resolve(null) : groceryUser.post("/cart/quote", { address: point, couponCode, tip, useWallet })),
    [contents, point?.lat, point?.lng, couponCode, tip, useWallet],
  );
  const quote = quoteQuery.data;
  const fresh = quote && !quoteQuery.loading && !savingCart;

  useEffect(() => {
    if (!quote?.couponError) return;
    toast.error(quote.couponError);
    setCouponCode("");
  }, [quote?.couponError, setCouponCode]);

  const payable = quote?.totals.payable ?? 0;
  const covered = useWallet && payable === 0 && quote?.totals.total > 0;
  const codTooBig = settings?.maxCodOrder > 0 && payable > settings.maxCodOrder;
  const options = [
    settings?.onlineEnabled && { key: "online", icon: CreditCard, title: "Pay online", note: "UPI, cards and net banking" },
    settings?.codEnabled && { key: "cod", icon: Banknote, title: "Cash on delivery", note: codTooBig ? `Available up to ${money(settings.maxCodOrder)}` : "Pay the rider in cash", disabled: codTooBig },
  ].filter(Boolean);
  const picked = options.find((o) => o.key === method && !o.disabled)?.key || options.find((o) => !o.disabled)?.key || "";
  const choose = (key) => {
    setMethod(key);
    store.set(PAY_KEY, key);
  };

  const attempt = useRef("");
  const pay = () =>
    run(async () => {
      attempt.current ||= newKey();
      let checkout;
      try {
        checkout = await groceryUser.post("/checkout", {
          idempotencyKey: attempt.current,
          address: toDelivery(address, userProfile),
          paymentMethod: covered ? "wallet" : picked,
          useWallet,
          couponCode: quote.coupon ? couponCode : "",
          tip,
          instructions,
          expectedTotal: quote.totals.total,
        });
      } catch (err) {
        // No answer at all means the order may exist: the same key is used again to find out.
        if (err.status) attempt.current = "";
        quoteQuery.reload();
        throw err;
      }
      attempt.current = "";
      const statusPage = `/grocery/checkout/${checkout.checkoutId}`;
      if (!checkout.razorpay) {
        setCouponCode("");
        router.replace(statusPage);
        return;
      }

      const rp = checkout.razorpay;
      let payment = null;
      try {
        const done = await openRazorpayCheckout({
          razorpay: rp,
          name: rp.name,
          description: `Grocery order ${checkout.orders.map((o) => o.orderNumber).join(", ")}`.slice(0, 250),
          prefill: rp.prefill,
        });
        payment = { paymentId: done.razorpayPaymentId, signature: done.razorpaySignature };
      } catch (err) {
        if (!isPaymentCancelled(err)) {
          await groceryUser.post(`/checkout/${checkout.checkoutId}/abandon`).catch(() => {});
          quoteQuery.reload();
          throw err;
        }
      }
      if (payment) {
        setCouponCode("");
        // If this fails the status screen keeps asking the server, which checks with the bank.
        await groceryUser.post(`/checkout/${checkout.checkoutId}/confirm`, payment).catch(() => {});
        router.replace(statusPage);
        return;
      }
      const left = await groceryUser.post(`/checkout/${checkout.checkoutId}/abandon`).catch(() => null);
      if (left?.paymentStatus === "paid") {
        router.replace(statusPage);
        return;
      }
      quoteQuery.reload();
      throw new Error("The payment was not completed. Your cart is still here.");
    });

  const closeSheet = () => setSheet("");

  if (cart && !itemCount) {
    return (
      <GroceryScreen title="Cart" back="/grocery">
        <Empty title="Your cart is empty" text="Add something from the shops near you.">
          <GButton title="Start shopping" onPress={() => router.navigate("/grocery")} />
        </Empty>
      </GroceryScreen>
    );
  }

  const hasQty = (item) => (quantities[item.variantId] ?? 0) > 0;

  const data = quote;
  const footer = data ? (
    <View style={[styles.footer, { borderTopColor: p.border, backgroundColor: p.isDark ? "#0F0D0A" : "#ffffff" }]}>
      {data.belowMinimum && data.shops.length > 0 ? (
        <Text style={{ marginBottom: 6, textAlign: "center", fontSize: 12, fontWeight: "600", color: p.red }}>The minimum order is {money(data.minOrderValue)}</Text>
      ) : null}
      {address ? (
        <GButton
          busy={Boolean(busy)}
          disabled={!fresh || data.issues.length > 0 || data.belowMinimum || !data.shops.length || (!covered && !picked)}
          onPress={pay}
          title={`${covered || picked === "cod" ? "Place order" : "Pay"} · ${money(covered ? data.totals.total : data.totals.payable)}`}
          style={{ paddingVertical: 10 }}
          textStyle={{ fontSize: 15 }}
        />
      ) : (
        <GButton title="Add a delivery address" onPress={addAddress} style={{ paddingVertical: 10 }} textStyle={{ fontSize: 15 }} />
      )}
    </View>
  ) : null;

  return (
    <GroceryScreen title="Cart" subtitle={settings?.etaLabel && `Delivery in ${settings.etaLabel}`} back="/grocery" footer={footer}>
      <Loaded query={contents === "[]" ? { ...quoteQuery, loading: true } : quoteQuery}>
        {({ shops, issues, totals, coupon, walletBalance }) => {
          const visibleIssues = issues.filter(hasQty);
          const visibleShops = shops.filter((shop) => shop.items.some(hasQty));
          return (
          <View style={{ gap: 10 }}>
            {visibleIssues.length > 0 ? (
              <Box title="Please fix these first" icon={TriangleAlert} style={{ borderColor: p.isDark ? "#7f1d1d" : "#fca5a5" }}>
                {visibleIssues.map((i, n) => (
                  <Row key={i.variantId} item={i} problem={i.problem} first={n === 0} last={n === visibleIssues.length - 1} />
                ))}
              </Box>
            ) : null}
            {visibleShops.map((shop) => (
              <Box key={shop.sellerId} title={shop.shopName} icon={Store} action={<Text style={{ fontSize: 12, color: p.soft }}>{address ? `${shop.distanceKm} km` : ""}</Text>}>
                {shop.items.filter(hasQty).map((i, n, all) => (
                  <Row key={i.variantId} item={i} first={n === 0} last={n === all.length - 1} />
                ))}
              </Box>
            ))}
            {visibleShops.length > 1 ? (
              <Text style={{ paddingHorizontal: 4, fontSize: 12, color: p.soft }}>
                Your items come from {visibleShops.length} shops, so they arrive as {visibleShops.length} deliveries.
              </Text>
            ) : null}
            <Box title="Note for the rider">
              <TextInput
                value={instructions}
                onChangeText={setInstructions}
                maxLength={500}
                placeholder="For example: ring the bell, second floor"
                placeholderTextColor="#99a1af"
                accessibilityLabel="Note for the rider"
                style={[styles.input, inputFont, { borderColor: p.border, backgroundColor: p.input, color: p.text }]}
              />
            </Box>
            <Box title="Tip your rider">
              <View style={styles.tips}>
                {TIPS.map((t) => {
                  const on = tip === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => setTip(on ? 0 : t)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[styles.tip, { borderColor: on ? "transparent" : p.border }]}
                    >
                      {on ? <GoldFill radius={999} /> : null}
                      <Text style={{ fontSize: 12, fontWeight: "700", color: on ? INK : p.text }}>{money(t)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={{ marginTop: 6, fontSize: 12, color: p.soft }}>The whole tip goes to the rider.</Text>
            </Box>

            <Box title="Deliver to" icon={MapPin} action={address ? <LinkButton title="Change" onPress={() => setSheet("address")} /> : null}>
              {address ? (
                <View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>{address.label}</Text>
                  <Text style={{ fontSize: 12, color: p.soft, marginTop: 2 }}>{addressText(address)}</Text>
                </View>
              ) : (
                <GButton tone="quiet" icon={Plus} title="Add a delivery address" onPress={addAddress} style={{ paddingVertical: 10 }} textStyle={{ fontSize: 12 }} />
              )}
            </Box>
            <Box>
              {coupon ? (
                <View style={styles.between}>
                  <View style={styles.boxTitle}>
                    <Tag size={16} color={p.green} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>{coupon.code}</Text>
                    <Text style={{ fontSize: 13, fontWeight: "600", color: p.green }}>{money(coupon.discount)} off</Text>
                  </View>
                  <Pressable onPress={() => setCouponCode("")} accessibilityRole="button" accessibilityLabel="Remove coupon" hitSlop={8}>
                    <X size={16} color="#99a1af" />
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setSheet("coupon")} style={styles.between} accessibilityRole="button">
                  <View style={styles.boxTitle}>
                    <Tag size={16} color={p.gold} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>Apply a coupon</Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold }}>See all</Text>
                </Pressable>
              )}
            </Box>
            <Box title="Bill">
              <Bill totals={totals} />
              {!address ? <Text style={{ marginTop: 8, fontSize: 12, color: p.soft }}>The delivery fee is added once you choose an address.</Text> : null}
              {totals.savings > 0 ? (
                <View style={[styles.savings, { backgroundColor: "rgba(6,118,71,0.1)" }]}>
                  <Text style={{ textAlign: "center", fontSize: 12, fontWeight: "700", color: p.green }}>You save {money(totals.savings)} on this order</Text>
                </View>
              ) : null}
            </Box>
            <Box title="Payment">
              <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Payment">
                {settings?.walletEnabled && walletBalance > 0 ? (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: useWallet }}
                    onPress={() => setUseWallet(!useWallet)}
                    style={[styles.wallet, { borderColor: useWallet ? "#B8902A" : p.border, backgroundColor: useWallet ? p.tint : "transparent" }]}
                  >
                    <Wallet size={16} color={p.gold} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>Use my wallet</Text>
                      <Text style={{ fontSize: 12, color: p.soft }}>{money(walletBalance)} available</Text>
                    </View>
                    <View style={[styles.check, useWallet ? { borderColor: "#B8902A", backgroundColor: "#B8902A" } : { borderColor: p.isDark ? "#4a5565" : "#d1d5dc" }]}>
                      {useWallet ? <Check size={12} color="#ffffff" strokeWidth={4} /> : null}
                    </View>
                  </Pressable>
                ) : null}
                {!covered
                  ? options.map((o) => <Choice key={o.key} icon={o.icon} title={o.title} note={o.note} disabled={o.disabled} on={picked === o.key} onPress={() => choose(o.key)} />)
                  : null}
                {!covered && !options.length ? <Text style={{ fontSize: 14, color: p.red }}>No way to pay is switched on right now. Please try again later.</Text> : null}
              </View>
            </Box>
          </View>
          );
        }}
      </Loaded>
      {sheet === "address" ? (
        <AddressSheet
          addresses={usable}
          selected={addressId(address)}
          onPick={selectAddress}
          onClose={closeSheet}
        />
      ) : null}
      {sheet === "coupon" ? (
        <CouponSheet
          onPick={(code) => {
            setCouponCode(code);
            closeSheet();
          }}
          onClose={closeSheet}
        />
      ) : null}
    </GroceryScreen>
  );
}

const styles = StyleSheet.create({
  boxHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 },
  boxTitle: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  rowEnd: { alignItems: "flex-end", gap: 4 },
  addressRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16 },
  codeRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
  input: { height: 42, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 0, fontSize: 14 },
  couponTicket: { flexDirection: "row", overflow: "hidden", position: "relative" },
  couponNotch: { position: "absolute", left: 64, width: 16, height: 16, borderRadius: 8, borderWidth: 1, zIndex: 2 },
  couponStub: { width: 72, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, paddingVertical: 12 },
  couponTicketBody: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, padding: 12, borderLeftWidth: 2, borderStyle: "dashed" },
  couponCodePill: { alignSelf: "flex-start", marginTop: 6, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(184,144,42,0.6)", borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2 },
  couponApplyPill: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  tips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, overflow: "hidden" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  savings: { marginTop: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  wallet: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, padding: 10 },
  check: { width: 16, height: 16, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  footer: { borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
});
