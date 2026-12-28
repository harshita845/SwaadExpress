// Grocery search (web: Grocery/user/pages/Search.jsx).
import { History, Mic, Search as SearchIcon, Store, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Text from "../../components/ui/Text";
import { fontFamilyByWeight } from "../../theme/tokens";
import { useVoiceSearch } from "../../components/shell/useVoiceSearch";
import { groceryPublic } from "../../api/grocery";
import { store } from "../../storage";
import { GroceryOff, GroceryScreen, PAGE_TOP, useGroceryOff } from "../../components/grocery/frame";
import { useQuery } from "../../components/grocery/hooks";
import { openCategory, openList } from "../../components/grocery/links";
import ProductList, { SortButton } from "../../components/grocery/ProductList";
import { useStore } from "../../components/grocery/store";
import { Empty, ProductRow, SectionTitle, usePalette } from "../../components/grocery/ui";

const KEY = "grocery_searches";

function Pill({ onPress, children }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.pill, { borderColor: p.border, backgroundColor: p.card }]}>
      {children}
    </Pressable>
  );
}

function Matches({ q, sellerId }) {
  const p = usePalette();
  const { place } = useStore();
  const { data } = useQuery(() => groceryPublic.get("/search/suggestions", { q, ...place, sellerId }), [q, place, sellerId]);
  if (!data?.categories.length && !data?.brands.length) return null;
  return (
    <View style={[styles.matches, { marginBottom: 16 }]}>
      {data.categories.map((c) => (
        <Pill key={c._id} onPress={() => openCategory(c)}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: p.text }}>{c.name}</Text>
          <Text style={{ fontSize: 12, fontWeight: "600", color: p.gold }}>category</Text>
        </Pill>
      ))}
      {data.brands.map((b) => (
        <Pill key={b._id} onPress={() => openList({ brand: b.name })}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: p.text }}>{b.name}</Text>
          <Text style={{ fontSize: 12, fontWeight: "600", color: p.gold }}>brand</Text>
        </Pill>
      ))}
    </View>
  );
}

function Popular({ sellerId }) {
  const { place } = useStore();
  const { data } = useQuery(() => groceryPublic.get("/products", { ...place, limit: 12, inStock: true, sellerId }), [place, sellerId]);
  return data?.items.length ? (
    <View>
      <SectionTitle title="Popular near you" />
      <ProductRow products={data.items} />
    </View>
  ) : null;
}

export default function GrocerySearchScreen() {
  const p = usePalette();
  const { settings, activeStore } = useStore();
  const off = useGroceryOff();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("");
  const [showAllStores, setShowAllStores] = useState(false);
  const [past, setPast] = useState([]);
  const input = useRef(null);
  const { isListening, startListening } = useVoiceSearch((words) => setText(words), { onUnavailable: () => input.current?.focus() });
  const storeScoped = Boolean(activeStore?.sellerId && !showAllStores);
  const scopedSellerId = storeScoped ? activeStore.sellerId : "";

  useEffect(() => {
    store.get(KEY, []).then((saved) => setPast(Array.isArray(saved) ? saved : []));
  }, []);
  // The search runs shortly after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim();
      if (next === q) return;
      setQ(next.length > 1 ? next : "");
      if (next.length <= 1) setSort("");
    }, 350);
    return () => clearTimeout(timer);
  }, [text, q]);
  useEffect(() => {
    if (q.length < 3) return undefined;
    const timer = setTimeout(
      () =>
        setPast((now) => {
          const next = [q, ...now.filter((item) => !q.toLowerCase().startsWith(item.toLowerCase()))].slice(0, 8);
          store.set(KEY, next);
          return next;
        }),
      1500,
    );
    return () => clearTimeout(timer);
  }, [q]);

  const box = (
    <View style={[styles.box, { backgroundColor: p.isDark ? "#151310" : "#ffffff" }]}>
      <SearchIcon size={20} color={p.gold} strokeWidth={2.4} />
      <TextInput
        ref={input}
        autoFocus
        value={text}
        onChangeText={setText}
        placeholder={settings?.searchHints?.length ? `Search for ${settings.searchHints.slice(0, 3).join(", ")}` : "Search groceries"}
        placeholderTextColor="#99a1af"
        returnKeyType="search"
        accessibilityLabel="Search groceries"
        selectionColor="#B8902A"
        style={[styles.input, { color: p.text }]}
      />
      {text ? (
        <Pressable
          onPress={() => {
            setText("");
            input.current?.focus();
          }}
          accessibilityRole="button"
          accessibilityLabel="Clear"
          hitSlop={8}
        >
          <X size={16} color="#99a1af" />
        </Pressable>
      ) : null}
      <Pressable onPress={startListening} accessibilityRole="button" accessibilityLabel="Search by voice" hitSlop={8}>
        <Mic size={20} color={isListening ? "#ef4444" : p.gold} />
      </Pressable>
    </View>
  );

  if (off) {
    return (
      <GroceryScreen title="Search" back="/grocery">
        <GroceryOff />
      </GroceryScreen>
    );
  }

  return (
    <GroceryScreen title="Search" back="/grocery" scroll={false} action={q ? <SortButton value={sort} onChange={setSort} /> : null}>
      <View style={{ paddingHorizontal: 16, paddingTop: PAGE_TOP, paddingBottom: 16 }}>{box}</View>
      {activeStore?.sellerId ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
          <View style={[styles.scopeBar, { borderColor: p.border, backgroundColor: p.tint }]}>
            <View style={styles.scopeLabel}>
              <Store size={14} color={p.gold} />
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: p.text, flexShrink: 1 }}>
                {storeScoped ? `Searching in ${activeStore.shopName || "your cart store"}` : "Searching all stores"}
              </Text>
            </View>
            <Pressable onPress={() => setShowAllStores((v) => !v)} hitSlop={8} accessibilityRole="button">
              <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold, textDecorationLine: "underline" }}>
                {storeScoped ? "Show all stores" : `Only ${activeStore.shopName || "cart store"}`}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {q ? (
        <ProductList
          filters={{ q, sort, ...(scopedSellerId ? { sellerId: scopedSellerId } : {}) }}
          top={0}
          header={<Matches q={q} sellerId={scopedSellerId} />}
          empty={<Empty icon={SearchIcon} title={`Nothing found for "${q}"`} text={storeScoped ? `No matches in ${activeStore?.shopName || "your cart store"}. Try showing all stores.` : "Check the spelling, or try a shorter word."} />}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 28 }} keyboardShouldPersistTaps="handled">
          {past.length > 0 ? (
            <View>
              <View style={styles.pastHead}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: p.text }}>Recent searches</Text>
                <Pressable
                  onPress={() => {
                    store.remove(KEY);
                    setPast([]);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold }}>Clear</Text>
                </Pressable>
              </View>
              <View style={styles.matches}>
                {past.map((item) => (
                  <Pill key={item} onPress={() => setText(item)}>
                    <History size={14} color="#99a1af" />
                    <Text style={{ fontSize: 12, fontWeight: "600", color: p.text }}>{item}</Text>
                  </Pill>
                ))}
              </View>
            </View>
          ) : null}
          {settings?.searchHints?.length ? (
            <View>
              <Text style={{ fontSize: 14, fontWeight: "700", color: p.text, marginBottom: 8 }}>Popular searches</Text>
              <View style={styles.matches}>
                {settings.searchHints.map((hint) => (
                  <Pill key={hint} onPress={() => setText(hint)}>
                    <SearchIcon size={14} color={p.gold} />
                    <Text style={{ fontSize: 12, fontWeight: "600", color: p.text }}>{hint}</Text>
                  </Pill>
                ))}
              </View>
            </View>
          ) : null}
          <Popular sellerId={scopedSellerId} />
        </ScrollView>
      )}
    </GroceryScreen>
  );
}

const styles = StyleSheet.create({
  box: { height: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1.5, borderColor: "rgba(212,175,55,0.8)", paddingHorizontal: 16 },
  input: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: fontFamilyByWeight["500"], paddingVertical: 0 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  matches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pastHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  scopeBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  scopeLabel: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 },
});
