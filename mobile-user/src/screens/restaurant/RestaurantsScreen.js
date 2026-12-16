// Port of Frontend/src/modules/Food/pages/user/restaurants/Restaurants.jsx ("All Restaurants"):
// a gold back button, the count of restaurants delivering here, and rounded cards with the
// photo on the left (rating chip, favourite heart) and name, area, cuisines, time and real
// distance on the right. The web Footer is desktop-only (hidden md:block) and is not rendered.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, Clock, Heart, MapPin, Star } from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RestaurantGridSkeleton } from "../../components/restaurant/Skeletons";
import { AppImage, GrayscaleLayer, ScalePressable, Screen, Text, grayscaleFilter, useDelayedLoading } from "../../components/ui";
import { getRestaurants } from "../../api";
import { getRestaurantAvailabilityStatus } from "../../components/restaurant-cards/restaurantAvailability";
import { useAppLogo } from "../../context/AppSettingsContext";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import { useAppBack } from "../../navigation/back";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import { calculateDistanceKm, normalizeImageUrl } from "./lib";

const pickRestaurantImage = (r) => {
  const candidates = [
    r?.coverImage?.url,
    r?.coverImage,
    ...(Array.isArray(r?.coverImages) ? r.coverImages.map((img) => img?.url || img) : []),
    ...(Array.isArray(r?.menuImages) ? r.menuImages.map((img) => img?.url || img) : []),
    r?.profileImage?.url,
    r?.profileImage,
  ];
  return normalizeImageUrl(candidates.find((v) => typeof v === "string" && v.trim()) || "");
};

function RestaurantRow({ restaurant }) {
  const { isDark } = useTheme();
  const { addFavorite, removeFavorite, isFavorite } = useProfile();
  const favorite = !restaurant.isBanned && isFavorite(restaurant.slug);
  const toggle = () => {
    if (restaurant.isBanned) return;
    if (favorite) removeFavorite(restaurant.slug);
    else
      addFavorite({
        slug: restaurant.slug,
        name: restaurant.name,
        cuisine: restaurant.cuisine,
        rating: restaurant.rating,
        deliveryTime: restaurant.deliveryTime,
        distance: restaurant.distance,
        priceRange: restaurant.priceRange,
        image: restaurant.image,
      });
  };
  const muted = isDark ? tw.gray400 : tw.gray500;
  return (
    <Pressable
      disabled={restaurant.isBanned}
      onPress={() => router.push(`/restaurants/${restaurant.slug}`)}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: isDark ? "#1a1a1a" : "#ffffff", borderColor: isDark ? tw.gray800 : "#ECE5D3" },
        pressed && { transform: [{ scale: 0.99 }] },
        restaurant.isOffline && { opacity: 0.75 },
        restaurant.isOffline && grayscaleFilter(),
      ]}
    >
      <View style={styles.row}>
        <View style={[styles.media, { backgroundColor: isDark ? tw.gray800 : tw.gray100 }]}>
          <AppImage src={restaurant.image || null} width={170} placeholderType="shop" style={StyleSheet.absoluteFill} />
          <View style={[styles.ratingChip, { backgroundColor: isDark ? "rgba(0,0,0,0.7)" : "rgba(255,255,255,0.95)" }]}>
            <Star size={12} color="#B8902A" fill="#B8902A" />
            <Text style={[styles.ratingText, { color: isDark ? "#ffffff" : tw.gray900 }]}>{restaurant.rating.toFixed(1)}</Text>
          </View>
          {!restaurant.isBanned ? (
            <ScalePressable
              scaleTo={0.9}
              onPress={toggle}
              accessibilityLabel={favorite ? "Remove from favourites" : "Save to favourites"}
              style={[styles.heart, { backgroundColor: isDark ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.95)" }]}
            >
              <Heart
                size={16}
                color={favorite ? tw.red500 : isDark ? tw.gray200 : tw.gray700}
                fill={favorite ? tw.red500 : "transparent"}
              />
            </ScalePressable>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text numberOfLines={2} style={[styles.name, { color: isDark ? "#ffffff" : tw.gray900 }]}>
              {restaurant.name}
            </Text>
            {restaurant.pureVeg ? (
              <View style={styles.pureVeg}>
                <View style={styles.pureVegDot} />
                <Text style={styles.pureVegText}>Pure Veg</Text>
              </View>
            ) : null}
          </View>
          {restaurant.area ? (
            <Text numberOfLines={1} style={[styles.sub, styles.mt4, { color: muted }]}>
              {restaurant.area}
            </Text>
          ) : null}
          <Text numberOfLines={1} style={[styles.sub, styles.mt2, { color: muted }]}>
            {restaurant.cuisinesText}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.meta}>
              <Clock size={14} color="#8C6914" />
              <Text style={[styles.metaText, { color: isDark ? tw.gray300 : tw.gray700 }]}>{restaurant.deliveryTime}</Text>
            </View>
            {restaurant.distance ? (
              <View style={styles.meta}>
                <MapPin size={14} color={tw.gray500} />
                <Text style={[styles.metaText, { color: tw.gray500 }]}>{restaurant.distance}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.ctaWrap}>
            {restaurant.isOffline ? (
              <View style={styles.offline}>
                <Text style={styles.offlineText}>Offline</Text>
              </View>
            ) : (
              <View style={styles.orderNow}>
                <Text style={styles.orderNowText}>Order Now</Text>
              </View>
            )}
          </View>
        </View>
      </View>
      {/* The web's "grayscale opacity-75" for a banned or closed restaurant. */}
      {restaurant.isOffline ? <GrayscaleLayer color={isDark ? "#1a1a1a" : "#ffffff"} /> : null}
    </Pressable>
  );
}

function EndOfList() {
  const { isDark } = useTheme();
  const logo = useAppLogo();
  const line = isDark ? ["transparent", "#27272a", "#3f3f46"] : ["transparent", tw.gray200, tw.gray300];
  return (
    // marginTop: the list wrapper's space-y-6; pt-10 pb-6 inside.
    <View style={{ marginTop: 24, paddingTop: 40, paddingBottom: 24, alignItems: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, width: "100%", maxWidth: 320 }}>
        <LinearGradient colors={line} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 1, flex: 1 }} />
        <View style={[styles.logoRing, { borderColor: isDark ? "rgba(39,39,42,0.6)" : tw.gray100 }]}>
          <View style={[styles.logoCircle, { backgroundColor: isDark ? "#18181b" : "#ffffff", borderColor: isDark ? "#27272a" : "rgba(229,231,235,0.9)" }]}>
            <AppImage
              src={logo || require("../../../assets/images/logo.png")}
              fallbackSrc={require("../../../assets/images/logo.png")}
              placeholderType="none"
              contentFit="contain"
              style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
            />
          </View>
        </View>
        <LinearGradient colors={line} start={{ x: 1, y: 0 }} end={{ x: 0, y: 0 }} style={{ height: 1, flex: 1 }} />
      </View>
      <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 1.1, marginTop: 12, color: isDark ? "#71717b" : tw.gray400 }}>
        {"THAT'S ALL FOR NOW"}
      </Text>
    </View>
  );
}

export default function RestaurantsScreen() {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const { location: userLocation, zoneId } = useAppLocation();
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading);
  const userLat = userLocation?.latitude;
  const userLng = userLocation?.longitude;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const params = { limit: 300, _ts: Date.now() };
        if (zoneId) params.zoneId = zoneId;
        const res = await getRestaurants(params);
        const list = res?.data?.restaurants || [];
        if (cancelled) return;
        const transformed = list.map((r) => {
          const slug = r?.slug || String(r?.name || "").toLowerCase().trim().replace(/\s+/g, "-");
          const isBanned = Boolean(
            r?.isBanned === true || r?.status === "banned" || (r?.status === "rejected" && /disabled by admin|banned/i.test(r?.rejectionReason || "")),
          );
          const cuisine = Array.isArray(r?.cuisines) && r.cuisines.length > 0 ? r.cuisines[0] : "Multi-cuisine";
          const cuisinesText =
            Array.isArray(r?.cuisines) && r.cuisines.length > 0 ? r.cuisines.slice(0, 3).join(" • ") : cuisine;
          // Real distance only: the server's value, else computed from the user's location, else hidden.
          const coords = r?.location?.coordinates;
          let distance = "";
          if (typeof r?.distance === "number") distance = `${r.distance.toFixed(1)} km`;
          else if (r?.distanceText) distance = r.distanceText;
          else if (Array.isArray(coords) && coords.length === 2 && userLat && userLng) {
            const km = calculateDistanceKm(userLat, userLng, coords[1], coords[0]);
            if (Number.isFinite(km)) distance = `${km.toFixed(1)} km`;
          }
          return {
            id: r?._id || r?.restaurantId || slug,
            isBanned,
            isOffline: isBanned || !getRestaurantAvailabilityStatus(r).isOpen,
            slug,
            name: r?.name || "Unknown Restaurant",
            cuisine,
            rating: Number(r?.rating || 0) || 4.5,
            deliveryTime: r?.estimatedDeliveryTime || (r?.estimatedDeliveryTimeMinutes ? `${r.estimatedDeliveryTimeMinutes} mins` : "25-30 mins"),
            distance,
            cuisinesText,
            area: r?.location?.area || r?.area || r?.city || "",
            pureVeg: Boolean(r?.pureVegRestaurant),
            priceRange: r?.priceRange || "$$",
            image: pickRestaurantImage(r),
          };
        });
        transformed.sort((a, b) => Number(a.isOffline) - Number(b.isOffline));
        setRestaurants(transformed);
      } catch {
        if (!cancelled) setRestaurants([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [zoneId, userLat, userLng]);

  const hasRestaurants = restaurants.length > 0;

  const header = (
    <View style={styles.header}>
      <ScalePressable
        scaleTo={0.9}
        onPress={goBack}
        accessibilityLabel="Back"
        style={[styles.back, { backgroundColor: isDark ? tw.gray800 : "#F6EDCF" }]}
      >
        <ArrowLeft size={20} color={isDark ? tw.gray100 : "#8C6914"} />
      </ScalePressable>
      <View>
        <Text style={[styles.title, { color: isDark ? "#ffffff" : tw.gray900 }]}>All Restaurants</Text>
        {hasRestaurants ? (
          <Text style={[styles.subtitle, { color: isDark ? tw.gray400 : tw.gray500 }]}>
            {restaurants.length} restaurants delivering to you
          </Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <Screen background={isDark ? "#0a0a0a" : "#FAF8F3"}>
      <FlatList
        data={showSkeleton || !hasRestaurants ? [] : restaurants}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item }) => <RestaurantRow restaurant={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
        ListHeaderComponent={
          <View>
            {header}
            {showSkeleton ? <RestaurantGridSkeleton count={4} /> : null}
            {!showSkeleton && !loading && !hasRestaurants ? (
              <View style={{ paddingVertical: 64, alignItems: "center" }}>
                <Text style={{ fontSize: 14, color: tw.gray500 }}>No restaurants available right now.</Text>
              </View>
            ) : null}
            {!showSkeleton && hasRestaurants ? <View style={{ height: 4 }} /> : null}
          </View>
        }
        ListFooterComponent={!showSkeleton && hasRestaurants ? <EndOfList /> : null}
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 16, paddingBottom: 16 + insets.bottom }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  back: { height: 44, width: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, lineHeight: 28, fontWeight: "700" },
  subtitle: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  card: { borderRadius: 24, borderWidth: 1, overflow: "hidden", padding: 12 },
  row: { flexDirection: "row", gap: 14 },
  media: { width: "38%", maxWidth: 170, aspectRatio: 1 / 0.95, borderRadius: 18, overflow: "hidden", flexShrink: 0 },
  ratingChip: {
    position: "absolute",
    bottom: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  ratingText: { fontSize: 11, lineHeight: 16.5, fontWeight: "700" },
  heart: {
    position: "absolute",
    top: 8,
    right: 8,
    height: 32,
    width: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  body: { flex: 1, minWidth: 0, paddingVertical: 4 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  name: { flexShrink: 1, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  pureVeg: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
    backgroundColor: tw.green50,
  },
  pureVegDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: tw.green600 },
  pureVegText: { fontSize: 10, lineHeight: 15, fontWeight: "700", color: tw.green700 },
  sub: { fontSize: 12, lineHeight: 16 },
  mt4: { marginTop: 4 },
  mt2: { marginTop: 2 },
  metaRow: { marginTop: "auto", paddingTop: 10, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  ctaWrap: { paddingTop: 10, flexDirection: "row" },
  offline: { backgroundColor: tw.gray400, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 6 },
  offlineText: { fontSize: 12, fontWeight: "600", color: "#ffffff" },
  orderNow: {
    height: 32,
    paddingHorizontal: 16,
    borderRadius: 9999,
    backgroundColor: "#F6EDCF",
    alignItems: "center",
    justifyContent: "center",
  },
  orderNowText: { fontSize: 12, fontWeight: "700", color: "#8C6914" },
  // ring-4 is an outline on the web: it takes no layout space.
  logoRing: { borderWidth: 4, borderRadius: 999, margin: -4 },
  logoCircle: { height: 56, width: 56, borderRadius: 999, borderWidth: 1, padding: 10, overflow: "hidden", boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
});
