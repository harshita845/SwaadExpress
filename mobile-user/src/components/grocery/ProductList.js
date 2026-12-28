// A product list that grows with "Show more" (web: ProductList in Grocery/user/pages/Products.jsx),
// and the sort chooser. `filters` is sent to the server as it is.
import { Check, ChevronDown } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { groceryPublic } from "../../api/grocery";
import { PAGE_TOP } from "./frame";
import { useStore } from "./store";
import { Empty, GButton, GridSkeleton, ProductCard, Sheet, useGridWidth, usePalette } from "./ui";

export const SORTS = [
  ["", "Popular"],
  ["price_low", "Price: low to high"],
  ["price_high", "Price: high to low"],
  ["discount", "Biggest discount"],
  ["rating", "Top rated"],
  ["newest", "Newest"],
];
const PAGE = 30;

export function SortButton({ value, onChange }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const label = SORTS.find(([key]) => key === value)?.[1] || "Popular";
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Sort products: ${label}`}
        style={[styles.sort, { borderColor: p.border, backgroundColor: p.card }]}
      >
        <Text numberOfLines={1} style={{ maxWidth: 130, fontSize: 12, lineHeight: 18, fontWeight: "700", color: p.isDark ? "#e5e7eb" : "#364153" }}>
          {label}
        </Text>
        <ChevronDown size={14} color={p.isDark ? "#e5e7eb" : "#364153"} />
      </Pressable>
      {open ? (
        <Sheet title="Sort by" onClose={() => setOpen(false)}>
          {SORTS.map(([key, text]) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ checked: key === value }}
              onPress={() => {
                setOpen(false);
                onChange(key);
              }}
              style={[styles.sortRow, { borderBottomColor: p.divider }]}
            >
              <Text style={{ fontSize: 14, fontWeight: key === value ? "700" : "500", color: p.text }}>{text}</Text>
              {key === value ? <Check size={18} color={p.gold} /> : null}
            </Pressable>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}

/** `header` goes above the products; each part of it brings its own room below. */
export default function ProductList({ filters, empty, header, top = PAGE_TOP, bottom = 32 }) {
  const { place } = useStore();
  const width = useGridWidth();
  const p = usePalette();
  const [state, setState] = useState({ items: [], note: "", page: 0, totalPages: 1, loading: true, error: "" });
  const turn = useRef(0);
  const key = JSON.stringify({ ...filters, ...place });

  const load = useCallback(
    async (page) => {
      const mine = ++turn.current;
      setState((s) => ({ ...s, loading: true, error: "" }));
      try {
        const data = await groceryPublic.get("/products", { ...JSON.parse(key), page, limit: PAGE });
        if (mine !== turn.current) return;
        setState((s) => {
          const before = page > 1 ? s.items : [];
          const seen = new Set(before.map((p) => p._id));
          return { items: [...before, ...data.items.filter((p) => !seen.has(p._id))], note: data.note || "", page, totalPages: data.totalPages, loading: false, error: "" };
        });
      } catch (err) {
        if (mine === turn.current) setState((s) => ({ ...s, loading: false, error: err.message }));
      }
    },
    [key],
  );
  useEffect(() => {
    load(1);
    return () => {
      turn.current += 1;
    };
  }, [load]);

  const { items, note, page, totalPages, loading, error } = state;
  let body = null;
  if (error && !items.length) {
    body = (
      <Empty title="Something went wrong" text={error}>
        <GButton title="Try again" onPress={() => load(1)} />
      </Empty>
    );
  } else if (loading && !items.length) body = <GridSkeleton />;
  else if (!items.length) body = empty || <Empty title="Nothing here yet" text="No shop near you has these products right now." />;

  return (
    <FlatList
      data={body ? [] : items}
      keyExtractor={(item) => item._id}
      numColumns={2}
      columnWrapperStyle={{ gap: 10, marginBottom: 10 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: top, paddingBottom: bottom }}
      style={{ opacity: loading && page <= 1 && items.length ? 0.5 : 1 }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <>
          {header}
          {note && !body ? <Text style={{ marginBottom: 12, fontSize: 14, fontWeight: "600", color: p.soft }}>{note}</Text> : null}
        </>
      }
      ListEmptyComponent={body}
      renderItem={({ item }) => <ProductCard product={item} width={width} />}
      ListFooterComponent={
        !body && page < totalPages ? (
          <View style={{ alignItems: "center", marginTop: 14 }}>
            <GButton title="Show more" tone="line" busy={loading} onPress={() => load(page + 1)} />
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  sort: { height: 36, minWidth: 146, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12 },
  sortRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, borderBottomWidth: 1 },
});
