// Products of one category, shop, campaign or brand (web: Grocery/user/pages/Products.jsx).
import { router, useLocalSearchParams } from "expo-router";
import { Store } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Text from "../../components/ui/Text";
import { groceryPublic } from "../../api/grocery";
import { FloatingCartBar, GroceryOff, GroceryScreen, useGroceryOff } from "../../components/grocery/frame";
import { useQuery } from "../../components/grocery/hooks";
import ProductList, { SortButton } from "../../components/grocery/ProductList";
import { useStore } from "../../components/grocery/store";
import { Chip, usePalette } from "../../components/grocery/ui";

const FILTERS = ["headerId", "categoryId", "subcategoryId", "sellerId", "campaignId", "brand", "sort", "q"];

export default function GroceryProductsScreen() {
  const p = usePalette();
  const { activeStore } = useStore();
  const off = useGroceryOff();
  const params = useLocalSearchParams();
  const [showAllStores, setShowAllStores] = useState(false);
  const title = params.title || "";
  const filters = Object.fromEntries(FILTERS.map((k) => [k, params[k]]).filter(([, v]) => v));
  const storeScoped = Boolean(activeStore?.sellerId && !filters.sellerId && !showAllStores);
  const effectiveFilters = storeScoped ? { ...filters, sellerId: activeStore.sellerId } : filters;
  const tree = useQuery(() => groceryPublic.get("/categories"), [], { cacheKey: "grocery:categories" });

  const headers = tree.data || [];
  const all = headers.flatMap((h) => [h, ...h.children, ...h.children.flatMap((c) => c.children)]);
  const byId = (id) => all.find((c) => c._id === id);
  const sub = byId(filters.subcategoryId);
  const category = byId(filters.categoryId) || (sub && byId(sub.parentId));
  const header = byId(filters.headerId);
  const group = category || header;
  const level = category ? "subcategoryId" : "categoryId";

  const change = (changes) => router.setParams(Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v || undefined])));
  // Choosing a subcategory keeps its category, so "All" leads back to it.
  const pick = (id) => change(category ? { categoryId: category._id, subcategoryId: id } : { categoryId: id, headerId: filters.headerId });

  const top = (
    <>
      {group?.children.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <Chip small on={!filters[level]} onPress={() => pick("")}>
            All
          </Chip>
          {group.children.map((c) => (
            <Chip small key={c._id} on={filters[level] === c._id} onPress={() => pick(c._id)}>
              {c.name}
            </Chip>
          ))}
        </ScrollView>
      ) : null}
      {activeStore?.sellerId && !filters.sellerId ? (
        <View style={[styles.scopeBar, { borderColor: p.border, backgroundColor: p.tint }]}>
          <View style={styles.scopeLabel}>
            <Store size={14} color={p.gold} />
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: p.text, flexShrink: 1 }}>
              {storeScoped ? `Showing items from ${activeStore.shopName || "your cart store"}` : "Showing items from all stores"}
            </Text>
          </View>
          <Pressable onPress={() => setShowAllStores((v) => !v)} hitSlop={8} accessibilityRole="button">
            <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold, textDecorationLine: "underline" }}>
              {storeScoped ? "Show all stores" : `Only ${activeStore.shopName || "cart store"}`}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {filters.sellerId ? <Text style={{ marginTop: -8, marginBottom: 16, fontSize: 12, color: p.soft }}>Everything this shop delivers to you</Text> : null}
    </>
  );

  return (
    <GroceryScreen
      scroll={off}
      title={title || group?.name || filters.brand || "Products"}
      action={off ? null : <SortButton value={filters.sort || ""} onChange={(sort) => change({ sort })} />}
      overlay={off ? null : <FloatingCartBar />}
    >
      {off ? <GroceryOff /> : <ProductList filters={effectiveFilters} header={top} bottom={112} />}
    </GroceryScreen>
  );
}

const styles = StyleSheet.create({
  scopeBar: { marginBottom: 16, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  scopeLabel: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
});
