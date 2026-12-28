// Seller/pages/Stock.jsx
import { useState } from "react";
import { View } from "react-native";
import { sellerApi } from "../api/seller";
import StockModal from "../components/StockModal";
import { refresh, SELLER_EVENT } from "../lib/events";
import { count, formatDateTime } from "../lib/format";
import { useFilters, useQuery } from "../lib/hooks";
import { Button, Empty, Field, ListCard, Page, SearchBox, Tabs, Text } from "../ui";
import { Select } from "../ui/inputs";
import { amber, green, red, slate } from "../ui/theme";

const REASONS = {
  order: "Online order", order_cancelled: "Order cancelled", return: "Returned", manual: "Changed by hand", stock_count: "Stock count",
  pos_sale: "Counter sale", pos_cancelled: "Counter bill cancelled", pos_return: "Counter exchange", purchase: "Purchase", purchase_cancelled: "Purchase cancelled",
};

function Levels() {
  const [f, setFilters] = useFilters({ stock: "low" });
  const [counting, setCounting] = useState(null);
  const query = useQuery(() => sellerApi.get("/products", { page: f.page, q: f.q, stock: f.stock }), [f.page, f.q, f.stock], { event: SELLER_EVENT });
  return (
    <>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={setCounting} empty={<Empty title="Nothing here" />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name, SKU or barcode" />
            <Field label="Show" style={{ width: 160 }}><Select accessibilityLabel="Show" value={f.stock} onChange={(stock) => setFilters({ stock })} options={[["", "Everything"], ["low", "Running low"], ["out", "Out of stock"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Product", w: 140, cell: (p) => <Text size={14} weight={600}>{p.name}</Text> },
          { title: "Sizes", w: 110, cell: (p) => (
            <View style={{ gap: 2 }}>
              {p.variants.map((v) => (
                <Text key={v._id} size={12} weight={v.stock <= v.lowStockAt ? 600 : 400} color={v.stock <= 0 ? red[700] : v.stock <= v.lowStockAt ? amber[800] : slate[700]}>
                  {v.name || "Standard"}: {count(v.stock)}{v.rackCode ? ` · rack ${v.rackCode}` : ""}
                </Text>
              ))}
            </View>
          ) },
          { title: "", right: true, w: 112, cell: (p) => <Button size="sm" variant="outline" onPress={() => setCounting(p)}>Change</Button> },
        ]}
      />
      {counting ? <StockModal product={counting} api={sellerApi} onClose={() => setCounting(null)} onSaved={() => { setCounting(null); refresh(); }} /> : null}
    </>
  );
}

function History() {
  const [f, setFilters] = useFilters();
  const query = useQuery(() => sellerApi.get("/stock/history", { page: f.page, reason: f.reason }), [f.page, f.reason], { event: SELLER_EVENT });
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No stock changes yet" />}
      filters={<Field label="Reason" style={{ width: 208 }}><Select accessibilityLabel="Reason" value={f.reason} onChange={(reason) => setFilters({ reason })} options={[["", "All"], ...Object.entries(REASONS)]} /></Field>}
      columns={[
        { title: "When", w: 120, cell: (m) => formatDateTime(m.createdAt) },
        { title: "Product", w: 140, cell: (m) => m.productName || "-" },
        { title: "Change", right: true, cell: (m) => <Text size={14} weight={700} color={m.change < 0 ? red[700] : green[700]}>{m.change > 0 ? "+" : ""}{count(m.change)}</Text> },
        { title: "Reason", w: 130, cell: (m) => (
          <View>
            <Text size={14} color={slate[700]}>{REASONS[m.reason] || m.reason}</Text>
            {m.note ? <Text size={12} color={slate[500]}>{m.note}</Text> : null}
          </View>
        ) },
        { title: "By", w: 104, cell: (m) => m.byName || "-" },
      ]}
    />
  );
}

export default function Stock() {
  const [f, setFilters] = useFilters({ view: "levels" });
  return (
    <Page title="Stock">
      <Tabs value={f.view} onChange={(view) => setFilters({ view, q: "", stock: null, reason: "" })} tabs={[["levels", "Stock levels"], ["history", "History"]]} />
      {f.view === "history" ? <History /> : <Levels />}
    </Page>
  );
}
