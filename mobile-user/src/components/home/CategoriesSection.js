// Home.jsx "What's on your mind today?" (web L2282-2344): heading with View All, and the
// round category slider ("All" first, as a gold grid tile; the active item gets a gold ring
// and underline). Once stuck under the search row the web hides the heading and gives the
// bar a frosted white background; Home renders that compact copy in its sticky overlay (`stuck`).
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowDownUp, LayoutGrid } from "lucide-react-native";
import { memo, useCallback, useEffect, useRef } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { tw } from "../../theme/tokens";
import { AppImage, Text } from "../ui";
import { Shine } from "./anim";

const ITEM_WIDTH = 76;
const CIRCLE = 68;

const categoryPath = (category) =>
  category.slug === "all"
    ? "/under-250"
    : `/category/${category.slug || category.name.toLowerCase().replace(/\s+/g, "-")}`;

const CategoryItem = memo(function CategoryItem({ category, index, active, onSelectCategory }) {
  const { isDark } = useTheme();
  const isAll = category.slug === "all";
  const inner = (
    <View
      style={[
        styles.circle,
        { backgroundColor: isDark ? "#1a1a1a" : "#ffffff", borderColor: isDark ? "#0a0a0a" : "#FAF8F3" },
      ]}
    >
      {isAll ? (
        <View style={[styles.allTile, { backgroundColor: isDark ? "#2A2418" : "#F6EDCF" }]}>
          <LayoutGrid size={24} color={isDark ? "#F3D27A" : "#8C6914"} strokeWidth={2.2} />
        </View>
      ) : (
        <AppImage src={category.image} width={CIRCLE} style={StyleSheet.absoluteFill} />
      )}
      <View style={styles.glint} pointerEvents="none">
        <Shine width={CIRCLE} duration={2000} repeatDelay={3000 + index * 500} alpha={0.4} skew={-20} />
      </View>
    </View>
  );
  return (
    <Pressable
      onPress={() => {
        onSelectCategory?.(category.name);
        router.push(categoryPath(category));
      }}
      style={({ pressed }) => [styles.item, { transform: [{ scale: active ? 1.05 : pressed ? 0.95 : 1 }] }]}
    >
      {active ? (
        <LinearGradient colors={["#F3D27A", "#8C6914"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.ring, styles.ringActive]}>
          {inner}
        </LinearGradient>
      ) : (
        <View style={[styles.ring, styles.ringIdle]}>{inner}</View>
      )}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { color: active ? (isDark ? "#E6C35C" : "#8C6914") : isDark ? tw.gray100 : tw.gray900 },
        ]}
      >
        {category.name}
      </Text>
      <View style={[styles.underline, { backgroundColor: active ? "#8C6914" : "transparent" }]} />
    </Pressable>
  );
});

/**
 * categories: displayCategories (without "All"). selectedCategory: name. onSelectCategory(name).
 * offsetRef: a shared ref holding the horizontal offset, so the in-page and sticky copies
 * open at the same scroll position (syncKey re-applies it when a hidden copy is shown again).
 */
export function CategorySlider({ categories, selectedCategory, onSelectCategory, offsetRef, syncKey }) {
  const listRef = useRef(null);
  const data = [{ id: "all", name: "All", slug: "all" }, ...(categories || [])];
  const renderItem = useCallback(
    ({ item, index }) => (
      <CategoryItem
        category={item}
        index={index}
        active={selectedCategory === item.name}
        onSelectCategory={onSelectCategory}
      />
    ),
    [selectedCategory, onSelectCategory],
  );
  useEffect(() => {
    const x = offsetRef?.current || 0;
    listRef.current?.scrollToOffset({ offset: x, animated: false });
  }, [offsetRef, syncKey]);
  return (
    <FlatList
      ref={listRef}
      horizontal
      data={data}
      keyExtractor={(item, index) => String(item.id || index)}
      renderItem={renderItem}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.sliderContent}
      scrollEventThrottle={64}
      onScroll={(e) => {
        if (offsetRef) offsetRef.current = e.nativeEvent.contentOffset.x;
      }}
      initialNumToRender={12}
      style={styles.slider}
    />
  );
}

function CategoriesSection({ stuck = false, ...sliderProps }) {
  const { isDark } = useTheme();
  if (stuck) {
    return (
      <View
        style={[
          styles.stuck,
          {
            backgroundColor: isDark ? "rgba(10,10,10,0.95)" : "rgba(255,255,255,0.95)",
            borderBottomColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.5)",
          },
        ]}
      >
        <CategorySlider {...sliderProps} />
      </View>
    );
  }
  return (
    <View style={styles.section}>
      <View style={styles.headingRow}>
        <Text style={[styles.heading, { color: isDark ? "#ffffff" : tw.gray900 }]}>What&apos;s on your mind today?</Text>
        <LinearGradient
          colors={["rgba(212,175,55,0.5)", "rgba(212,175,55,0)"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.line}
        />
        <Pressable onPress={() => router.push("/under-250")} style={styles.viewAll} hitSlop={6}>
          <Text style={[styles.viewAllText, { color: isDark ? "#E6C35C" : "#8C6914" }]}>View All</Text>
          <ArrowDownUp size={12} color={isDark ? "#E6C35C" : "#8C6914"} style={styles.rot90} />
        </Pressable>
      </View>
      <CategorySlider {...sliderProps} />
    </View>
  );
}

export default memo(CategoriesSection);

const styles = StyleSheet.create({
  section: { paddingVertical: 10, gap: 12 },
  stuck: {
    paddingTop: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    boxShadow: "0px 4px 30px rgba(0,0,0,0.05)",
  },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  heading: { fontSize: 18, fontWeight: "700", lineHeight: 23, flexShrink: 1 },
  line: { height: 1, flex: 1 },
  viewAll: { flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 },
  viewAllText: { fontSize: 14, fontWeight: "700" },
  rot90: { transform: [{ rotate: "90deg" }] },
  slider: { flexGrow: 0 },
  sliderContent: { paddingHorizontal: 16, paddingBottom: 8, gap: 6 },
  item: { width: ITEM_WIDTH, alignItems: "center", gap: 6 },
  ring: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, padding: 3 },
  ringActive: { boxShadow: "0px 10px 22px -10px rgba(140,105,20,0.8)" },
  ringIdle: { boxShadow: "0px 6px 16px -8px rgba(23,19,11,0.45)" },
  circle: { flex: 1, borderRadius: CIRCLE / 2, overflow: "hidden", borderWidth: 2 },
  allTile: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  underline: { height: 3, width: 24, borderRadius: 9999 },
  glint: { ...StyleSheet.absoluteFill, overflow: "hidden", zIndex: 10 },
  label: { fontSize: 11, fontWeight: "800", textAlign: "center", lineHeight: 14, width: "100%", paddingHorizontal: 2 },
});
