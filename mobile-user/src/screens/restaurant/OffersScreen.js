// Port of Frontend/src/modules/Food/pages/user/Offers.jsx: a food-photo header with a warm
// gold glow ("Swaad deals"), then offer groups, admin coupons, or the empty state.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, BadgePercent, Clock, Sparkles, Star, Ticket } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPublicOffers } from "../../api";
import { RestaurantGridSkeleton } from "../../components/restaurant/Skeletons";
import { DEFAULT_HERO_IMAGE } from "../../components/shell/HomeHeroBackground";
import { AppImage, Button, ScalePressable, Screen, SxPulse, Text, toast, useDelayedLoading } from "../../components/ui";
import { useAppBack } from "../../navigation/back";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import { RUPEE } from "./lib";

const HERO_HEIGHT = 230;

export default function OffersScreen() {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const { width } = useWindowDimensions();
  const [offers, setOffers] = useState([]);
  const [groupedOffers, setGroupedOffers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const showSkeleton = useDelayedLoading(loading);

  const fetchOffers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getPublicOffers();
      const data = res?.data;
      if (data) {
        setOffers(data.allOffers || []);
        setGroupedOffers(data.groupedByOffer || {});
      }
    } catch (err) {
      const message = err?.message || "Failed to load offers";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOffers();
  }, [fetchOffers]);

  const groups = Object.entries(groupedOffers);
  const tileWidth = (width - 32 - 16) / 2;
  const gold = isDark ? "#E6C35C" : "#8C6914";

  return (
    <Screen background={isDark ? "#0a0a0a" : "#FAF8F3"} edges={[]} statusBarStyle="light">
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={[styles.hero, { height: HERO_HEIGHT + insets.top }]}>
          <Image source={DEFAULT_HERO_IMAGE} style={styles.heroImage} contentFit="cover" />
          <LinearGradient
            colors={["rgba(23,19,11,0.55)", "rgba(23,19,11,0.15)", "rgba(140,105,20,0.75)"]}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />
          <ScalePressable
            scaleTo={0.9}
            onPress={goBack}
            accessibilityLabel="Back"
            style={[styles.back, { top: insets.top + 16 }]}
          >
            <ArrowLeft size={20} color="#8C6914" />
          </ScalePressable>
          <View style={styles.heroText}>
            <View style={styles.dealsChip}>
              <Sparkles size={14} color="#8C6914" />
              <Text style={styles.dealsText}>SWAAD DEALS</Text>
            </View>
            <Text style={styles.heroTitle}>Great Offers</Text>
            <Text style={styles.heroSub}>Save big on your next meal!</Text>
          </View>
        </View>

        <View style={styles.content}>
          {showSkeleton ? <RestaurantGridSkeleton count={4} compact /> : null}

          {error && !loading ? (
            <View style={styles.errorBox}>
              <Text style={{ fontSize: 16, textAlign: "center", color: isDark ? "#ff6467" : tw.red500 }}>{error}</Text>
              <Button title="Retry" onPress={fetchOffers} style={{ marginTop: 16 }} />
            </View>
          ) : null}

          {!showSkeleton && !error ? (
            <>
              {groups.map(([offerText, dishes]) => (
                <View key={offerText}>
                  <View style={styles.groupTitleRow}>
                    <BadgePercent size={24} color={gold} />
                    <Text style={[styles.groupTitle, { color: gold }]}>{offerText}</Text>
                  </View>
                  <View style={styles.grid}>
                    {(dishes || []).slice(0, 8).map((dish) => (
                      <Pressable
                        key={dish.id}
                        style={{ width: tileWidth }}
                        onPress={() => router.push(`/restaurants/${dish.restaurantSlug}`)}
                      >
                        <View style={styles.dishImage}>
                          <AppImage
                            src={
                              dish.dishImage ||
                              dish.restaurantImage ||
                              "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=300&fit=crop"
                            }
                            width={tileWidth}
                            style={StyleSheet.absoluteFill}
                          />
                          <View style={styles.offerBadge}>
                            <Text style={styles.offerBadgeText}>{dish.offer}</Text>
                          </View>
                        </View>
                        <View style={styles.ratingRow}>
                          <View style={styles.rating}>
                            <Text style={styles.ratingText}>{dish.restaurantRating?.toFixed(1) || "0.0"}</Text>
                            <Star size={10} color="#ffffff" fill="#ffffff" />
                          </View>
                        </View>
                        <Text numberOfLines={1} style={[styles.dishRestaurant, { color: isDark ? tw.gray100 : tw.gray900 }]}>
                          {dish.restaurantName}
                        </Text>
                        <Text numberOfLines={1} style={[styles.dishName, { color: isDark ? tw.gray400 : tw.gray600 }]}>
                          {dish.dishName} - {RUPEE}
                          {dish.discountedPrice}
                        </Text>
                        <View style={styles.timeRow}>
                          <Clock size={12} color={isDark ? tw.gray400 : tw.gray500} />
                          <Text style={[styles.time, { color: isDark ? tw.gray400 : tw.gray500 }]}>{dish.deliveryTime}</Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}

              {groups.length === 0 && offers.length > 0 ? (
                <View style={styles.coupons}>
                  <Text style={[styles.couponsTitle, { color: isDark ? tw.gray100 : tw.gray900 }]}>Available Coupons</Text>
                  {offers.map((o, i) => (
                    <View
                      key={o.id || o.offerId || i}
                      style={[styles.coupon, { backgroundColor: isDark ? "#1a1a1a" : "#ffffff" }]}
                    >
                      <View style={styles.couponTop}>
                        <View>
                          <Text style={[styles.couponLabel, { color: isDark ? tw.slate400 : tw.slate500 }]}>Coupon</Text>
                          <Text style={[styles.couponCode, { color: gold }]}>{o.couponCode || "-"}</Text>
                        </View>
                        <View style={styles.titleBadge}>
                          <Text style={styles.titleBadgeText}>{o.title || "Offer"}</Text>
                        </View>
                      </View>
                      <Text style={[styles.couponRestaurant, { color: isDark ? "#cad5e2" : "#314158" }]}>
                        <Text style={[styles.couponRestaurant, styles.bold, { color: isDark ? "#cad5e2" : "#314158" }]}>
                          Restaurant:
                        </Text>{" "}
                        {o.restaurantName || "All Restaurants"}
                      </Text>
                      {o.endDate ? (
                        <Text style={[styles.couponLabel, { color: isDark ? tw.slate400 : tw.slate500 }]}>
                          Valid till: {new Date(o.endDate).toLocaleDateString()}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {offers.length === 0 && !loading ? (
                <View style={styles.empty}>
                  <SxPulse radius={24} duration={2600} style={styles.emptyIconWrap}>
                    <View style={[styles.emptyIcon, { backgroundColor: isDark ? "#2A2418" : "#F6EDCF" }]}>
                      <Ticket size={36} color={gold} />
                    </View>
                  </SxPulse>
                  <Text style={[styles.emptyTitle, { color: isDark ? "#ffffff" : tw.gray900 }]}>No offers live right now</Text>
                  <Text style={[styles.emptyText, { color: isDark ? tw.gray400 : tw.gray500 }]}>
                    New deals from your favourite restaurants will show up here as soon as they go live.
                  </Text>
                  <ScalePressable scaleTo={0.95} onPress={() => router.push("/restaurants")} style={styles.browse}>
                    <Text style={styles.browseText}>Browse restaurants</Text>
                  </ScalePressable>
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: "100%", overflow: "hidden", borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  heroImage: { ...StyleSheet.absoluteFill, transform: [{ scale: 1.05 }] },
  back: {
    position: "absolute",
    left: 16,
    zIndex: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)",
  },
  heroText: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 10, paddingHorizontal: 20, paddingBottom: 24 },
  dealsChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 9999,
    backgroundColor: "#F6EDCF",
    paddingHorizontal: 12,
    paddingVertical: 4,
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  dealsText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.55, color: "#8C6914" },
  heroTitle: {
    marginTop: 8,
    fontSize: 30,
    lineHeight: 37.5,
    fontWeight: "800",
    color: "#ffffff",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  heroSub: {
    fontSize: 14,
    fontWeight: "500",
    color: "rgba(255,255,255,0.9)",
    textShadowColor: "rgba(0,0,0,0.1)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  content: { paddingHorizontal: 16, paddingVertical: 24, gap: 24 },
  errorBox: { alignItems: "center", justifyContent: "center", paddingVertical: 80 },
  groupTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 16 },
  groupTitle: { fontSize: 20, fontWeight: "900", textAlign: "center", letterSpacing: 0.5 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  dishImage: {
    height: 128,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#ECE5D3",
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  offerBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "#F6EDCF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  offerBadgeText: { fontSize: 10, fontWeight: "700", color: "#5E4710" },
  ratingRow: { flexDirection: "row", marginBottom: 4 },
  rating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: tw.green600,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  ratingText: { fontSize: 12, fontWeight: "700", color: "#ffffff" },
  dishRestaurant: { fontSize: 14, fontWeight: "600" },
  dishName: { fontSize: 12, marginBottom: 4 },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  time: { fontSize: 12 },
  coupons: { gap: 16 },
  couponsTitle: { fontSize: 20, fontWeight: "700" },
  coupon: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#D4AF37",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 40,
    gap: 8,
    boxShadow: "0px 14px 30px -22px rgba(140,105,20,0.6)",
  },
  couponTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  couponLabel: { fontSize: 12 },
  couponCode: { fontSize: 18, fontWeight: "800", letterSpacing: 2.16 },
  titleBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9999, backgroundColor: "#F6EDCF" },
  titleBadgeText: { fontSize: 12, fontWeight: "700", color: "#8C6914" },
  couponRestaurant: { fontSize: 14 },
  bold: { fontWeight: "600" },
  empty: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24 },
  emptyIconWrap: { width: 80, height: 80, marginBottom: 16 },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 12px 26px -16px rgba(140,105,20,0.7)",
  },
  emptyTitle: { fontSize: 18, fontWeight: "700", textAlign: "center" },
  emptyText: { fontSize: 14, marginTop: 4, maxWidth: 320, textAlign: "center", lineHeight: 20 },
  browse: {
    marginTop: 20,
    height: 44,
    paddingHorizontal: 24,
    borderRadius: 9999,
    backgroundColor: "#8C6914",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 12px 24px -12px rgba(140,105,20,0.9)",
  },
  browseText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
});
