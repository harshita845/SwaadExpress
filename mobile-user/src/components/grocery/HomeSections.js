// The blocks of grocery home, as the admin set them up (web: Grocery/user/sections.jsx).
import * as Clipboard from "expo-clipboard";
import { Check, Copy, Megaphone, Timer } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { groceryUser } from "../../api/grocery";
import Text from "../ui/Text";
import { toast } from "../ui/Toast";
import BannerCard from "./BannerCard";
import { formatDate, money, offerText } from "./format";
import { useQuery } from "./hooks";
import { bannerAction, openCategory, openList, openShop } from "./links";
import { useStore } from "./store";
import { Card, CategoryTile, GoldFill, INK, Picture, ProductGrid, ProductRow, Rating, SectionTitle, TileGrid, inkOn, usePalette, useTurns } from "./ui";

/** Banners that slide by themselves; a finger on them stops the sliding. */
function Banners({ section }) {
  const p = usePalette();
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  const { banners, autoplaySeconds } = section;
  const hero = section.type === "hero";
  const many = banners.length > 1;
  const w = Math.round((width - 32) * (hero ? 1 : 0.82));
  // Where the strip rests for each banner: in the middle of the screen, the first and last at the page's edge.
  const stops = useMemo(() => {
    const end = Math.max(0, 32 + banners.length * (w + 12) - 12 - width);
    return Array.from({ length: banners.length }, (_, i) => Math.min(end, Math.max(0, Math.round(i * (w + 12) + 16 - (width - w) / 2))));
  }, [banners.length, w, width]);
  const strip = useRef(null);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!many || held || !autoplaySeconds || still) return undefined;
    const delay = Math.min(autoplaySeconds, 2) * 1000;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active") return;
      const next = (at + 1) % stops.length;
      strip.current?.scrollTo({ x: stops[next], animated: true });
      setAt(next);
    }, delay);
    return () => clearInterval(timer);
  }, [many, held, autoplaySeconds, still, at, stops]);

  const settle = (x) => setAt(stops.reduce((best, stop, i) => (Math.abs(stop - x) < Math.abs(stops[best] - x) ? i : best), 0));

  return (
    <View>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToOffsets={stops}
        decelerationRate="fast"
        onScrollBeginDrag={() => setHeld(true)}
        onScrollEndDrag={() => setHeld(false)}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}
        style={{ marginHorizontal: -16 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      >
        {banners.map((banner, i) => {
          const action = bannerAction(banner);
          return (
            <Pressable
              key={banner._id || i}
              disabled={!action}
              onPress={action || undefined}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
              accessibilityRole={action ? "link" : undefined}
              accessibilityLabel={[banner.title, banner.subtitle].filter(Boolean).join(", ") || "Banner"}
            >
              <BannerCard banner={banner} width={w} big={hero} active={i === at} />
            </Pressable>
          );
        })}
      </ScrollView>
      {many ? (
        <View style={styles.dots} accessible accessibilityLabel={`Banner ${Math.min(at, banners.length - 1) + 1} of ${banners.length}`}>
          {banners.map((b, i) => (
            <View key={b._id || i} style={{ height: 6, borderRadius: 3, width: i === at ? 24 : 6, backgroundColor: i === at ? "#B8902A" : p.isDark ? "#3A3222" : "#D9CDAE" }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Notice({ messages, backgroundColor }) {
  const p = usePalette();
  const line = useTurns(messages, 4);
  const color = backgroundColor ? inkOn(backgroundColor) : p.text;
  return (
    <View style={[styles.notice, !backgroundColor && { borderWidth: 1, borderColor: p.isDark ? "#3A3222" : "#E6D39B", backgroundColor: p.isDark ? "#1F1A10" : "#FBF3DA", paddingHorizontal: 16, paddingVertical: 12 }]}>
      <Megaphone size={20} color={backgroundColor ? color : p.gold} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color }}>{line}</Text>
      </View>
    </View>
  );
}

const Row = ({ children, gap = 12, top = 0 }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: top, paddingBottom: 4, gap }}>
    {children}
  </ScrollView>
);

const couponStub = (c) => (c.type === "free_delivery" ? ["FREE", "DELIVERY"] : c.type === "percent" ? [`${c.value}%`, "OFF"] : [money(c.value), "OFF"]);

function Coupons({ coupons }) {
  const p = usePalette();
  const { coupon, setCoupon } = useStore();
  const pick = (code) => {
    setCoupon(code);
    Clipboard.setStringAsync(code).catch(() => {});
    toast.success(`${code} will be used in your cart`);
  };
  return (
    <Row gap={10} top={4}>
      {coupons.map((c) => {
        const worth = offerText(c);
        const [top, bottom] = couponStub(c);
        const on = coupon === c.code;
        const Mark = on ? Check : Copy;
        return (
          <Pressable key={c.code} onPress={() => pick(c.code)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Use coupon ${c.code}, ${worth}`} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <Card style={[styles.coupon, on && { borderColor: "#B8902A" }]}>
              <View pointerEvents="none" style={[styles.notch, { top: -8, backgroundColor: p.page, borderColor: p.border }]} />
              <View pointerEvents="none" style={[styles.notch, { bottom: -8, backgroundColor: p.page, borderColor: p.border }]} />
              <View style={styles.couponSide}>
                <GoldFill />
                <Text style={{ fontSize: 14, fontWeight: "900", color: INK, lineHeight: 14 }}>{top}</Text>
                <Text style={{ marginTop: 2, fontSize: 8, fontWeight: "800", letterSpacing: 0.8, color: INK, opacity: 0.8 }}>{bottom}</Text>
              </View>
              <View style={[styles.couponBody, { borderLeftColor: p.isDark ? "#3A3222" : "#E6D6A6" }]}>
                <View>
                  <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: "800", color: p.text }}>
                    {c.title || worth}
                  </Text>
                  <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 10.5, lineHeight: 14, color: p.soft }}>
                    {[c.title && worth, c.minOrder > 0 && `on orders above ${money(c.minOrder)}`, c.firstOrderOnly && "first order only", `until ${formatDate(c.endsAt)}`].filter(Boolean).join(", ")}
                  </Text>
                </View>
                <View style={styles.couponFoot}>
                  <View style={[styles.codePill, { backgroundColor: p.tint }]}>
                    <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: "800", letterSpacing: 0.525, color: p.gold }}>{c.code}</Text>
                    <Mark size={11} color={p.gold} />
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: "800", letterSpacing: 0.25, color: on ? p.green : p.gold }}>
                    {on ? "APPLIED ✓" : "APPLY"}
                  </Text>
                </View>
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Row>
  );
}

function Countdown({ endsAt, onEnd }) {
  const [left, setLeft] = useState(() => Math.max(0, new Date(endsAt) - Date.now()));
  const ended = useRef(onEnd);
  useEffect(() => {
    ended.current = onEnd;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.max(0, new Date(endsAt) - Date.now());
      setLeft(next);
      if (!next) {
        clearInterval(timer);
        ended.current?.();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);
  const s = Math.floor(left / 1000);
  const parts = [[Math.floor(s / 86400), "d"], [Math.floor(s / 3600) % 24, "h"], [Math.floor(s / 60) % 60, "m"], [s % 60, "s"]].filter(([n, unit]) => unit !== "d" || n > 0);
  return (
    <View style={styles.timer} accessible accessibilityRole="timer" accessibilityLabel={`Time left ${parts.map(([n, unit]) => `${n}${unit}`).join(" ")}`}>
      <Timer size={16} color={INK} />
      {parts.map(([n, unit]) => (
        <View key={unit} style={styles.timerPart}>
          <Text style={{ fontSize: 12, fontWeight: "800", color: "#F3D27A", fontVariant: ["tabular-nums"] }}>{`${String(n).padStart(2, "0")}${unit}`}</Text>
        </View>
      ))}
    </View>
  );
}

function Campaign({ campaign, onEnd, width }) {
  const p = usePalette();
  const open = () => openList({ campaignId: campaign._id, title: campaign.name });
  return (
    <View style={[styles.campaign, { backgroundColor: p.isDark ? "#18140D" : "#FAF3E0", borderColor: p.isDark ? "#3A301C" : "#E6D5A3", borderWidth: 1 }, width ? { width } : null]}>
      {campaign.bannerImage ? (
        <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={campaign.name}>
          <Picture src={campaign.bannerImage} fit="cover" width={380} style={{ width: "100%", aspectRatio: 16 / 6, borderRadius: 12 }} />
        </Pressable>
      ) : null}
      <View style={styles.campaignHead}>
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 140 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "800", lineHeight: 20, color: p.text }}>{campaign.name}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "500", color: p.soft }}>{campaign.description || offerText(campaign)}</Text>
        </View>
        <Countdown endsAt={campaign.endsAt} onEnd={onEnd} />
      </View>
      <ProductRow products={campaign.products} autoPlay />
      <Pressable onPress={open} hitSlop={8} accessibilityRole="button">
        <Text style={{ fontSize: 12, fontWeight: "800", color: p.gold, textDecorationLine: "underline" }}>See all</Text>
      </Pressable>
    </View>
  );
}

function CampaignCarousel({ campaigns, onEnd }) {
  const p = usePalette();
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  const cardWidth = Math.round(width - 32);
  const strip = useRef(null);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const many = campaigns.length > 1;

  useEffect(() => {
    if (!many || held || still) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active") return;
      const next = (at + 1) % campaigns.length;
      strip.current?.scrollTo({ x: next * (cardWidth + 12), animated: true });
      setAt(next);
    }, 1800);
    return () => clearInterval(timer);
  }, [many, held, still, at, campaigns.length, cardWidth]);

  if (!many) return <Campaign campaign={campaigns[0]} onEnd={onEnd} />;
  return (
    <View>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + 12}
        decelerationRate="fast"
        onScrollBeginDrag={() => setHeld(true)}
        onScrollEndDrag={() => setHeld(false)}
        onMomentumScrollEnd={(e) => setAt(Math.min(campaigns.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / (cardWidth + 12)))))}
        style={{ marginHorizontal: -16 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      >
        {campaigns.map((c) => (
          <Campaign key={c._id} campaign={c} onEnd={onEnd} width={cardWidth} />
        ))}
      </ScrollView>
      <View style={styles.campaignDots}>
        {campaigns.map((c, i) => (
          <View key={c._id} style={{ height: 6, borderRadius: 3, width: i === at ? 20 : 6, backgroundColor: i === at ? "#B8902A" : p.isDark ? "#3A3222" : "#D9CDAE" }} />
        ))}
      </View>
    </View>
  );
}

function BrandTile({ brand, width, index }) {
  const p = usePalette();
  const still = useReducedMotion();
  const sheen = useSharedValue(-1);
  const pressed = useSharedValue(0);

  useEffect(() => {
    if (still) {
      sheen.value = -1;
      return undefined;
    }
    sheen.value = withDelay(
      (index % 6) * 450,
      withRepeat(
        withSequence(
          withTiming(-1, { duration: 4600 }),
          withTiming(1.8, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(-1, { duration: 0 }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(sheen);
  }, [still, index, sheen]);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.08 }],
    borderColor: pressed.value > 0.2 ? "#D4AF37" : p.border,
  }));

  const imgStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pressed.value * 0.1 }, { translateY: -pressed.value * 2 }, { rotate: `${-pressed.value * 3}deg` }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sheen.value * width }, { skewX: "-20deg" }],
    opacity: sheen.value > -0.9 && sheen.value < 1.7 ? 0.5 : 0,
  }));

  return (
    <Pressable
      onPress={() => openList({ brand: brand.name })}
      onPressIn={() => {
        pressed.value = withSpring(1, { damping: 14, stiffness: 320 });
      }}
      onPressOut={() => {
        pressed.value = withSpring(0, { damping: 14, stiffness: 260 });
      }}
      accessibilityRole="button"
      accessibilityLabel={brand.name}
      style={{ width, alignItems: "center", gap: 6 }}
    >
      <Animated.View style={[styles.brandTile, { width, height: width, backgroundColor: p.isDark ? "#1C1810" : "#FFFDF6", padding: brand.image ? 8 : 0 }, cardStyle]}>
        <Animated.View style={[{ flex: 1 }, imgStyle]}>
          <Picture src={brand.image} style={{ flex: 1 }} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.brandSheen, { width: width * 0.42 }, sheenStyle]} />
      </Animated.View>
      <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: p.text }}>
        {brand.name}
      </Text>
    </Pressable>
  );
}

function Brands({ brands, grid }) {
  const { width: screen } = useWindowDimensions();
  const width = grid ? Math.floor((Math.min(screen, 600) - 32 - 30) / 4) : 72;
  const items = brands.map((b, i) => <BrandTile key={b._id} brand={b} width={width} index={i} />);
  return grid ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{items}</View> : <Row gap={10} top={4}>{items}</Row>;
}

function ShopCard({ shop }) {
  const p = usePalette();
  return (
    <Pressable onPress={() => openShop(shop)} accessibilityRole="button" accessibilityLabel={shop.shopName} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Card style={{ width: 240, overflow: "hidden" }}>
        <Picture src={shop.coverImage || shop.logo} fit="cover" width={300} style={{ height: 112, width: "100%" }} />
        <View style={{ padding: 12 }}>
          <View style={styles.between}>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: "700", color: p.text }}>
              {shop.shopName}
            </Text>
            <Rating value={shop.ratingAverage} />
          </View>
          <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, color: p.soft }}>
            {[shop.locality || shop.city, shop.distanceKm !== null && shop.distanceKm !== undefined && `${shop.distanceKm} km`].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}

function Frame({ section: { type, title, subtitle, backgroundColor, more }, children }) {
  const colour = backgroundColor || (type === "offer" ? "#F6EDCF" : "");
  return (
    <View style={colour ? { backgroundColor: colour, borderRadius: 24, padding: 16, overflow: "hidden" } : null}>
      {title ? <SectionTitle title={title} subtitle={subtitle} on={colour} onSeeAll={more ? () => openList(more) : undefined} /> : null}
      {children}
    </View>
  );
}

function Again({ section }) {
  const { place, signedIn, activeStore } = useStore();
  const { data } = useQuery(async () => (signedIn ? groceryUser.get("/again", { ...(place || {}), sellerId: activeStore?.sellerId }) : []), [signedIn, place, activeStore?.sellerId]);
  if (!data?.length) return null;
  return <Frame section={section}>{section.layout === "grid" ? <ProductGrid products={data} /> : <ProductRow products={data} />}</Frame>;
}

const BODY = {
  hero: (s) => <Banners section={s} />,
  banners: (s) => <Banners section={s} />,
  notice: (s) => <Notice messages={s.messages} backgroundColor={s.backgroundColor} />,
  coupons: (s) => <Coupons coupons={s.coupons} />,
  campaign: (s, reload) => <CampaignCarousel campaigns={s.campaigns} onEnd={reload} />,
  brands: (s) => <Brands brands={s.brands} grid={s.layout === "grid"} />,
  sellers: (s) => (
    <Row>
      {s.sellers.map((x) => (
        <ShopCard key={x._id} shop={x} />
      ))}
    </Row>
  ),
  categories: (s) =>
    s.layout === "grid" ? (
      <TileGrid categories={s.categories} columns={s.columns} inset={s.backgroundColor ? 32 : 0} onPick={openCategory} />
    ) : (
      <Row top={2}>
        {s.categories.map((c) => (
          <CategoryTile key={c._id} category={c} width={80} onPress={() => openCategory(c)} />
        ))}
      </Row>
    ),
};
const productsBody = (s) => (
  <>
    {s.image ? <Picture src={s.image} fit="cover" width={380} style={{ marginBottom: 12, width: "100%", aspectRatio: 16 / 6, borderRadius: 16 }} /> : null}
    {s.products?.length > 0 ? s.layout === "grid" ? <ProductGrid products={s.products} inset={s.backgroundColor || s.type === "offer" ? 32 : 0} /> : <ProductRow products={s.products} /> : null}
  </>
);

export default function Section({ section, reload }) {
  if (section.type === "again") return <Again section={section} />;
  return <Frame section={section}>{(BODY[section.type] || productsBody)(section, reload)}</Frame>;
}

const styles = StyleSheet.create({
  dots: { marginTop: 14, marginBottom: 6, flexDirection: "row", justifyContent: "center", gap: 8 },
  campaignDots: { marginTop: 12, marginBottom: 4, flexDirection: "row", justifyContent: "center", gap: 10 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16 },
  coupon: { width: 252, minHeight: 88, flexDirection: "row", overflow: "hidden", position: "relative" },
  couponSide: { width: 66, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  couponBody: { flex: 1, padding: 10, borderLeftWidth: 2, borderStyle: "dashed", justifyContent: "space-between" },
  couponFoot: { marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  codePill: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(184,144,42,0.6)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, flexShrink: 1 },
  notch: { position: "absolute", left: 58, width: 16, height: 16, borderRadius: 8, borderWidth: 1, zIndex: 2 },
  timer: { flexDirection: "row", alignItems: "center", gap: 4 },
  timerPart: { borderRadius: 6, backgroundColor: INK, paddingHorizontal: 6, paddingVertical: 4 },
  campaign: { borderRadius: 16, overflow: "hidden", padding: 14, gap: 12 },
  campaignHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  brandTile: { borderRadius: 16, borderWidth: 1, overflow: "hidden", position: "relative" },
  brandSheen: { position: "absolute", top: -16, bottom: -16, left: 0, backgroundColor: "rgba(243,210,122,0.45)" },
});
