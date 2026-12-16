// Pieces of search/ProfessionalSearch.jsx and search/PremiumLoader.jsx: the rotating input
// placeholder, the Restaurants/Items switch, the "Sort by" menu, the "Preparing results" loader,
// result cards, the dish sheet and the full-screen "Listening..." voice overlay.
import { LinearGradient } from "expo-linear-gradient";
import {
  ArrowLeft,
  BadgePercent,
  Check,
  ChevronDown,
  Clock,
  Flame,
  MapPin,
  Mic,
  Star,
  Store,
  Utensils,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppImage, BottomSheet, ScalePressable, Text } from "../ui";
import { getRestaurantAvailabilityStatus } from "../restaurant-cards/restaurantAvailability";
import { useTheme } from "../../theme/ThemeContext";
import { shadow, tw } from "../../theme/tokens";

const zinc = { 400: "#9f9fa9", 700: "#3f3f46", 800: "#27272a", 900: "#18181b", 950: "#09090b" };

const GOLD = "#8C6914";
const LINE = "#ECE5D3";

function useLoop(make, deps) {
  useEffect(() => {
    const anim = make();
    anim.start();
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

const timing = (value, toValue, duration, extra = {}) =>
  Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true, ...extra });

// ---------------- PremiumLoader ----------------

function FloatingFlame({ delay, size, color, style }) {
  const [v] = useState(() => new Animated.Value(0));
  useLoop(() => Animated.loop(Animated.sequence([Animated.delay(delay), timing(v, 1, 1000), timing(v, 2, 1000), timing(v, 0, 0)])), [v, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          position: "absolute",
          opacity: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [-5, -15, -5] }) },
            { scale: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0.5, 1, 0.5] }) },
          ],
        },
      ]}
    >
      <Flame size={size} color={color} />
    </Animated.View>
  );
}

function BounceDot({ delay, color }) {
  const [v] = useState(() => new Animated.Value(0));
  useLoop(() => Animated.loop(Animated.sequence([Animated.delay(delay), timing(v, 1, 300), timing(v, 0, 300)])), [v, delay]);
  return (
    <Animated.View
      style={{
        width: 6,
        height: 6,
        borderRadius: 999,
        backgroundColor: color,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }],
      }}
    />
  );
}

export function PremiumLoader() {
  const { colors, isDark } = useTheme();
  const [glow] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [enter] = useState(() => new Animated.Value(0));
  useLoop(() => Animated.loop(Animated.sequence([timing(glow, 1, 750), timing(glow, 0, 750)])), [glow]);
  useLoop(() => Animated.loop(Animated.timing(spin, { toValue: 1, duration: 3000, easing: Easing.linear, useNativeDriver: true })), [spin]);
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 300, delay: 200, useNativeDriver: true }).start();
  }, [enter]);

  return (
    <View style={{ alignItems: "center", justifyContent: "center", paddingVertical: 80, width: "100%", minHeight: 300 }}>
      <View style={{ width: 96, height: 96, alignItems: "center", justifyContent: "center" }}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: 999,
              backgroundColor: colors.primary + "33",
              opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.8] }),
              transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.loaderCircle,
            shadow["2xl"],
            {
              backgroundColor: isDark ? zinc[800] : "#ffffff",
              borderColor: isDark ? zinc[900] : tw.gray50,
              transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }],
            },
          ]}
        >
          <View style={[styles.loaderDot, shadow.lg, { backgroundColor: colors.primary }]} />
          <Utensils size={24} color={colors.primary} />
        </Animated.View>
        <FloatingFlame delay={500} size={16} color="#a05485" style={{ top: 8, right: 8 }} />
        <FloatingFlame delay={1000} size={12} color={colors.primary} style={{ top: 16, left: 8 }} />
      </View>
      <Animated.View
        style={{
          marginTop: 24,
          alignItems: "center",
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <Text style={{ fontSize: 14, fontWeight: "900", letterSpacing: 0.7, color: isDark ? tw.gray200 : tw.gray800 }}>PREPARING RESULTS</Text>
        <View style={{ flexDirection: "row", gap: 4, marginTop: 8 }}>
          {[0, 1, 2].map((i) => (
            <BounceDot key={i} delay={i * 150} color={colors.primary} />
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

// ---------------- Header pieces ----------------

/** The input's `Search "Burgers"` hint: the word slides up and out, the next slides in, every 2.2 s. */
export function RotatingPlaceholder({ words, color }) {
  const [index, setIndex] = useState(0);
  // 0: entering from below, 1: shown, 2: leaving upward (AnimatePresence mode="wait", 250 ms each).
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const ease = Easing.out(Easing.ease);
    const t = setInterval(() => {
      Animated.timing(v, { toValue: 2, duration: 250, easing: ease, useNativeDriver: true }).start(() => {
        setIndex((i) => (i + 1) % words.length);
        v.setValue(0);
        Animated.timing(v, { toValue: 1, duration: 250, easing: ease, useNativeDriver: true }).start();
      });
    }, 2200);
    return () => clearInterval(t);
  }, [v, words.length]);
  return (
    <View pointerEvents="none" style={styles.placeholder}>
      <Text style={[styles.placeholderText, { color }]}>{"Search "}</Text>
      <Animated.View
        style={{
          opacity: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [10, 0, -10] }) }],
        }}
      >
        <Text style={[styles.placeholderText, { color }]}>{`"${words[index]}"`}</Text>
      </Animated.View>
    </View>
  );
}

const SEARCH_MODES = [
  { id: "restaurants", title: "Search Restaurants", sub: "Find your favorite restaurant", Icon: Store },
  { id: "items", title: "Search Items", sub: "Find your favorite food", Icon: Utensils },
];

/** The Restaurants / Items tabs: a gold pill springs between them (layoutId="search-mode-pill"). */
export function SearchModeSwitch({ mode, onChange }) {
  const { isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(() => windowWidth - 32);
  const [x] = useState(() => new Animated.Value(mode === "items" ? 1 : 0));
  useEffect(() => {
    Animated.spring(x, { toValue: mode === "items" ? 1 : 0, stiffness: 420, damping: 34, mass: 1, useNativeDriver: true }).start();
  }, [mode, x]);
  // p-1.5 around two equal cells with gap-1.5.
  const cell = Math.max(0, (width - 12 - 6) / 2);
  // text-[13px] min-[400px]:text-[14px]
  const titleSize = windowWidth >= 400 ? 14 : 13;
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.modeSwitch, { backgroundColor: isDark ? zinc[900] : "#F1ECDF" }]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.modePill,
          { width: cell, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, cell + 6] }) }] },
        ]}
      >
        <LinearGradient
          colors={["#F3D27A", "#D4AF37", "#B8902A"]}
          locations={[0, 0.45, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
        />
      </Animated.View>
      {SEARCH_MODES.map(({ id, title, sub, Icon }) => {
        const active = mode === id;
        const color = active ? "#0B0B0B" : isDark ? tw.gray300 : tw.gray700;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(id)}
            style={styles.modeTab}
          >
            <View style={styles.modeTitleRow}>
              <Icon size={16} strokeWidth={2.2} color={color} />
              <Text numberOfLines={1} style={{ fontSize: titleSize, lineHeight: 21, fontWeight: "700", color }}>
                {title}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={[styles.modeSub, { color: active ? "#2A2010" : isDark ? tw.gray400 : tw.gray500 }]}
            >
              {sub}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const SORT_OPTIONS = [
  { id: "relevance", label: "Relevance" },
  { id: "rating", label: "Rating" },
  { id: "time", label: "Delivery time" },
  { id: "distance", label: "Distance" },
];

/**
 * "Sort by Relevance ⌄" and its dropdown. The list floats over the results, so it is drawn in a
 * transparent Modal anchored under the button; tapping outside closes it.
 */
export function SortMenu({ value, onChange }) {
  const { isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const buttonRef = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const [v] = useState(() => new Animated.Value(0));
  const label = SORT_OPTIONS.find((o) => o.id === value)?.label;

  const openMenu = () => {
    buttonRef.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ top: y + h + 4, right: Math.max(8, windowWidth - (x + w)) });
      Animated.timing(v, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    });
  };
  const closeMenu = () => {
    Animated.timing(v, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => setAnchor(null));
  };
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });

  return (
    <View style={{ flexShrink: 0 }}>
      <Pressable
        ref={buttonRef}
        accessibilityRole="button"
        accessibilityState={{ expanded: !!anchor }}
        onPress={anchor ? closeMenu : openMenu}
        style={styles.sortButton}
      >
        <Text style={[styles.sortText, { color: isDark ? tw.gray400 : tw.gray500 }]}>Sort by</Text>
        <Text style={[styles.sortText, { fontWeight: "700", color: isDark ? "#E6C35C" : GOLD }]}>{label}</Text>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <ChevronDown size={16} color={GOLD} />
        </Animated.View>
      </Pressable>
      <Modal
        visible={!!anchor}
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={closeMenu}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} />
        {anchor ? (
          <Animated.View
            accessibilityRole="menu"
            style={[
              styles.sortList,
              shadow.xl,
              {
                top: anchor.top,
                right: anchor.right,
                backgroundColor: isDark ? zinc[900] : "#ffffff",
                borderColor: isDark ? zinc[800] : LINE,
                opacity: v,
                transform: [
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) },
                  { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
                ],
              },
            ]}
          >
            {SORT_OPTIONS.map((o) => {
              const selected = value === o.id;
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onChange(o.id);
                    closeMenu();
                  }}
                  style={({ pressed }) => [
                    styles.sortOption,
                    selected
                      ? { backgroundColor: "#F6EDCF" }
                      : pressed && { backgroundColor: isDark ? zinc[800] : tw.gray50 },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      lineHeight: 19.5,
                      fontWeight: selected ? "700" : "400",
                      color: selected ? "#5E4710" : isDark ? tw.gray300 : tw.gray700,
                    }}
                  >
                    {o.label}
                  </Text>
                  {selected ? <Check size={16} color="#5E4710" /> : null}
                </Pressable>
              );
            })}
          </Animated.View>
        ) : null}
      </Modal>
    </View>
  );
}

// ---------------- Result cards ----------------

/**
 * The results' staggered entrance (staggerChildren 0.07, spring from below). Only the first
 * screenful staggers: the list mounts later cards as you scroll, and those must not wait.
 */
const STAGGERED_ITEMS = 8;
export function FadeInItem({ index, offset = 15, stiffness = 300, children }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const delay = index < STAGGERED_ITEMS ? index * 70 : 0;
    Animated.spring(v, { toValue: 1, delay, stiffness, damping: 24, useNativeDriver: true }).start();
  }, [v, index, stiffness]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

function ShimmerBox({ color }) {
  const [o] = useState(() => new Animated.Value(1));
  useLoop(() => Animated.loop(Animated.sequence([timing(o, 0.5, 1000), timing(o, 1, 1000)])), [o]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: o }]} />;
}

function PureVegMark({ color = tw.green600, style }) {
  return (
    <View style={[styles.pureVeg, { borderColor: color }, style]}>
      <View style={{ flex: 1, alignSelf: "stretch", borderRadius: 999, backgroundColor: color }} />
    </View>
  );
}

function cardColors(isDark) {
  return { backgroundColor: isDark ? zinc[900] : "#ffffff", borderColor: isDark ? zinc[800] : LINE };
}

function OfflineChip() {
  return (
    <View style={styles.offlineChip}>
      <Text style={styles.offlineChipText}>OFFLINE</Text>
    </View>
  );
}

export function DishResultCard({ r, query, imageUrl, onPress }) {
  const { isDark } = useTheme();
  const price = r.matchedDishPrice || r.price;
  const isOffline = !getRestaurantAvailabilityStatus(r).isOpen;
  return (
    <ScalePressable scaleTo={0.98} onPress={onPress} style={[styles.card, shadow.base, cardColors(isDark), isOffline && styles.offlineCard]}>
      <View style={[styles.dishImage, { backgroundColor: isDark ? zinc[800] : tw.gray100 }]}>
        <ShimmerBox color={isDark ? zinc[700] : tw.gray200} />
        <AppImage src={imageUrl} width={96} placeholderType="none" style={[StyleSheet.absoluteFill, styles.clearBg]} />
        {r.pureVegRestaurant ? <PureVegMark style={[{ position: "absolute", top: 6, left: 6 }, shadow.sm]} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 4, justifyContent: "space-between" }}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
            <View style={[styles.restPill, { flexShrink: 1 }]}>
              <Text style={styles.restPillText}>{String(r.restaurantName || "").toUpperCase()}</Text>
            </View>
            {isOffline ? <OfflineChip /> : null}
          </View>
          <Text numberOfLines={1} style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: isDark ? "#ffffff" : tw.gray900 }}>
            {r.matchedDish || query}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Star size={12} color="#B8902A" fill="#B8902A" />
              <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "900", color: isDark ? "#ffffff" : tw.gray900 }}>
                {r.rating || "New"}
              </Text>
            </View>
            <Text style={{ fontSize: 11, lineHeight: 16.5, color: tw.gray200 }}>•</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Clock size={12} color={isDark ? zinc[400] : tw.gray500} />
              <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: isDark ? zinc[400] : tw.gray500 }}>
                {r.estimatedDeliveryTime || "30-40 mins"}
              </Text>
            </View>
          </View>
          {price ? (
            <View style={{ backgroundColor: isDark ? zinc[800] : "#FBF7EB", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "900", color: isDark ? "#ffffff" : tw.gray900 }}>
                ₹{Number(price).toFixed(2)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </ScalePressable>
  );
}

/**
 * area: location area/city. distanceKm: from the user's location, or Infinity when unknown.
 * matchedDish: "Serves …" line for a restaurant that matched through one of its dishes.
 */
export function RestaurantResultCard({ r, imageUrl, area, distanceKm, matchedDish, onPress }) {
  const { isDark } = useTheme();
  const rating = Number(r.rating);
  const isOffline = !getRestaurantAvailabilityStatus(r).isOpen;
  const sub = isDark ? tw.gray400 : tw.gray500;
  const meta = [styles.metaText, { color: isDark ? tw.gray300 : tw.gray700 }];
  return (
    <ScalePressable scaleTo={0.98} onPress={onPress} style={[styles.card, shadow.base, cardColors(isDark), isOffline && styles.offlineCard]}>
      <View style={[styles.restImage, { backgroundColor: isDark ? zinc[800] : tw.gray100 }]}>
        <ShimmerBox color={isDark ? zinc[700] : tw.gray200} />
        <AppImage src={imageUrl} width={170} placeholderType="shop" style={StyleSheet.absoluteFill} />
        {r.offer ? (
          <View style={styles.offerTag}>
            <BadgePercent size={12} color="#F3D27A" />
            <Text numberOfLines={1} style={styles.offerText}>
              {String(r.offer).toUpperCase()}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.restBody}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
          <Text numberOfLines={2} style={[styles.restName, { color: isDark ? "#ffffff" : tw.gray900 }]}>
            {r.restaurantName}
          </Text>
          {r.pureVegRestaurant ? (
            <View style={styles.vegChip}>
              <View style={styles.vegDot} />
              <Text style={styles.vegChipText}>Pure Veg</Text>
            </View>
          ) : null}
        </View>
        {area ? (
          <Text numberOfLines={1} style={[styles.restSub, { marginTop: 4, color: sub }]}>
            {area}
          </Text>
        ) : null}
        {Array.isArray(r.cuisines) && r.cuisines.length > 0 ? (
          <Text numberOfLines={1} style={[styles.restSub, { marginTop: 2, color: sub }]}>
            {r.cuisines.join(" • ")}
          </Text>
        ) : null}
        {matchedDish ? (
          <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, marginTop: 2, color: GOLD }}>
            Serves {matchedDish}
          </Text>
        ) : null}
        <View style={styles.restMeta}>
          <View style={styles.metaItem}>
            <Clock size={14} color={GOLD} />
            <Text style={meta}>{r.estimatedDeliveryTime || "30 mins"}</Text>
          </View>
          {rating > 0 ? (
            <View style={styles.metaItem}>
              <Star size={14} color="#B8902A" fill="#B8902A" />
              <Text style={meta}>{rating.toFixed(1)}</Text>
            </View>
          ) : null}
          {Number.isFinite(distanceKm) ? (
            <View style={styles.metaItem}>
              <MapPin size={14} color={tw.gray500} />
              <Text style={[meta, { color: tw.gray500 }]}>{distanceKm.toFixed(1)} km</Text>
            </View>
          ) : null}
          {isOffline ? <OfflineChip /> : null}
        </View>
      </View>
    </ScalePressable>
  );
}

// ---------------- Dish sheet ----------------

export function DishResultSheet({ dish, imageUrl, onClose, onViewAndAdd }) {
  const { colors, isDark } = useTheme();
  const priceLabel = dish?.matchedDishPrice
    ? `₹${Number(dish.matchedDishPrice).toFixed(2)}`
    : dish?.price
      ? `₹${Number(dish.price).toFixed(2)}`
      : "₹-";
  const description = dish?.matchedDishDescription || dish?.description;
  const chip = { backgroundColor: isDark ? zinc[800] : tw.gray100 };
  const chipText = { fontSize: 12, fontWeight: "700", letterSpacing: -0.3, color: isDark ? tw.gray300 : tw.gray700 };
  return (
    <BottomSheet
      visible={!!dish}
      onClose={onClose}
      style={{ borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: isDark ? zinc[900] : "#ffffff" }}
    >
      {dish ? (
        <>
          <Pressable onPress={onClose} style={styles.sheetClose}>
            <X size={20} color="#ffffff" />
          </Pressable>
          <View style={{ height: 224, width: "100%", backgroundColor: tw.gray100 }}>
            <AppImage src={imageUrl} width={400} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={["transparent", "rgba(0,0,0,0.6)"]} style={StyleSheet.absoluteFill} />
            <View style={{ position: "absolute", bottom: 16, left: 16, right: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
                {dish.pureVegRestaurant ? <PureVegMark color={tw.green500} style={{ backgroundColor: "#ffffff" }} /> : null}
                <View style={{ backgroundColor: colors.primary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                  <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 0.9, color: "#ffffff" }}>
                    {String(dish.restaurantName || "").toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text numberOfLines={2} style={{ fontSize: 24, lineHeight: 30, fontWeight: "900", color: "#ffffff" }}>
                {dish.matchedDish || dish.name}
              </Text>
            </View>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 20 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 16 }}>
              <View style={[styles.infoChip, chip]}>
                <Star size={14} color="#f0b100" fill="#f0b100" />
                <Text style={chipText}>{String(dish.rating || "New").toUpperCase()}</Text>
              </View>
              <View style={[styles.infoChip, chip]}>
                <Clock size={14} color={isDark ? tw.gray300 : tw.gray700} />
                <Text style={chipText}>{String(dish.estimatedDeliveryTime || "30 mins").toUpperCase()}</Text>
              </View>
            </View>
            {description ? (
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 22,
                  marginBottom: 24,
                  padding: 16,
                  borderRadius: 16,
                  overflow: "hidden",
                  color: isDark ? tw.gray400 : tw.gray600,
                  backgroundColor: isDark ? "rgba(39,39,42,0.5)" : tw.gray50,
                }}
              >
                {description}
              </Text>
            ) : null}
          </ScrollView>
          <View style={[styles.sheetFooter, { backgroundColor: isDark ? zinc[900] : "#ffffff", borderTopColor: isDark ? zinc[800] : tw.gray100 }]}>
            <View>
              <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.6, color: isDark ? tw.gray400 : tw.gray500 }}>PRICE</Text>
              <Text style={{ fontSize: 24, fontWeight: "900", color: isDark ? "#ffffff" : tw.gray900 }}>{priceLabel}</Text>
            </View>
            <ScalePressable
              scaleTo={0.95}
              onPress={onViewAndAdd}
              style={[styles.viewAdd, { backgroundColor: colors.primary, boxShadow: `0px 20px 25px -5px ${colors.primary}4D` }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "900", letterSpacing: 0.7, color: "#ffffff" }}>VIEW & ADD</Text>
            </ScalePressable>
          </View>
        </>
      ) : null}
    </BottomSheet>
  );
}

// ---------------- Voice overlay ----------------

const WAVE = [6, 12, 20, 32, 48, 36, 24, 14, 8];

function WaveBar({ height, delay }) {
  const [v] = useState(() => new Animated.Value(0));
  useLoop(() => Animated.loop(Animated.sequence([Animated.delay(delay), timing(v, 1, 600), timing(v, 0, 600)])), [v, delay]);
  return (
    <Animated.View
      style={[
        styles.waveBar,
        { height, transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }] },
      ]}
    />
  );
}

function PulseDot({ index }) {
  const [v] = useState(() => new Animated.Value(0));
  useLoop(() => Animated.loop(Animated.sequence([Animated.delay(index * 200), timing(v, 1, 750), timing(v, 0, 750)])), [v, index]);
  const big = index === 1;
  return (
    <Animated.View
      style={{
        width: big ? 10 : 8,
        height: big ? 10 : 8,
        marginTop: big ? 0 : 1,
        borderRadius: 999,
        backgroundColor: big ? tw.red500 : "#441111",
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
      }}
    />
  );
}

export function VoiceListeningOverlay({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const [rotate] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [mic] = useState(() => new Animated.Value(0));
  const [text] = useState(() => new Animated.Value(0));
  useLoop(
    () =>
      visible
        ? Animated.parallel([
            Animated.loop(Animated.timing(rotate, { toValue: 1, duration: 20000, easing: Easing.linear, useNativeDriver: true })),
            Animated.loop(Animated.sequence([timing(pulse, 1, 1000), timing(pulse, 0, 1000)])),
            Animated.loop(Animated.sequence([timing(mic, 1, 750), timing(mic, 0, 750)])),
            Animated.loop(Animated.sequence([timing(text, 1, 1000), timing(text, 0, 1000)])),
          ])
        : Animated.delay(0),
    [visible, rotate, pulse, mic, text],
  );
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.voiceRoot}>
        <Pressable onPress={onClose} style={[styles.voiceBack, { top: insets.top + 24 }]}>
          <ArrowLeft size={24} color="rgba(255,255,255,0.5)" />
        </Pressable>

        <View style={styles.voiceStage}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              styles.dashedRing,
              { transform: [{ rotate: rotate.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] },
            ]}
          />
          <Animated.View
            style={[styles.innerRing, { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }]}
          />
          <View style={[styles.wing, { left: -40, justifyContent: "flex-end" }]}>
            {WAVE.map((h, i) => (
              <WaveBar key={`l-${i}`} height={h} delay={i * 100} />
            ))}
          </View>
          <View style={[styles.wing, { right: -40, justifyContent: "flex-start" }]}>
            {WAVE.map((h, i) => (
              <WaveBar key={`r-${i}`} height={h} delay={(8 - i) * 100} />
            ))}
          </View>
          <LinearGradient colors={["#2a2a2a", "#0a0a0a"]} style={styles.micButton}>
            <Animated.View style={{ transform: [{ scale: mic.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] }}>
              <Mic size={56} color={tw.red500} fill={tw.red500} strokeWidth={1} />
            </Animated.View>
          </LinearGradient>
        </View>

        <View style={{ alignItems: "center", gap: 16, paddingHorizontal: 24, marginTop: 16 }}>
          <Animated.View style={{ opacity: text.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }}>
            <Text style={{ fontSize: 22, fontWeight: "700", letterSpacing: 0.5, color: tw.red500 }}>Listening...</Text>
          </Animated.View>
          <Text style={{ fontSize: 15, lineHeight: 24, fontWeight: "500", color: tw.gray400, textAlign: "center", maxWidth: 200 }}>
            {"How can we help\nyou with your order?"}
          </Text>
        </View>

        <View style={{ flexDirection: "row", gap: 12, marginTop: 40 }}>
          {[0, 1, 2].map((i) => (
            <PulseDot key={i} index={i} />
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  offlineCard: { opacity: 0.75 },
  offlineChip: { backgroundColor: tw.gray400, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, alignSelf: "flex-start" },
  offlineChipText: { fontSize: 9, lineHeight: 14, fontWeight: "800", letterSpacing: 0.5, color: "#ffffff" },
  loaderCircle: { width: 64, height: 64, borderRadius: 999, borderWidth: 4, alignItems: "center", justifyContent: "center" },
  loaderDot: { position: "absolute", top: -8, width: 16, height: 16, borderRadius: 999 },
  placeholder: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", overflow: "hidden" },
  placeholderText: { fontSize: 15, lineHeight: 22 },
  modeSwitch: { marginTop: 16, flexDirection: "row", gap: 6, padding: 6, borderRadius: 22 },
  modePill: {
    position: "absolute",
    top: 6,
    bottom: 6,
    left: 6,
    borderRadius: 18,
    boxShadow: "0px 10px 22px -12px rgba(140,105,20,0.9)",
  },
  modeTab: { flex: 1, borderRadius: 18, paddingHorizontal: 8, paddingVertical: 12 },
  modeTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  modeSub: { fontSize: 10.5, lineHeight: 16, marginTop: 2, textAlign: "center" },
  sortButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6 },
  sortText: { fontSize: 13, lineHeight: 19.5 },
  sortList: { position: "absolute", width: 176, borderRadius: 16, borderWidth: 1, padding: 6 },
  sortOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  card: { flexDirection: "row", gap: 16, padding: 12, borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  clearBg: { backgroundColor: "transparent" },
  dishImage: { width: 96, height: 96, borderRadius: 16, overflow: "hidden" },
  pureVeg: { width: 16, height: 16, borderWidth: 1, padding: 1.5, backgroundColor: "#ffffff", borderRadius: 2, alignItems: "center", justifyContent: "center" },
  restPill: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, marginBottom: 4, backgroundColor: "#F6EDCF" },
  restPillText: { fontSize: 9, lineHeight: 13.5, fontWeight: "900", letterSpacing: 0.45, color: GOLD },
  restImage: { width: "38%", maxWidth: 170, aspectRatio: 1 / 0.92, borderRadius: 18, overflow: "hidden", flexShrink: 0 },
  offerTag: {
    position: "absolute",
    top: 8,
    left: 0,
    maxWidth: "95%",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "#0B0B0B",
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },
  offerText: { fontSize: 9, lineHeight: 13.5, fontWeight: "900", color: "#F3D27A", flexShrink: 1 },
  restBody: { flex: 1, minWidth: 0, paddingVertical: 4 },
  restName: { flex: 1, fontSize: 17, lineHeight: 23.4, fontWeight: "900" },
  vegChip: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: tw.green50,
  },
  vegDot: { width: 6, height: 6, borderRadius: 999, backgroundColor: tw.green600 },
  vegChipText: { fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: tw.green700 },
  restSub: { fontSize: 13, lineHeight: 19.5 },
  restMeta: { marginTop: "auto", paddingTop: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12.5, lineHeight: 18.75, fontWeight: "600" },
  sheetClose: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 10,
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  infoChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  sheetFooter: { padding: 16, borderTopWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  viewAdd: { paddingHorizontal: 32, paddingVertical: 14, borderRadius: 16 },
  voiceRoot: { flex: 1, backgroundColor: "#050505", alignItems: "center", justifyContent: "center" },
  voiceBack: { position: "absolute", left: 24, padding: 12, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.05)" },
  voiceStage: { width: 280, height: 280, alignItems: "center", justifyContent: "center", marginBottom: 48, marginTop: 40 },
  dashedRing: { borderRadius: 999, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(220,38,38,0.3)" },
  innerRing: { position: "absolute", top: 32, left: 32, right: 32, bottom: 32, borderRadius: 999, borderWidth: 1, borderColor: "rgba(220,38,38,0.8)" },
  wing: { position: "absolute", height: 96, width: 80, flexDirection: "row", alignItems: "center", gap: 6, opacity: 0.9 },
  waveBar: { width: 6, borderRadius: 999, backgroundColor: tw.red600, boxShadow: "0px 0px 8px rgba(220,38,38,0.6)" },
  micButton: {
    width: 144,
    height: 144,
    borderRadius: 999,
    borderWidth: 4,
    borderColor: "#111111",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 0px 0px 2px rgba(220,38,38,0.8), 0px 0px 60px rgba(220,38,38,0.3)",
  },
});
