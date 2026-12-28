// The grocery look (web: Grocery/user/ui.jsx): gold on warm white, dark mode included.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ChevronDown, Heart, Minus, Plus, ShoppingBasket, Star, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { ZoomIn, useReducedMotion } from "react-native-reanimated";
import { optimizedUrl, resolveMediaUrl } from "../ui/AppImage";
import { BottomSheet } from "../ui/Sheet";
import Text from "../ui/Text";
import { Skeleton as BaseSkeleton } from "../ui/primitives";
import { useTheme } from "../../theme/ThemeContext";
import { money } from "./format";
import { openProduct } from "./links";
import { useStore } from "./store";

export const GOLD = ["#FDF1C2", "#F7DF8D", "#EDD06B", "#E8C658"];
const GOLD_STOPS = [0, 0.35, 0.65, 1];
export const INK = "#17130B";

/** Dark or light text, whichever can be read on this "#RRGGBB" background. */
export function inkOn(hex) {
  const n = parseInt(String(hex || "").slice(1), 16);
  if (!Number.isFinite(n)) return INK;
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? INK : "#FFFFFF";
}

/** Lines that take turns: gives the one to show now. */
export function useTurns(list, seconds = 3) {
  const [turn, setTurn] = useState(0);
  const n = list?.length || 0;
  useEffect(() => {
    if (n < 2) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") setTurn((i) => i + 1);
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [n, seconds]);
  return n ? list[turn % n] : "";
}

/** Small jump when its `key` changes, like a count in the cart. */
export const Pop = ({ children, style }) => (
  <Animated.View entering={ZoomIn.duration(180)} style={style}>
    {children}
  </Animated.View>
);

/** Colours of the grocery screens for the current theme. */
export function usePalette() {
  const { isDark } = useTheme();
  return isDark
    ? {
        isDark,
        page: "#0a0a0a",
        card: "#151310",
        border: "#2A2418",
        divider: "#2A2418",
        text: "#ffffff",
        body: "#d1d5dc",
        soft: "#99a1af",
        gold: "#F3D27A",
        input: "#0F0D0A",
        tint: "rgba(140,105,20,0.2)",
        tintStrong: "rgba(140,105,20,0.25)",
        green: "#48c479",
        red: "#f87171",
        picture: "#1F1A10",
        skeleton: "#1C1810",
      }
    : {
        isDark,
        page: "#FAF8F3",
        card: "#ffffff",
        border: "#ECE5D3",
        divider: "#F0EADB",
        text: "#101828",
        body: "#4a5565",
        soft: "#6a7282",
        gold: "#8C6914",
        input: "#ffffff",
        tint: "#FBF7EB",
        tintStrong: "#F6EDCF",
        green: "#067647",
        red: "#dc2626",
        picture: "#F6F1E4",
        skeleton: "#EFE8D6",
      };
}

export function GoldFill({ style, radius = 0 }) {
  return (
    <LinearGradient
      colors={GOLD}
      locations={GOLD_STOPS}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }, style]}
      pointerEvents="none"
    />
  );
}

/**
 * A product or shop picture; a basket when there is none or it does not load. `padding` in the style keeps room around it.
 * `width`: how wide it is shown. That size is loaded, the original only if the small version fails; a big picture
 * starts with the small one from the list, which is already on the phone.
 */
export function Picture({ src, style, fit = "contain", label, width = 150 }) {
  const p = usePalette();
  const room = StyleSheet.flatten(style)?.padding || 0;
  const [broken, setBroken] = useState([]);
  const original = src ? resolveMediaUrl(src) : "";
  const uri = [optimizedUrl(original, width), original].find((u) => u && !broken.includes(u));
  const small = width > 150 ? optimizedUrl(original, 150) : "";
  if (!uri) {
    return (
      <View style={[{ backgroundColor: p.picture, alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]} accessibilityLabel={label}>
        <ShoppingBasket size={28} color="rgba(184,144,42,0.6)" />
      </View>
    );
  }
  return (
    <View style={[{ overflow: "hidden" }, style]}>
      <Image
        source={{ uri }}
        placeholder={small && small !== uri ? { uri: small } : null}
        style={{ position: "absolute", top: room, right: room, bottom: room, left: room }}
        contentFit={fit}
        placeholderContentFit={fit}
        transition={150}
        cachePolicy="memory-disk"
        recyclingKey={uri}
        accessibilityLabel={label}
        onError={() => setBroken((was) => [...was, uri])}
      />
    </View>
  );
}

export function Card({ style, children }) {
  const p = usePalette();
  return <View style={[{ backgroundColor: p.card, borderColor: p.border, borderWidth: 1, borderRadius: 16 }, style]}>{children}</View>;
}

/** Buttons: gold (main), line, quiet and danger. */
export function GButton({ tone = "gold", title, icon: Icon, busy, disabled, onPress, style, textStyle, big, accessibilityLabel }) {
  const p = usePalette();
  const tones = {
    gold: { fg: INK, bg: "transparent", border: "transparent" },
    line: { fg: p.gold, bg: "transparent", border: "rgba(184,144,42,0.6)" },
    quiet: { fg: p.isDark ? "#F3D27A" : "#7A5C12", bg: p.isDark ? "rgba(140,105,20,0.25)" : "#F6EDCF", border: "transparent" },
    danger: { fg: p.red, bg: "transparent", border: p.isDark ? "#7f1d1d" : "#fca5a5" },
  }[tone];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: tones.bg, borderColor: tones.border, borderWidth: tone === "line" || tone === "danger" ? 1 : 0 },
        big && { paddingVertical: 14 },
        { opacity: off ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}
    >
      {tone === "gold" ? <GoldFill radius={12} /> : null}
      {busy ? <ActivityIndicator size="small" color={tones.fg} /> : Icon ? <Icon size={16} color={tones.fg} /> : null}
      {title ? (
        <Text style={[{ color: tones.fg, fontWeight: "700", fontSize: big ? 16 : 14 }, textStyle]} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function Skeleton({ style }) {
  const p = usePalette();
  return <BaseSkeleton style={[{ backgroundColor: p.skeleton, borderRadius: 16 }, style]} />;
}

export function Spinner() {
  const p = usePalette();
  return (
    <View style={{ paddingVertical: 96, alignItems: "center" }}>
      <ActivityIndicator size="large" color={p.gold} accessibilityLabel="Loading" />
    </View>
  );
}

export function Empty({ icon: Icon = ShoppingBasket, title, text, children, style }) {
  const p = usePalette();
  return (
    <View style={[styles.empty, style]}>
      <View style={[styles.emptyIcon, { backgroundColor: p.isDark ? "rgba(140,105,20,0.2)" : "#F6EDCF" }]}>
        <Icon size={36} color={p.gold} />
      </View>
      <Text style={{ fontSize: 18, fontWeight: "700", color: p.text, textAlign: "center" }}>{title}</Text>
      {text ? <Text style={{ marginTop: 6, fontSize: 14, color: p.soft, textAlign: "center" }}>{text}</Text> : null}
      {children ? <View style={styles.emptyActions}>{children}</View> : null}
    </View>
  );
}

/** Shows loading, the error with a retry, or the content. */
export function Loaded({ query, skeleton = <Spinner />, children }) {
  if (query.data) return children(query.data);
  if (query.loading) return skeleton;
  return (
    <Empty title="Something went wrong" text={query.error}>
      <GButton title="Try again" onPress={query.retry} />
    </Empty>
  );
}

export function Rating({ value, count }) {
  const p = usePalette();
  if (!(value > 0)) return null;
  return (
    <View style={[styles.rating, { backgroundColor: "rgba(6,118,71,0.1)" }]}>
      <Star size={12} color={p.green} fill={p.green} />
      <Text style={{ fontSize: 11, fontWeight: "700", color: p.green }}>
        {value}
        {count > 0 ? <Text style={{ fontSize: 11, fontWeight: "500", color: p.green, opacity: 0.7 }}> ({count})</Text> : null}
      </Text>
    </View>
  );
}

export function Price({ price, mrp, big, compact }) {
  const p = usePalette();
  if (compact) {
    return (
      <View style={styles.priceCompact}>
        {mrp > price ? <Text style={{ textDecorationLine: "line-through", color: p.soft, fontSize: 10, lineHeight: 12 }}>{money(mrp)}</Text> : null}
        <Text style={{ fontWeight: "800", color: p.text, fontSize: 13, lineHeight: 16 }}>{money(price)}</Text>
      </View>
    );
  }
  return (
    <View style={styles.price}>
      <Text style={{ fontWeight: "800", color: p.text, fontSize: big ? 24 : 14 }}>{money(price)}</Text>
      {mrp > price ? <Text style={{ textDecorationLine: "line-through", color: p.soft, fontSize: big ? 14 : 12 }}>{money(mrp)}</Text> : null}
    </View>
  );
}

/** "Add", then − n +. `onMore` replaces both buttons (used to open the size chooser). */
export function Stepper({ quantity, max = 999, onChange, onMore, label = "", big, compact }) {
  const p = usePalette();
  const height = big ? 44 : compact ? 28 : 36;
  const minWidth = big ? 112 : compact ? (quantity ? 60 : 54) : 76;
  const radius = compact ? 8 : 12;
  const iconSize = compact ? 12 : 16;
  if (!quantity) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${label}`}
        onPress={onMore || (() => onChange(1))}
        style={({ pressed }) => [
          styles.add,
          { height, minWidth, borderRadius: radius, paddingHorizontal: compact ? 10 : 16, backgroundColor: p.isDark ? "rgba(140,105,20,0.15)" : "#FBF7EB", transform: [{ scale: pressed ? 0.95 : 1 }] },
        ]}
      >
        <Text style={{ fontSize: compact ? 11 : 13, fontWeight: "800", color: p.isDark ? "#F3D27A" : "#8C6914", letterSpacing: compact ? 0.275 : 0.325 }}>ADD</Text>
      </Pressable>
    );
  }
  const atMax = !onMore && quantity >= max;
  return (
    <View style={[styles.stepper, { height, minWidth, borderRadius: radius }]}>
      <GoldFill radius={radius} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Remove one ${label}`} hitSlop={compact ? 6 : 4} onPress={onMore || (() => onChange(quantity - 1))} style={[styles.stepButton, { height, width: compact ? 20 : 32 }]}>
        <Minus size={iconSize} color={INK} strokeWidth={3} />
      </Pressable>
      <Pop key={quantity}>
        <Text style={{ fontSize: compact ? 12 : 14, lineHeight: compact ? 18 : 20, fontWeight: "800", color: INK, minWidth: compact ? 14 : 16, textAlign: "center" }} accessibilityLiveRegion="polite">
          {quantity}
        </Text>
      </Pop>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add one ${label}`}
        accessibilityState={{ disabled: atMax }}
        disabled={atMax}
        hitSlop={compact ? 6 : 4}
        onPress={onMore || (() => onChange(quantity + 1))}
        style={[styles.stepButton, { height, width: compact ? 20 : 32, opacity: atMax ? 0.35 : 1 }]}
      >
        <Plus size={iconSize} color={INK} strokeWidth={3} />
      </Pressable>
    </View>
  );
}

/** A panel from the bottom with a title, a close button and an optional footer. */
export function Sheet({ visible = true, title, onClose, children, footer }) {
  const p = usePalette();
  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="88%" style={{ backgroundColor: p.card }}>
      <View style={[styles.sheetHead, { borderBottomColor: p.border }]}>
        <Text style={{ flex: 1, fontSize: 16, fontWeight: "700", color: p.text }} numberOfLines={1}>
          {title}
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={[styles.sheetClose, { backgroundColor: p.isDark ? "rgba(255,255,255,0.1)" : "#f3f4f6" }]}>
          <X size={16} color={p.isDark ? "#d1d5dc" : "#4a5565"} />
        </Pressable>
      </View>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={[styles.sheetFoot, { borderTopColor: p.border }]}>{footer}</View> : null}
    </BottomSheet>
  );
}

function VariantSheet({ product, onClose }) {
  const p = usePalette();
  const { quantities, setQuantity } = useStore();
  return (
    <Sheet title={product.name} onClose={onClose}>
      <View style={{ gap: 12 }}>
        {product.variants.map((v) => (
          <Card key={v._id} style={styles.variantRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: p.text }}>
                {v.name || "Standard"}
                {v.discountPercent > 0 ? <Text style={{ fontSize: 12, fontWeight: "700", color: p.green }}>{`  ${v.discountPercent}% off`}</Text> : null}
              </Text>
              <Price price={v.price} mrp={v.mrp} />
            </View>
            {v.inStock || quantities[v._id] ? (
              <Stepper label={`${product.name} ${v.name}`} quantity={quantities[v._id]} max={v.maxQuantity} onChange={(n) => setQuantity(product._id, v._id, n, product.seller)} />
            ) : (
              <Text style={{ fontSize: 12, fontWeight: "600", color: p.soft }}>Out of stock</Text>
            )}
          </Card>
        ))}
      </View>
    </Sheet>
  );
}

export function ProductCard({ product, width }) {
  const p = usePalette();
  const { quantities, setQuantity, wishlist, toggleWish, conflictSeq } = useStore();
  const [choosingAt, setChoosingAt] = useState(null);
  const choosing = choosingAt !== null && choosingAt === conflictSeq;
  const main = product.variants.find((v) => v.inStock) || product.variants[0];
  const many = product.variants.length > 1;
  const quantity = product.variants.reduce((sum, v) => sum + (quantities[v._id] || 0), 0);
  const wished = wishlist.has(product._id);
  if (!main) return null;
  return (
    <Card style={[styles.productCard, { width }]}>
      <Pressable onPress={() => openProduct(product._id)} accessibilityRole="button" accessibilityLabel={product.name}>
        <Picture src={product.image} label={product.name} style={[styles.productImage, { backgroundColor: "#ffffff", opacity: product.inStock ? 1 : 0.4 }]} />
      </Pressable>
      {main.discountPercent > 0 ? (
        <View style={styles.offBadge}>
          <GoldFill style={{ borderTopRightRadius: 6, borderBottomRightRadius: 6 }} />
          <Text style={{ fontSize: 9, lineHeight: 11, fontWeight: "800", color: INK }}>{main.discountPercent}% OFF</Text>
        </View>
      ) : null}
      <Pressable
        onPress={() => toggleWish(product._id)}
        accessibilityRole="button"
        accessibilityState={{ selected: wished }}
        accessibilityLabel={wished ? "Remove from wishlist" : "Save to wishlist"}
        hitSlop={6}
        style={[styles.heart, { backgroundColor: p.isDark ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.9)" }]}
      >
        <Pop key={String(wished)}>
        <Heart size={14} color={wished ? "#ef4444" : "#99a1af"} fill={wished ? "#ef4444" : "transparent"} />
        </Pop>
      </Pressable>
      <View style={styles.productBody}>
        <Pressable onPress={() => openProduct(product._id)}>
          <Text numberOfLines={2} style={{ fontSize: 12, fontWeight: "600", lineHeight: 15, color: p.text }}>
            {product.name}
          </Text>
        </Pressable>
        <Pressable disabled={!many} onPress={() => setChoosingAt(conflictSeq)} style={styles.sizeRow} accessibilityLabel={many ? "See all sizes" : undefined}>
          <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, color: p.soft, flexShrink: 1 }}>
            {main.name || product.brand}
          </Text>
          {many ? <ChevronDown size={12} color={p.soft} /> : null}
        </Pressable>
        {product.summary ? (
          <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 10.5, lineHeight: 13, color: p.soft }}>
            {product.summary}
          </Text>
        ) : null}
        <View style={styles.productFoot}>
          <Price compact price={main.price} mrp={main.mrp} />
          {product.inStock || quantity ? (
            <Stepper
              compact
              label={product.name}
              quantity={quantity}
              max={main.maxQuantity}
              onMore={many ? () => setChoosingAt(conflictSeq) : undefined}
              onChange={(n) => setQuantity(product._id, main._id, n, product.seller)}
            />
          ) : (
            <Text style={{ fontSize: 10, fontWeight: "600", color: p.soft }}>Out of stock</Text>
          )}
        </View>
      </View>
      {choosing ? <VariantSheet product={product} onClose={() => setChoosingAt(null)} /> : null}
    </Card>
  );
}

/** Width of one card in a two-column grid with 16 px sides and a 10 px gap. */
export function useGridWidth(inset = 0) {
  const { width } = useWindowDimensions();
  return Math.floor((Math.min(width, 600) - 32 - inset - 10) / 2);
}

/** `inset`: space already taken by a coloured frame around the grid. */
export function ProductGrid({ products, inset }) {
  const width = useGridWidth(inset);
  return (
    <View style={styles.grid}>
      {products.map((p) => (
        <ProductCard key={p._id} product={p} width={width} />
      ))}
    </View>
  );
}

export function ProductRow({ products, autoPlay = false }) {
  const still = useReducedMotion();
  const strip = useRef(null);
  const [held, setHeld] = useState(false);
  const offsetRef = useRef(0);
  const { width: screen } = useWindowDimensions();

  useEffect(() => {
    if (!autoPlay || held || still || products.length <= 2) return undefined;
    const contentWidth = 32 + products.length * 136 + (products.length - 1) * 10;
    const maxScroll = Math.max(0, contentWidth - screen);
    if (maxScroll <= 4) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active") return;
      const next = offsetRef.current + 146 >= maxScroll - 4 ? 0 : offsetRef.current + 146;
      offsetRef.current = next;
      strip.current?.scrollTo({ x: next, animated: true });
    }, 1600);
    return () => clearInterval(timer);
  }, [autoPlay, held, still, products.length, screen]);

  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      onScrollBeginDrag={() => setHeld(true)}
      onScrollEndDrag={() => setHeld(false)}
      onMomentumScrollEnd={(e) => {
        offsetRef.current = Math.max(0, e.nativeEvent.contentOffset.x);
      }}
      style={{ marginHorizontal: -16 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4, gap: 10 }}
    >
      {products.map((p) => (
        <ProductCard key={p._id} product={p} width={136} />
      ))}
    </ScrollView>
  );
}

export function GridSkeleton({ count = 6 }) {
  const width = useGridWidth();
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} style={{ width, height: 212 }} />
      ))}
    </View>
  );
}

/** `on` is the colour the admin put behind the section, if any. */
export function SectionTitle({ title, subtitle, onSeeAll, on }) {
  const p = usePalette();
  return (
    <View style={styles.sectionTitle}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 20, fontWeight: "700", lineHeight: 25, letterSpacing: -0.5, color: on ? inkOn(on) : p.text }}>{title}</Text>
        {subtitle ? <Text style={{ marginTop: 2, fontSize: 14, color: on ? inkOn(on) : p.soft }}>{subtitle}</Text> : null}
      </View>
      {onSeeAll ? (
        <Pressable onPress={onSeeAll} hitSlop={8} accessibilityRole="button">
          <Text style={{ fontSize: 14, fontWeight: "700", color: on ? inkOn(on) : p.gold }}>See all</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function CategoryTile({ category, onPress, width }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ width, alignItems: "center", gap: 6, transform: [{ scale: pressed ? 0.94 : 1 }] })} accessibilityRole="button" accessibilityLabel={category.name}>
      <View style={{ width, height: width, borderRadius: width / 2, borderWidth: 1, borderColor: p.border, backgroundColor: "#ffffff", overflow: "hidden", padding: Math.round(width * 0.16) }}>
        <Picture src={category.image || category.icon} style={{ flex: 1 }} />
      </View>
      <Text numberOfLines={2} style={{ fontSize: 11, fontWeight: "600", lineHeight: 14, textAlign: "center", color: p.isDark ? "#e5e7eb" : "#1e2939" }}>
        {category.name}
      </Text>
    </Pressable>
  );
}

/** Four tiles a row with 16 px sides and 12 px gaps. */
export function useTileWidth(columns = 4, inset = 0) {
  const { width } = useWindowDimensions();
  return Math.floor((Math.min(width, 600) - 32 - inset - 12 * (columns - 1)) / columns);
}

export function TileGrid({ categories, onPick, columns = 4, inset }) {
  const width = useTileWidth(columns, inset);
  return (
    <View style={styles.tiles}>
      {categories.map((c) => (
        <CategoryTile key={c._id} category={c} width={width} onPress={() => onPick(c)} />
      ))}
    </View>
  );
}

/** A round pill that can be on (gold) or off. */
export function Chip({ on, onPress, children, small }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(on) }}
      style={[
        styles.chip,
        small ? { paddingHorizontal: 14, paddingVertical: 6 } : { paddingHorizontal: 16, paddingVertical: 8 },
        { borderColor: on ? "transparent" : p.border, backgroundColor: on ? "transparent" : p.card },
      ]}
    >
      {on ? <GoldFill radius={999} /> : null}
      <Text style={{ fontSize: small ? 12 : 13, fontWeight: "700", color: on ? INK : p.isDark ? "#d1d5dc" : "#4a5565" }}>{children}</Text>
    </Pressable>
  );
}

/** A choice with a round mark on the right (payment, reasons). */
export function Choice({ icon: Icon, title, note, on, disabled, onPress }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: Boolean(on), disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, { borderColor: on ? "#B8902A" : p.border, backgroundColor: on ? p.tint : "transparent", opacity: disabled ? 0.45 : 1 }]}
    >
      {Icon ? <Icon size={16} color={p.gold} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>{title}</Text>
        {note ? <Text style={{ fontSize: 12, color: p.soft }}>{note}</Text> : null}
      </View>
      <View style={[styles.radio, on ? { borderWidth: 5, borderColor: "#B8902A" } : { borderColor: p.isDark ? "#4a5565" : "#d1d5dc" }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, overflow: "hidden" },
  empty: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 64, alignSelf: "center", maxWidth: 384 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  emptyActions: { marginTop: 20, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, alignSelf: "flex-start" },
  price: { flexDirection: "row", alignItems: "baseline", columnGap: 6 },
  priceCompact: { flexShrink: 1, minWidth: 0 },
  add: { borderRadius: 12, borderWidth: 1, borderColor: "#B8902A", paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 12, overflow: "hidden" },
  stepButton: { width: 32, alignItems: "center", justifyContent: "center" },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, paddingHorizontal: 20, paddingVertical: 16 },
  sheetClose: { borderRadius: 999, padding: 6 },
  sheetFoot: { borderTopWidth: 1, padding: 16 },
  variantRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12 },
  productCard: { overflow: "hidden" },
  productImage: { width: "100%", aspectRatio: 4 / 3, padding: 6 },
  offBadge: { position: "absolute", left: 0, top: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden", borderTopRightRadius: 6, borderBottomRightRadius: 6 },
  heart: { position: "absolute", right: 6, top: 6, borderRadius: 999, padding: 4 },
  productBody: { flex: 1, padding: 8, paddingTop: 6 },
  sizeRow: { marginTop: 2, minHeight: 16, flexDirection: "row", alignItems: "center", gap: 2 },
  productFoot: { marginTop: "auto", paddingTop: 6, flexDirection: "row", flexWrap: "nowrap", alignItems: "flex-end", justifyContent: "space-between", gap: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  sectionTitle: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 12 },
  chip: { borderRadius: 999, borderWidth: 1, overflow: "hidden" },
  choice: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, padding: 10 },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
});
