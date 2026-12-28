// Port of components/user/BottomNavigation.jsx: a floating, rounded pill over the page with
// Home, Search, Under ₹X, Orders and Profile. Search opens the search page (which has no
// bottom nav, as on the web). Dining shows this bar too but has no tab, so nothing is
// highlighted there.
import { router } from "expo-router";
import { House, Search, ShoppingBag, Tag, User } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPublicLandingSettings } from "../../api/content";
import { useAppLocation } from "../../context/LocationContext";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import Text from "../ui/Text";
import { BOTTOM_NAV_PILL_HEIGHT } from "./floating";

const TABS = [
  { name: "index", label: () => "Home", Icon: House, fillActive: true },
  { name: "search", label: () => "Search", Icon: Search, href: "/search" },
  { name: "under-250", label: (limit) => `Under ₹${limit}`, Icon: Tag },
  { name: "orders", label: () => "Orders", Icon: ShoppingBag },
  { name: "profile", label: () => "Profile", Icon: User },
];

// Expo Router SDK 58 passes { state, descriptors, emitter, navigateToTab, insets } to a
// custom tabBar (no `navigation`); press handling mirrors its default BottomTabBar.
export default function BottomNavigation({ state, emitter, navigateToTab }) {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { zoneId, loading: zoneLoading, isOutOfService } = useAppLocation();
  const [limit, setLimit] = useState(250);

  useEffect(() => {
    if (zoneLoading) return undefined;
    let cancelled = false;
    getPublicLandingSettings(zoneId || null)
      .then((settings) => {
        if (!cancelled && typeof settings?.under250PriceLimit === "number") {
          setLimit(settings.under250PriceLimit);
        }
      })
      .catch(() => {
        if (!cancelled) setLimit(250);
      });
    return () => {
      cancelled = true;
    };
  }, [zoneId, zoneLoading]);

  if (isOutOfService) return null;

  const activeName = state.routes[state.index]?.name;
  const activeColor = isDark ? "#F3D27A" : "#8C6914";
  const inactive = isDark ? tw.gray400 : tw.slate500;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          paddingBottom: Math.max(insets.bottom, 12),
          paddingLeft: Math.max(insets.left, 12),
          paddingRight: Math.max(insets.right, 12),
        },
      ]}
    >
      <View
        accessibilityRole="tablist"
        style={[
          styles.nav,
          { backgroundColor: isDark ? "#1a1a1a" : "#ffffff", borderColor: isDark ? tw.gray800 : "#ECE5D3" },
        ]}
      >
        {TABS.map(({ name, label, Icon, href, fillActive }) => {
          const active = activeName === name;
          const color = active ? activeColor : inactive;
          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (href) {
                  router.push(href);
                  return;
                }
                const route = state.routes.find((r) => r.name === name);
                if (!route) return;
                const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!active && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={({ pressed }) => [
                styles.tab,
                active && { backgroundColor: isDark ? "rgba(140,105,20,0.25)" : "#F6EDCF" },
                { transform: [{ scale: pressed ? 0.95 : 1 }] },
              ]}
            >
              <Icon
                size={20}
                color={color}
                strokeWidth={active ? 2.5 : 2}
                fill={active && fillActive ? color : "none"}
              />
              <Text style={[styles.label, { color, fontWeight: active ? "700" : "600" }]} numberOfLines={1}>
                {label(limit)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 50 },
  nav: {
    width: "100%",
    maxWidth: 448,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    paddingHorizontal: 6,
    height: BOTTOM_NAV_PILL_HEIGHT,
    borderRadius: 26,
    borderWidth: 1,
    boxShadow: "0px 14px 36px -16px rgba(23,19,11,0.35)",
  },
  tab: {
    flex: 1,
    minWidth: 0,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 20,
  },
  label: { fontSize: 10, lineHeight: 10 },
});
