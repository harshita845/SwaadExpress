// Port of Frontend/src/modules/Food/pages/user/search/ProfessionalSearch.jsx (/search).
// Reads ?q=, ?cat= and ?voice=true (starts voice search once, then drops the param).
// With an empty query the backend returns the zone's restaurants ("Top Restaurant Results").
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, History, Mic, Search, Utensils, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPublicCategories, unifiedSearch } from "../../api";
import {
  DishResultCard,
  DishResultSheet,
  FadeInItem,
  PremiumLoader,
  RestaurantResultCard,
  RotatingPlaceholder,
  SearchModeSwitch,
  SortMenu,
  VoiceListeningOverlay,
} from "../../components/browse/SearchParts";
import HeroMediaStrip from "../../components/home/HeroMediaStrip";
import { useVoiceSearch } from "../../components/shell/useVoiceSearch";
import { AppImage, Button, Screen, Text, inputFont, toast } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { store } from "../../storage";
import { useTheme } from "../../theme/ThemeContext";
import { shadow, tw } from "../../theme/tokens";
import { calculateDistanceKm } from "./lib";

// Session caches for instant re-visits, as on web.
const sessionSearchCache = new Map();
const sessionCategoriesCache = new Map();

// Web scoped storage "search" / "professional-history" (localStorage).
const SEARCH_HISTORY_KEY = "search:professional-history";
const normalizeHistory = (list) => (Array.isArray(list) ? list.filter((i) => typeof i === "string").slice(0, 5) : []);

const PLACEHOLDER_WORDS = ["Burgers", "Biryani", "Pizza", "Thali", "Paneer", "Noodles"];

const GOLD = "#8C6914";
const LINE = "#ECE5D3";
const zinc = { 400: "#9f9fa9", 700: "#3f3f46", 800: "#27272a", 900: "#18181b", 950: "#09090b" };

// Category tiles: w-16 with gap-3, inside px-4 (snap-start).
const CAT_TILE = 64;
const CAT_GAP = 12;

const restaurantImage = (r) =>
  r.profileImage || r.image || (Array.isArray(r.images) && r.images[0]) || (Array.isArray(r.coverImages) && r.coverImages[0]) || null;
const dishImage = (r) => r.matchedDishImage || r.profileImage || r.image || (Array.isArray(r.images) && r.images[0]) || null;
const areaOf = (r) => r.location?.area || r.area || r.location?.city || r.city || "";
const minutesOf = (r) => {
  const m = String(r.estimatedDeliveryTime || "").match(/\d+/);
  return m ? Number(m[0]) : Number.POSITIVE_INFINITY;
};

// space-y-4 between result cards.
const ResultSeparator = () => <View style={{ height: 16 }} />;

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// Voice button: gold mic; while listening it sits on a gold tint and pulses (animate-pulse).
function MicButton({ isListening, onPress }) {
  const [o] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!isListening) {
      o.setValue(1);
      return undefined;
    }
    const ease = Easing.bezier(0.4, 0, 0.6, 1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.5, duration: 1000, easing: ease, useNativeDriver: true }),
        Animated.timing(o, { toValue: 1, duration: 1000, easing: ease, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isListening, o]);
  return (
    <Pressable
      accessibilityLabel="Voice search"
      onPress={onPress}
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      <Animated.View style={[styles.micBtn, isListening && { backgroundColor: "#F6EDCF" }, { opacity: o }]}>
        <Mic size={20} color={GOLD} />
      </Animated.View>
    </Pressable>
  );
}

// The category circles. snap-x snap-mandatory with snap-start tiles inside px-4: the browser rests
// the row on the first tile's start, so it opens flush with the screen edge, as here.
function CategoryRail({ categories, selectedId, onSelect }) {
  const { isDark } = useTheme();
  const scrollRef = useRef(null);
  const layouts = useRef({});
  const startedRef = useRef(false);
  const [railWidth, setRailWidth] = useState(0);

  // Keep the selected category centered in the slider.
  useEffect(() => {
    if (!selectedId || !railWidth) return undefined;
    const t = setTimeout(() => {
      const layout = layouts.current[selectedId];
      if (layout) scrollRef.current?.scrollTo({ x: Math.max(0, layout.x + layout.width / 2 - railWidth / 2), animated: true });
    }, 150);
    return () => clearTimeout(t);
  }, [selectedId, railWidth, categories]);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => setRailWidth(e.nativeEvent.layout.width)}
      onContentSizeChange={() => {
        if (startedRef.current || selectedId) return;
        startedRef.current = true;
        scrollRef.current?.scrollTo({ x: 16, animated: false });
      }}
      snapToOffsets={categories.map((_, i) => 16 + i * (CAT_TILE + CAT_GAP))}
      decelerationRate="fast"
      contentContainerStyle={{ gap: CAT_GAP, paddingVertical: 8, paddingHorizontal: 16 }}
      style={{ marginHorizontal: -16 }}
    >
      {categories.map((cat) => {
        const active = selectedId === cat._id;
        return (
          <Pressable
            key={cat._id}
            onPress={() => onSelect(cat._id)}
            onLayout={(e) => {
              layouts.current[cat._id] = e.nativeEvent.layout;
            }}
            style={({ pressed }) => [styles.catTile, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
          >
            <View style={[styles.catRing, active ? shadow.md : { borderWidth: 1, borderColor: LINE }]}>
              {active ? (
                <LinearGradient
                  colors={["#F3D27A", GOLD]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[StyleSheet.absoluteFill, { borderRadius: 999 }]}
                />
              ) : null}
              <View style={[styles.catInner, { backgroundColor: isDark ? zinc[950] : "#ffffff" }]}>
                <AppImage src={cat.image} width={64} style={StyleSheet.absoluteFill} />
              </View>
            </View>
            <Text numberOfLines={2} style={[styles.catLabel, { color: active ? GOLD : isDark ? zinc[400] : tw.gray600 }]}>
              {cat.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export default function SearchScreen() {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const { location: userCoords, zoneId } = useAppLocation();

  const [query, setQuery] = useState(typeof params.q === "string" ? params.q : "");
  const debouncedQuery = useDebounce(query, 500);
  const [results, setResults] = useState({ restaurants: [], dishes: [] });
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(typeof params.cat === "string" ? params.cat : null);
  const [history, setHistory] = useState([]);
  const [selectedDish, setSelectedDish] = useState(null);
  const [searchMode, setSearchMode] = useState("restaurants"); // "restaurants" | "items"
  const [sortBy, setSortBy] = useState("relevance");
  const [focused, setFocused] = useState(false);
  const historyRef = useRef(history);
  const inputRef = useRef(null);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const addToHistory = useCallback((term) => {
    const next = [term, ...historyRef.current.filter((h) => h !== term)].slice(0, 5);
    setHistory(next);
    store.set(SEARCH_HISTORY_KEY, normalizeHistory(next));
  }, []);

  const { isListening, startListening, stopListening } = useVoiceSearch(
    (transcript) => {
      setQuery(transcript);
      addToHistory(transcript);
    },
    {
      // No speech recognizer in this build (Expo Go): open the keyboard, which has its own mic.
      onUnavailable: () => {
        inputRef.current?.focus();
        toast("Tap the mic on your keyboard to search by voice", { id: "voice-search-fallback" });
      },
    },
  );

  // ?voice=true: start listening on the next tick, then drop the param.
  const voiceStartedRef = useRef(false);
  useEffect(() => {
    if (params.voice !== "true" || voiceStartedRef.current) return undefined;
    voiceStartedRef.current = true;
    const t = setTimeout(() => startListening(), 100);
    router.setParams({ voice: undefined });
    return () => clearTimeout(t);
  }, [params.voice, startListening]);

  // History and categories (per zone).
  useEffect(() => {
    let cancelled = false;
    store.get(SEARCH_HISTORY_KEY).then((stored) => {
      if (!cancelled) setHistory(normalizeHistory(stored));
    });
    const cacheKey = String(zoneId || "global");
    if (sessionCategoriesCache.has(cacheKey)) {
      setCategories(sessionCategoriesCache.get(cacheKey));
    } else {
      getPublicCategories(zoneId || null)
        .then((payload = {}) => {
          if (Array.isArray(payload?.categories) || Array.isArray(payload)) {
            const list = Array.isArray(payload.categories) ? payload.categories : payload;
            sessionCategoriesCache.set(cacheKey, list);
            if (!cancelled) setCategories(list);
          }
        })
        .catch((err) => console.warn("Failed to fetch categories", err));
    }
    return () => {
      cancelled = true;
    };
  }, [zoneId]);

  const userLat = userCoords?.latitude;
  const userLng = userCoords?.longitude;
  const performSearch = useCallback(
    async (searchTerm, catId) => {
      // Empty query: the backend returns the zone's restaurants.
      const cacheKey = `${searchTerm}-${catId}-${zoneId}`;
      if (sessionSearchCache.has(cacheKey)) {
        setResults(sessionSearchCache.get(cacheKey));
        return;
      }
      setLoading(true);
      try {
        const res = await unifiedSearch({ q: searchTerm, categoryId: catId || undefined, lat: userLat, lng: userLng, zoneId });
        if (res?.success) {
          const all = res.data?.restaurants || [];
          const parsed = {
            restaurants: all.filter((r) => r.matchType === "restaurant" || !r.matchType),
            dishes: all.filter((r) => r.matchType === "food"),
          };
          sessionSearchCache.set(cacheKey, parsed);
          setResults(parsed);
        }
      } catch (err) {
        console.warn("Search failed", err);
      } finally {
        setLoading(false);
      }
    },
    [userLat, userLng, zoneId],
  );

  useEffect(() => {
    performSearch(debouncedQuery, selectedCategoryId);
  }, [debouncedQuery, selectedCategoryId, performSearch]);

  const trending = categories.filter((cat) => cat.image).slice(0, 15);
  const showCategories = !query && trending.length > 0;

  const distanceOf = useCallback(
    (r) =>
      userLat && r.location?.coordinates
        ? calculateDistanceKm(userLat, userLng, r.location.coordinates[1], r.location.coordinates[0])
        : Number.POSITIVE_INFINITY,
    [userLat, userLng],
  );

  const sortList = useCallback(
    (list) => {
      const arr = [...list];
      if (sortBy === "rating") arr.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
      if (sortBy === "time") arr.sort((a, b) => minutesOf(a) - minutesOf(b));
      if (sortBy === "distance") arr.sort((a, b) => distanceOf(a) - distanceOf(b));
      return arr;
    },
    [sortBy, distanceOf],
  );

  // The Restaurants tab also lists restaurants that matched through one of their dishes.
  const restaurantList = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const r of [...results.restaurants, ...results.dishes]) {
      const key = String(r.originalRestaurantId || r.slug || r._id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(r);
    }
    return sortList(out);
  }, [results, sortList]);
  const dishList = useMemo(() => sortList(results.dishes), [results, sortList]);

  const handleVoiceSearch = () => (isListening ? stopListening() : startListening());

  const handleClear = () => {
    setQuery("");
    setSelectedCategoryId(null);
    setResults({ restaurants: [], dishes: [] });
  };

  const handleCategoryClick = (id) => setSelectedCategoryId((prev) => (prev === id ? null : id));

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.navigate("/");
  };

  const openRestaurant = (r, dishId) => {
    const slug = String(r.slug || r.originalRestaurantId || r._id);
    router.push({ pathname: "/restaurants/[slug]", params: dishId ? { slug, dish: String(dishId) } : { slug } });
  };

  const isRestaurants = searchMode === "restaurants";

  const renderResult = ({ item: r, index }) =>
    isRestaurants ? (
      <FadeInItem index={index} offset={16} stiffness={260}>
        <RestaurantResultCard
          r={r}
          imageUrl={restaurantImage(r)}
          area={areaOf(r)}
          distanceKm={distanceOf(r)}
          matchedDish={r.matchType === "food" ? r.matchedDish : null}
          onPress={() => openRestaurant(r)}
        />
      </FadeInItem>
    ) : (
      <FadeInItem index={index}>
        <DishResultCard r={r} query={query} imageUrl={dishImage(r)} onPress={() => setSelectedDish(r)} />
      </FadeInItem>
    );
  const resultCount = isRestaurants ? restaurantList.length : dishList.length;
  const title = isRestaurants ? (query || selectedCategoryId ? "Restaurant Results" : "Top Restaurant Results") : "Item Results";
  const ink = isDark ? "#ffffff" : tw.gray900;

  return (
    <Screen background={isDark ? zinc[950] : "#FAF8F3"}>
      <View style={[styles.header, { backgroundColor: isDark ? "rgba(9,9,11,0.9)" : "rgba(250,248,243,0.9)" }]}>
        <View style={styles.searchRow}>
          <Pressable
            accessibilityLabel="Back"
            onPress={goBack}
            style={({ pressed }) => [
              styles.backBtn,
              { backgroundColor: isDark ? zinc[800] : "#F6EDCF" },
              pressed && { backgroundColor: isDark ? zinc[800] : "#EEDBA0", transform: [{ scale: 0.9 }] },
            ]}
          >
            <ArrowLeft size={20} strokeWidth={2.5} color={GOLD} />
          </Pressable>

          <View
            style={[
              styles.searchBox,
              { backgroundColor: isDark ? zinc[900] : "#ffffff" },
              focused && styles.searchBoxFocused,
            ]}
          >
            <Search size={20} strokeWidth={2.5} color={GOLD} />
            <View style={styles.inputWrap}>
              {!query ? <RotatingPlaceholder words={PLACEHOLDER_WORDS} color={tw.gray400} /> : null}
              <TextInput
                ref={inputRef}
                autoFocus
                accessibilityLabel="Search dishes or restaurants"
                value={query}
                onChangeText={(text) => {
                  setQuery(text);
                  if (text && selectedCategoryId) setSelectedCategoryId(null);
                }}
                onSubmitEditing={() => {
                  if (query.trim()) addToHistory(query.trim());
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                returnKeyType="search"
                selectionColor={GOLD}
                cursorColor={GOLD}
                style={[styles.input, inputFont, { color: ink }]}
              />
            </View>
            {query ? (
              <Pressable accessibilityLabel="Clear search" onPress={handleClear} hitSlop={4} style={{ padding: 8 }}>
                <X size={16} color={tw.gray400} />
              </Pressable>
            ) : null}
            <View style={[styles.divider, { backgroundColor: isDark ? zinc[700] : LINE }]} />
            <MicButton isListening={isListening} onPress={handleVoiceSearch} />
          </View>
        </View>

        <SearchModeSwitch mode={searchMode} onChange={setSearchMode} />
      </View>

      <FlatList
        data={loading ? [] : isRestaurants ? restaurantList : dishList}
        extraData={searchMode}
        keyExtractor={(r) => `${searchMode}-${r._id}`}
        renderItem={renderResult}
        ItemSeparatorComponent={ResultSeparator}
        ListHeaderComponent={
          <>
            {/* Hero video / slides from the home page (admin's fest banners) */}
            <HeroMediaStrip style={{ marginTop: 4, marginBottom: 16 }} />

            {/* Recent searches */}
            {/* (mt-2 merges into the hero's mb-4) */}
            {!query && history.length > 0 ? (
              <View style={{ marginBottom: 16 }}>
                <Text style={styles.blockTitle}>RECENT SEARCHES</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 4 }}>
                  {history.map((term, i) => (
                    <Pressable
                      key={`${term}-${i}`}
                      onPress={() => {
                        setQuery(term);
                        setSelectedCategoryId(null);
                      }}
                      style={[
                        styles.historyChip,
                        shadow.base,
                        { backgroundColor: isDark ? zinc[900] : "#ffffff", borderColor: isDark ? zinc[800] : LINE },
                      ]}
                    >
                      <History size={14} color="#B8902A" />
                      <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "700", color: isDark ? zinc[400] : tw.gray600 }}>{term}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Categories */}
            {showCategories ? (
              <View style={{ marginBottom: 8 }}>
                <CategoryRail categories={trending} selectedId={selectedCategoryId} onSelect={handleCategoryClick} />
              </View>
            ) : null}

            {/* Results header + sort. Web block margins collapse: its mt-3 merges with the mb-4 of the
                hero / recent searches (16) or the categories' mb-2 (12 in all). */}
            <View style={[styles.resultsHead, { marginTop: showCategories ? 4 : 0 }]}>
              <Text numberOfLines={1} style={[styles.resultsTitle, { color: ink }]}>
                {title}
                <Text style={{ fontWeight: "500", color: tw.gray400 }}>{` (${resultCount})`}</Text>
              </Text>
              <SortMenu value={sortBy} onChange={setSortBy} />
            </View>

            {loading ? <PremiumLoader /> : null}
          </>
        }
        ListEmptyComponent={
          loading ? null : !isRestaurants && !query && !selectedCategoryId ? (
            /* Items tab before typing */
            <View style={{ alignItems: "center", justifyContent: "center", paddingVertical: 56 }}>
              <View style={[styles.emptyIcon, { width: 64, height: 64, marginBottom: 12 }]}>
                <Utensils size={28} color={GOLD} />
              </View>
              <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", marginBottom: 4, color: ink, textAlign: "center" }}>
                Search for a dish
              </Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: tw.gray500, textAlign: "center", maxWidth: 320 }}>
                Type a dish name like biryani, paneer or thali, or pick a category above.
              </Text>
            </View>
          ) : query || selectedCategoryId ? (
            /* Empty state */
            <View style={{ alignItems: "center", justifyContent: "center", paddingVertical: 64 }}>
              <View style={[styles.emptyIcon, { backgroundColor: isDark ? zinc[900] : "#F6EDCF" }]}>
                <Search size={32} color={GOLD} />
              </View>
              <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", marginBottom: 8, color: isDark ? "#ffffff" : tw.slate900, textAlign: "center" }}>
                {"We couldn't find any results"}
              </Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: tw.slate500, textAlign: "center", maxWidth: 320 }}>
                Maybe try searching for something else or check your spelling
              </Text>
              <Button
                variant="outline"
                title="Clear all filters"
                onPress={handleClear}
                style={{ marginTop: 24, borderRadius: 12, borderColor: "#B8902A" }}
                textStyle={{ color: GOLD }}
              />
            </View>
          ) : null
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={6}
        windowSize={7}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 + insets.bottom }}
      />

      <DishResultSheet
        dish={selectedDish}
        imageUrl={selectedDish ? dishImage(selectedDish) : null}
        onClose={() => setSelectedDish(null)}
        onViewAndAdd={() => {
          const dish = selectedDish;
          setSelectedDish(null);
          openRestaurant(dish, dish?.matchedDishId);
        }}
      />
      <VoiceListeningOverlay visible={isListening} onClose={stopListening} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, zIndex: 50 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBtn: { width: 48, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  searchBox: {
    flex: 1,
    height: 56,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "#B8902A",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    paddingRight: 8,
    boxShadow: "0px 10px 28px -14px rgba(140,105,20,0.75)",
  },
  searchBoxFocused: {
    boxShadow: "0px 0px 0px 4px rgba(212,175,55,0.22), 0px 10px 28px -14px rgba(140,105,20,0.75)",
  },
  inputWrap: { flex: 1, height: "100%", marginLeft: 12, justifyContent: "center" },
  input: {
    ...StyleSheet.absoluteFill,
    fontSize: 15,
    paddingVertical: 0,
    paddingHorizontal: 0,
    textAlignVertical: "center",
  },
  divider: { width: 1, height: 24, marginHorizontal: 4 },
  micBtn: { padding: 8, borderRadius: 999 },
  blockTitle: {
    fontSize: 11,
    lineHeight: 16.5,
    fontWeight: "900",
    letterSpacing: 1.1,
    color: tw.gray400,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  historyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  catTile: { width: CAT_TILE, alignItems: "center" },
  catRing: { width: 64, height: 64, borderRadius: 999, marginBottom: 6, padding: 2 },
  catInner: { flex: 1, borderRadius: 999, overflow: "hidden", borderWidth: 2, borderColor: "#FAF8F3" },
  catLabel: { width: "100%", paddingHorizontal: 2, fontSize: 10, lineHeight: 12.5, fontWeight: "700", textAlign: "center" },
  resultsHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  resultsTitle: { flexShrink: 1, minWidth: 0, fontSize: 17, lineHeight: 25.5, fontWeight: "900" },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    backgroundColor: "#F6EDCF",
  },
});
