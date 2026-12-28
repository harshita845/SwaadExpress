// Seller/pages/Products.jsx
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { sellerApi } from "../api/seller";
import StockModal from "../components/StockModal";
import { refresh, SELLER_EVENT } from "../lib/events";
import { count, money } from "../lib/format";
import { useAction, useFilters, useQuery } from "../lib/hooks";
import { useSession } from "../session";
import { Button, ConfirmButton, Empty, Field, Grid, ListCard, Page, Pill, SearchBox, Switch, Text } from "../ui";
import { Picture, Select } from "../ui/inputs";
import { red, slate } from "../ui/theme";

export default function Products() {
  const { can } = useSession();
  const editor = can("products");
  const [f, setFilters] = useFilters();
  const [counting, setCounting] = useState(null);
  const { busy, run } = useAction();
  const query = useQuery(() => sellerApi.get("/products", { page: f.page, q: f.q, approvalStatus: f.approvalStatus, stock: f.stock, isActive: f.isActive }), [JSON.stringify(f)], { event: SELLER_EVENT });
  const onSale = (p, isActive) => run(async () => {
    await sellerApi.patch(`/products/${p._id}`, { isActive });
    refresh();
  }, { key: p._id, done: isActive ? "On sale" : "Hidden from customers" });
  const kind = (p) => [p.categoryId?.name, p.variants.length > 1 && `${p.variants.length} sizes`].filter(Boolean).join(" · ");
  const saleSwitch = (p) => <Switch value={p.isActive} disabled={busy === p._id} onValueChange={(on) => onSale(p, on)} accessibilityLabel={`${p.name} on sale`} />;
  const buttons = (p, size) => (
    <>
      <Button size={size} variant="outline" onPress={() => setCounting(p)}>Stock</Button>
      {editor ? <ConfirmButton size={size} variant="ghost" danger title={`Delete ${p.name}?`} body="It is removed from your shop. Past orders keep it." done="Product deleted" onConfirm={async () => { await sellerApi.del(`/products/${p._id}`); refresh(); }}>Delete</ConfirmButton> : null}
    </>
  );
  return (
    <Page title="Products" actions={editor ? <Button size="sm" variant="primary" icon={Plus} onPress={() => router.push("/products/new")}>Add product</Button> : null}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={editor ? (p) => router.push(`/products/${p._id}/edit`) : undefined}
        empty={<Empty title="No products here">{editor ? <Text size={14} color={slate[500]} align="center">Add your first product to start selling.</Text> : null}</Empty>}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name, brand, SKU or barcode" />
            <Grid columns={3} gap={8}>
              <Field label="Approval"><Select small accessibilityLabel="Approval" value={f.approvalStatus} onChange={(approvalStatus) => setFilters({ approvalStatus })} options={[["", "Any"], ["approved", "Approved"], ["pending", "Waiting"], ["rejected", "Rejected"]]} /></Field>
              <Field label="Stock"><Select small accessibilityLabel="Stock" value={f.stock} onChange={(stock) => setFilters({ stock })} options={[["", "Any"], ["low", "Low"], ["out", "Out"]]} /></Field>
              <Field label="Shown"><Select small accessibilityLabel="Shown" value={f.isActive} onChange={(isActive) => setFilters({ isActive })} options={[["", "All"], ["true", "On sale"], ["false", "Hidden"]]} /></Field>
            </Grid>
          </>
        )}
        renderCard={(p) => (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
              <Picture src={p.images[0]} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                  <Text size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>{p.name}</Text>
                  <Pill status={p.approvalStatus} />
                </View>
                <Text size={12} color={slate[500]} numberOfLines={1}>{kind(p)}</Text>
                <Text size={12} color={p.description ? slate[500] : slate[400]} numberOfLines={1}>{p.description || "No description yet"}</Text>
              </View>
            </View>
            {p.approvalStatus === "rejected" && p.approvalNote ? <Text size={12} color={red[700]}>{p.approvalNote}</Text> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text size={14} weight={700}>{p.variants.length > 1 ? "from " : ""}{money(p.minPrice)}</Text>
                <Text size={12} weight={p.totalStock <= 0 ? 600 : 400} color={p.totalStock <= 0 ? red[700] : slate[500]}>{p.totalStock <= 0 ? "Out of stock" : `${count(p.totalStock)} in stock`}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                {editor ? saleSwitch(p) : null}
                {buttons(p, "xs")}
              </View>
            </View>
          </View>
        )}
        columns={[
          { title: "Product", w: 230, cell: (p) => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Picture src={p.images[0]} />
              <View style={{ flex: 1 }}>
                <Text size={14} weight={600} numberOfLines={2}>{p.name}</Text>
                <Text size={12} color={slate[500]} numberOfLines={1}>{kind(p)}</Text>
                <Text size={12} color={p.description ? slate[500] : slate[400]} numberOfLines={1}>{p.description || "No description yet"}</Text>
              </View>
            </View>
          ) },
          { title: "Price", right: true, cell: (p) => <Text size={14} align="right">{p.variants.length > 1 ? <Text size={12} color={slate[500]}>from </Text> : null}{money(p.minPrice)}</Text> },
          { title: "Stock", right: true, cell: (p) => <Text size={14} weight={p.totalStock <= 0 ? 600 : 400} color={p.totalStock <= 0 ? red[700] : slate[700]}>{count(p.totalStock)}</Text> },
          { title: "Approval", w: 150, cell: (p) => (
            <View style={{ gap: 4 }}>
              <Pill status={p.approvalStatus} />
              {p.approvalStatus === "rejected" && p.approvalNote ? <Text size={12} color={red[700]}>{p.approvalNote}</Text> : null}
            </View>
          ) },
          ...(editor ? [{ title: "On sale", w: 80, cell: saleSwitch }] : []),
          { title: "", right: true, w: editor ? 170 : 90, cell: (p) => (
            <View style={{ flexDirection: "row", gap: 4 }}>{buttons(p, "sm")}</View>
          ) },
        ]}
      />
      {counting ? <StockModal product={counting} api={sellerApi} onClose={() => setCounting(null)} onSaved={() => { setCounting(null); refresh(); }} /> : null}
    </Page>
  );
}
