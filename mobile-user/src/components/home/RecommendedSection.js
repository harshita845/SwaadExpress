// Home.jsx "Top Restaurants" (the admin's recommended restaurants): heading with View All,
// then a horizontal, snapping row of cards (image carousel, gold rating chip, name,
// up to two cuisines, delivery time).
import { router } from "expo-router";
import { ChevronRight, Clock } from "lucide-react-native";
import { memo, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import { RestaurantImageCarousel } from "../restaurant-cards";
import { Text } from "../ui";
import { FadeInUp } from "./anim";

const GAP = 12;
const MEDIA_HEIGHT = 128;

function Card({ restaurant, width }) {
  const { isDark } = useTheme();
  const slug = restaurant.slug || restaurant.name.toLowerCase().replace(/\s+/g, "-");
  const rating = Number(restaurant.rating);
  const cuisineText =
    (Array.isArray(restaurant?.cuisines) && restaurant.cuisines.length > 0
      ? restaurant.cuisines.slice(0, 2).join(" • ")
      : restaurant?.cuisine) || "";
  return (
    <Pressable
      onPress={() => router.push(`/restaurants/${slug}`)}
      style={({ pressed }) => [
        styles.card,
        {
          width,
          backgroundColor: isDark ? "#1a1a1a" : "#ffffff",
          borderColor: isDark ? tw.gray800 : "#ECE5D3",
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <View style={[styles.media, { backgroundColor: tw.gray50 }]}>
        <RestaurantImageCarousel
          restaurant={restaurant}
          showRecommended={false}
          autoPlay
          swipe={false}
          height={MEDIA_HEIGHT}
          radiusStyle={styles.topRadius}
        />
        <View style={[styles.rating, rating > 0 ? styles.ratingOn : styles.ratingNew]} pointerEvents="none">
          <Text style={[styles.ratingText, rating > 0 ? styles.ratingTextOn : styles.ratingTextNew]}>
            {rating > 0 ? `★ ${rating.toFixed(1)}` : "NEW"}
          </Text>
        </View>
      </View>
      <View style={styles.body}>
        <Text numberOfLines={1} style={[styles.name, { color: isDark ? "#ffffff" : tw.gray900 }]}>
          {restaurant.name}
        </Text>
        {cuisineText ? (
          <Text numberOfLines={1} style={[styles.cuisine, { color: isDark ? tw.gray400 : tw.gray500 }]}>
            {cuisineText}
          </Text>
        ) : null}
        <View style={styles.timeRow}>
          <Clock size={14} color={isDark ? "#E6C35C" : "#8C6914"} />
          <Text style={[styles.time, { color: isDark ? "#E6C35C" : "#8C6914" }]}>
            {restaurant.deliveryTime || "Near & Fast"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function RecommendedSection({ restaurants }) {
  const { width: screenWidth } = useWindowDimensions();
  const { isDark } = useTheme();
  const scrollRef = useRef(null);
  const startedRef = useRef(false);
  if (!restaurants || restaurants.length === 0) return null;
  const cardWidth = (screenWidth - 32) * 0.64;
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: isDark ? "#ffffff" : tw.gray900 }]}>Top Restaurants</Text>
        <Pressable onPress={() => router.push("/restaurants")} style={styles.viewAll} hitSlop={6}>
          <Text style={[styles.viewAllText, { color: isDark ? tw.gray400 : tw.gray500 }]}>View All</Text>
          <ChevronRight size={16} color={isDark ? tw.gray400 : tw.gray500} />
        </Pressable>
      </View>
      {/* snap-x snap-mandatory with snap-start cards inside px-4: the browser rests the row on
          the first card's start, so it opens flush with the screen edge, as here. */}
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        snapToOffsets={restaurants.map((_, i) => 16 + i * (cardWidth + GAP))}
        decelerationRate="fast"
        onContentSizeChange={() => {
          if (startedRef.current) return;
          startedRef.current = true;
          scrollRef.current?.scrollTo({ x: 16, animated: false });
        }}
      >
        {restaurants.map((restaurant, index) => {
          const key = `recommended-${restaurant.mongoId || restaurant.id || restaurant.slug || index}`;
          const card = <Card restaurant={restaurant} width={cardWidth} />;
          return index < 6 ? (
            <FadeInUp key={key} delay={index * 50}>
              {card}
            </FadeInUp>
          ) : (
            <View key={key}>{card}</View>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default memo(RecommendedSection);

const styles = StyleSheet.create({
  section: { paddingTop: 4 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  heading: { fontSize: 18, fontWeight: "700", lineHeight: 28 },
  viewAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  viewAllText: { fontSize: 14, fontWeight: "600" },
  row: { gap: GAP, paddingHorizontal: 16, paddingBottom: 8 },
  card: { borderRadius: 20, overflow: "hidden", borderWidth: 1, boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
  media: { height: MEDIA_HEIGHT },
  topRadius: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  rating: {
    position: "absolute",
    bottom: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(212,175,55,0.3)",
    boxShadow: "0px 10px 15px -3px rgba(0,0,0,0.1), 0px 4px 6px -4px rgba(0,0,0,0.1)",
  },
  ratingOn: { backgroundColor: "rgba(11,11,11,0.85)" },
  ratingNew: { backgroundColor: "rgba(229,231,235,0.9)" },
  ratingText: { fontSize: 10, lineHeight: 15 },
  ratingTextOn: { color: "#F3D27A", fontWeight: "600" },
  ratingTextNew: { color: tw.gray600, fontWeight: "500" },
  body: { padding: 10 },
  name: { fontSize: 14, fontWeight: "600", letterSpacing: -0.35 },
  cuisine: { fontSize: 11, marginTop: 2 },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  time: { fontSize: 11, fontWeight: "700" },
});
