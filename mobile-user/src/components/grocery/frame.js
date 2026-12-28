// The frame of the grocery screens (web: Grocery/user/Layout.jsx): page with a title row,
// the dark home header, the floating cart bar and the bottom tabs.
import { router, usePathname } from "expo-router";
import { ArrowLeft, ChevronDown, ChevronRight, Heart, Home, LayoutGrid, MapPin, Search, ShoppingBag, ShoppingCart, User } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Screen from "../ui/Screen";
import Text from "../ui/Text";
import { useAppLocation } from "../../context/LocationContext";
import { money } from "./format";
import ServiceSwitch from "./ServiceSwitch";
import { useStore } from "./store";
import { GButton, GoldFill, INK, Empty, Pop, usePalette, useTurns } from "./ui";

/** Room between the title row and the page. */
export const PAGE_TOP = 16;

/** Goes back like the web: to `back` when given, else one step, else grocery home. */
export function goBack(back) {
  if (back) router.navigate(back);
  else if (router.canGoBack()) router.back();
  else router.replace("/grocery");
}

export function RoundButton({ icon: Icon, onPress, label, gold, filled, size = 20 }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={[styles.round, gold ? { borderWidth: 0, overflow: "hidden" } : { borderColor: p.border, backgroundColor: p.card }]}
    >
      {gold ? <GoldFill radius={20} /> : null}
      <Icon size={size} color={gold ? INK : p.text} fill={filled || "transparent"} />
    </Pressable>
  );
}

/**
 * Title row with a back button, then the page. `scroll={false}` when the screen brings its own
 * list (which then starts with PAGE_TOP of room); `bottom` is extra room at the end of the scroll
 * for bars that float over it.
 */
export function GroceryScreen({ title, subtitle, back, action, children, scroll = true, bottom = 32, footer, overlay, refreshControl }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Screen background={p.page}>
      <View style={[styles.titleRow, { backgroundColor: p.page }]}>
        <RoundButton icon={ArrowLeft} label="Back" onPress={() => goBack(back)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: "800", color: p.text }}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={{ fontSize: 14, color: p.soft }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
      {scroll ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: PAGE_TOP, paddingBottom: bottom }}
            keyboardShouldPersistTaps="handled"
            refreshControl={refreshControl}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {footer ? <View style={{ paddingBottom: insets.bottom, backgroundColor: p.isDark ? "#0F0D0A" : "#ffffff" }}>{footer}</View> : null}
      {overlay}
    </Screen>
  );
}

const placeName = (location) => location?.area || location?.mainTitle || location?.city || "Select location";

function PlaceButton() {
  const { effectiveLocation } = useAppLocation();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/address-selector", params: { backTo: "/grocery" } })}
      style={styles.place}
      accessibilityRole="button"
      accessibilityLabel={`Deliver to ${placeName(effectiveLocation)}. Change address`}
    >
      <View style={styles.pin}>
        <LinearGradient colors={["#F3D27A", "#B8902A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <MapPin size={18} color="#0B0B0B" strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.placeTitle}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#ffffff" }}>
            {placeName(effectiveLocation)}
          </Text>
          <ChevronDown size={16} color="#F3D27A" />
        </View>
        <Text numberOfLines={1} style={{ fontSize: 11, color: "rgba(255,255,255,0.75)" }}>
          {effectiveLocation?.formattedAddress || effectiveLocation?.address || "Choose where to deliver"}
        </Text>
      </View>
    </Pressable>
  );
}

function CartLink() {
  const { itemCount } = useStore();
  return (
    <Pressable onPress={() => router.push("/grocery/cart")} style={styles.cartLink} accessibilityRole="button" accessibilityLabel={`Cart, ${itemCount} items`}>
      <ShoppingCart size={18} color="#F3D27A" />
      {itemCount > 0 ? (
        <Pop key={itemCount} style={styles.badge}>
          <GoldFill radius={10} />
          <Text style={{ fontSize: 10, fontWeight: "800", color: INK }}>{itemCount}</Text>
        </Pop>
      ) : null}
    </Pressable>
  );
}

/** The dark header of grocery home: place, cart, Food | Grocery and the search box. */
export function HomeTop({ off }) {
  const insets = useSafeAreaInsets();
  const { settings } = useStore();
  const hint = useTurns(settings?.searchHints, 2.5);
  return (
    <LinearGradient colors={["#1C170D", "#0B0B0B"]} style={[styles.homeTop, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.homeRow}>
        <PlaceButton />
        <Pressable onPress={() => router.push("/grocery/wishlist")} style={[styles.cartLink, { borderWidth: 0 }]} accessibilityRole="button" accessibilityLabel="Wishlist">
          <Heart size={18} color="#F3D27A" />
        </Pressable>
        <CartLink />
      </View>
      <ServiceSwitch side="grocery" style={{ marginTop: 10 }} />
      {off ? null : (
        <Pressable onPress={() => router.push("/grocery/search")} style={styles.searchLink} accessibilityRole="search" accessibilityLabel="Search groceries">
          <Search size={18} color="#8C6914" strokeWidth={2.4} />
          <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: "#6a7282" }}>
            {hint ? "Search for " : "Search groceries"}
            {hint ? <Text style={{ fontSize: 13, fontWeight: "600", color: "#8C6914" }}>{hint}</Text> : null}
          </Text>
        </Pressable>
      )}
    </LinearGradient>
  );
}

/** "3 items · ₹240   View cart". Shown while the cart has something in it. */
export function CartBar({ style }) {
  const { itemCount, cart, savingCart, settings } = useStore();
  if (!itemCount || (settings && !settings.isEnabled)) return null;
  return (
    <Pressable onPress={() => router.push("/grocery/cart")} style={[styles.cartBar, style]} accessibilityRole="button" accessibilityLabel={`View cart, ${itemCount} items`}>
      <GoldFill radius={16} />
      <View style={styles.cartLeft}>
        <ShoppingCart size={18} color={INK} />
        <Text style={{ fontSize: 13, fontWeight: "800", color: INK }}>
          {itemCount} item{itemCount > 1 ? "s" : ""}
          {cart?.totals?.subtotal > 0 ? <Text style={{ fontSize: 13, fontWeight: "800", color: INK, opacity: savingCart ? 0.5 : 1 }}>{` · ${money(cart.totals.subtotal)}`}</Text> : null}
        </Text>
      </View>
      <View style={styles.cartRight}>
        <Text style={{ fontSize: 13, fontWeight: "800", color: INK }}>View cart</Text>
        <ChevronRight size={16} color={INK} />
      </View>
    </Pressable>
  );
}

/** A cart bar floating at the bottom of a screen without tabs. */
export function FloatingCartBar() {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.floating, { bottom: Math.max(insets.bottom, 12) }]}>
      <CartBar />
    </View>
  );
}

const TABS = [
  { name: "index", path: "/grocery", label: "Home", Icon: Home },
  { name: "categories", path: "/grocery/categories", label: "Categories", Icon: LayoutGrid },
  { name: "search", path: "/grocery/search", label: "Search", Icon: Search },
  { name: "orders", path: "/grocery/orders", label: "Orders", Icon: ShoppingBag },
  { name: "profile", path: "/profile", label: "Profile", Icon: User },
];

/** Bottom tabs of grocery, with the cart bar above them. Profile is the food app's profile. */
// Expo Router SDK 58 gives a custom tabBar { state, emitter, navigateToTab } (no `navigation`),
// so presses work like the food BottomNavigation.
export function GroceryTabBar({ state, emitter, navigateToTab }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  return (
    <View style={[styles.tabsWrap, { paddingBottom: Math.max(insets.bottom, 10), backgroundColor: p.page }]}>
      <CartBar style={{ marginBottom: 14 }} />
      <View style={[styles.tabs, { backgroundColor: p.isDark ? "#1a1a1a" : "#ffffff", borderColor: p.isDark ? "#1e2939" : "#ECE5D3" }]} accessibilityRole="tablist">
        {TABS.map(({ name, path, label, Icon }) => {
          const on = current === name;
          const color = on ? (p.isDark ? "#F3D27A" : "#8C6914") : p.isDark ? "#99a1af" : "#62748e";
          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                if (name === "profile") {
                  router.navigate(path);
                  return;
                }
                const route = state.routes.find((r) => r.name === name);
                if (!route) return;
                const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!on && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={({ pressed }) => [
                styles.tab,
                on && { backgroundColor: p.isDark ? "rgba(140,105,20,0.25)" : "#F6EDCF" },
                { transform: [{ scale: pressed ? 0.95 : 1 }] },
              ]}
            >
              <Icon size={19} color={color} />
              <Text style={{ fontSize: 10, lineHeight: 10, fontWeight: on ? "700" : "600", color }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Shown on every grocery screen except orders while grocery is switched off. */
export function GroceryOff() {
  return (
    <Empty title="Grocery is taking a short break" text="We are not taking grocery orders right now. Food delivery is open as usual.">
      <GButton title="Order food" onPress={() => router.navigate("/")} />
      <GButton title="My grocery orders" tone="line" onPress={() => router.navigate("/grocery/orders")} />
    </Empty>
  );
}

/** True when the admin has switched grocery off (and the settings have arrived). */
export function useGroceryOff() {
  const { settings } = useStore();
  return Boolean(settings && !settings.isEnabled);
}

export function useIsTabScreen() {
  const path = usePathname().replace(/\/+$/, "");
  return TABS.some((t) => t.path === path);
}

const styles = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  homeTop: { borderBottomLeftRadius: 24, borderBottomRightRadius: 24, paddingHorizontal: 16, paddingBottom: 12 },
  homeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  place: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 },
  pin: { width: 36, height: 36, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  placeTitle: { flexDirection: "row", alignItems: "center", gap: 4 },
  cartLink: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: "rgba(243,210,122,0.5)", alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", right: -4, top: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  searchLink: { marginTop: 10, height: 44, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1.5, borderColor: "rgba(212,175,55,0.8)", backgroundColor: "#ffffff", paddingHorizontal: 14 },
  cartBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, overflow: "hidden", boxShadow: "0px 16px 36px -14px rgba(0,0,0,0.55)" },
  cartLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  cartRight: { flexDirection: "row", alignItems: "center" },
  floating: { position: "absolute", left: 12, right: 12 },
  tabsWrap: { paddingHorizontal: 12, paddingTop: 4 },
  tabs: { height: 60, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 22, borderWidth: 1, paddingHorizontal: 6, boxShadow: "0px 14px 36px -16px rgba(23,19,11,0.35)" },
  tab: { flex: 1, height: 48, minWidth: 0, alignItems: "center", justifyContent: "center", gap: 1, borderRadius: 16 },
});
