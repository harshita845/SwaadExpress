// Seller/Layout.jsx at phone width: a dark header (menu, shop, Open switch, bell), a menu that slides
// in from the left, and the bottom bar of Home, Orders, Counter and Products.
import { LinearGradient } from "expo-linear-gradient";
import { router, usePathname } from "expo-router";
import { Bell, LogOut, Menu, X } from "lucide-react-native";
import { useState } from "react";
import { Modal as RNModal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sellerApi } from "../api/seller";
import { SELLER_EVENT } from "../lib/events";
import { useKeyboardOpen, useQuery } from "../lib/hooks";
import { allowedMenu, link } from "../menu";
import { useSession } from "../session";
import { Switch, Text, toast } from "../ui";
import { Picture } from "../ui/inputs";
import { colors, green } from "../ui/theme";

const WHITE_80 = "rgba(255,255,255,0.8)";
const isActive = (pathname, to) => (to ? pathname === `/${to}` || pathname.startsWith(`/${to}/`) : pathname === "/");

function OpenSwitch() {
  const { seller, setSeller, can } = useSession();
  const [busy, setBusy] = useState(false);
  if (!can("orders")) return null;
  const change = async (isOpen) => {
    setBusy(true);
    try {
      setSeller(await sellerApi.patch("/me/availability", { isOpen }));
      toast.success(isOpen ? "The shop is open" : "The shop is closed. Customers cannot order");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Switch value={Boolean(seller.isOpen)} disabled={busy} onValueChange={change} accessibilityLabel="Shop open for orders" on={green[600]} />
  );
}

/** The waiting counts (badges) and unread messages, as the web layout loads them. */
export function useCounts() {
  const { isApproved } = useSession();
  const counts = useQuery(() => (isApproved ? sellerApi.get("/waiting") : Promise.resolve({})), [isApproved], { every: 60000, event: SELLER_EVENT }).data;
  const unread = useQuery(() => sellerApi.get("/notifications", { limit: 1 }), [], { every: 60000, event: SELLER_EVENT }).data?.unread;
  return { counts, unread };
}

function Brand({ onPress }) {
  const { seller } = useSession();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }} accessibilityRole="link" accessibilityLabel={`${seller.shopName}, home`}>
      <Picture src={seller.logo} size={36} style={{ borderColor: "rgba(255,255,255,0.2)" }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={14} weight={700} color="#FFFFFF" numberOfLines={1}>{seller.shopName}</Text>
        <Text size={11} weight={600} color={colors.shellAccent} style={{ letterSpacing: 0.275 }}>SWAADEXPRESS SELLER</Text>
      </View>
    </Pressable>
  );
}

export function Header({ unread, onMenu }) {
  const insets = useSafeAreaInsets();
  const { isApproved } = useSession();
  return (
    <View style={[styles.header, { paddingTop: insets.top, height: 56 + insets.top }]}>
      <Pressable accessibilityLabel="Open menu" onPress={onMenu} style={{ padding: 8 }} hitSlop={4}><Menu size={20} color="#FFFFFF" /></Pressable>
      <Brand onPress={() => router.navigate("/")} />
      {isApproved ? <OpenSwitch /> : null}
      <Pressable accessibilityLabel={`Notifications${unread ? `, ${unread} new` : ""}`} onPress={() => router.navigate("/notifications")} style={styles.bellButton}>
        <Bell size={20} color={colors.shellAccent} />
        {unread > 0 ? (
          <View style={styles.bellBadge}><Text size={10} weight={700} color="#FFFFFF" numberOfLines={1}>{unread > 99 ? "99+" : unread}</Text></View>
        ) : null}
      </Pressable>
    </View>
  );
}

export function Drawer({ open, onClose, counts }) {
  const session = useSession();
  const { seller, staff, signOut } = session;
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const items = allowedMenu(session);
  const go = (to) => {
    onClose();
    router.navigate(link(to));
  };
  return (
    <RNModal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, flexDirection: "row" }}>
        <View style={[styles.drawer, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityViewIsModal accessibilityLabel="Menu">
          <View style={styles.drawerHead}>
            <Brand onPress={() => go("")} />
            <Pressable accessibilityLabel="Close menu" onPress={onClose} style={{ padding: 4 }}><X size={20} color="#FFFFFF" /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 2 }}>
            {items.map(({ to, label, Icon, badge }) => {
              const active = isActive(pathname, to);
              const row = (
                <>
                  <Icon size={18} color={active ? "#17130B" : WHITE_80} />
                  <Text size={14} weight={500} color={active ? "#17130B" : WHITE_80} style={{ flex: 1 }}>{label}</Text>
                  {badge && counts?.[badge] > 0 ? <View style={styles.count}><Text size={12} weight={700} color="#FFFFFF">{counts[badge]}</Text></View> : null}
                </>
              );
              return (
                <Pressable key={to} onPress={() => go(to)} accessibilityRole="link" accessibilityState={{ selected: active }} style={({ pressed }) => [{ borderRadius: 10, overflow: "hidden" }, pressed && !active && { backgroundColor: "rgba(255,255,255,0.1)" }]}>
                  {active ? <LinearGradient colors={["#F3D27A", "#D4AF37", "#B8902A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.navRow}>{row}</LinearGradient> : <View style={styles.navRow}>{row}</View>}
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ borderTopWidth: 1, borderColor: "rgba(255,255,255,0.1)", padding: 12 }}>
            <Text size={12} color="rgba(255,255,255,0.6)" numberOfLines={1} style={{ paddingHorizontal: 12, paddingBottom: 8 }}>{staff ? `${staff.name}, staff` : seller.ownerName}</Text>
            <Pressable onPress={() => { onClose(); signOut(); }} accessibilityRole="button" style={({ pressed }) => [styles.navRow, pressed && { backgroundColor: "rgba(255,255,255,0.1)" }]}>
              <LogOut size={18} color={WHITE_80} />
              <Text size={14} weight={500} color={WHITE_80}>Log out</Text>
            </Pressable>
          </View>
        </View>
        <Pressable accessibilityLabel="Close menu" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay }} />
      </View>
    </RNModal>
  );
}

export function TabBar({ counts }) {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const typing = useKeyboardOpen();
  const tabs = allowedMenu(session).filter((m) => m.tab);
  if (tabs.length < 2 || typing) return null;
  return (
    <View style={[styles.tabs, { paddingBottom: insets.bottom, height: 64 + insets.bottom }]} accessibilityRole="tablist" accessibilityLabel="Main">
      {tabs.map(({ to, label, Icon, badge }) => {
        const active = isActive(pathname, to);
        const tint = active ? colors.shellAccent : "rgba(255,255,255,0.7)";
        return (
          <Pressable key={to} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => router.navigate(link(to))} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}>
            <View>
              <Icon size={20} color={tint} />
              {badge && counts?.[badge] > 0 ? <View style={styles.dot} /> : null}
            </View>
            <Text size={11} weight={600} color={tint}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, backgroundColor: colors.shell, borderBottomWidth: 1, borderColor: colors.shellLine },
  // A fixed size, not padding: on Android the count can only get as wide as the space inside the padding.
  bellButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  bellBadge: { position: "absolute", right: 2, top: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: "#DC2626", alignItems: "center", justifyContent: "center" },
  drawer: { width: 288, maxWidth: "85%", backgroundColor: colors.shell },
  drawerHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, padding: 16, borderBottomWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  navRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  count: { borderRadius: 999, backgroundColor: "#DC2626", paddingHorizontal: 6 },
  tabs: { flexDirection: "row", backgroundColor: colors.shell, borderTopWidth: 1, borderColor: colors.shellLine },
  dot: { position: "absolute", right: -6, top: -2, width: 8, height: 8, borderRadius: 4, backgroundColor: "#DC2626" },
});
