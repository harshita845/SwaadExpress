// Grocery/pos/StockCount.jsx: walk along the shelves; every scan adds one, or type the counted number.
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { count } from "../lib/format";
import { useAction } from "../lib/hooks";
import { Button, Card, Empty, Field, NumberInput, Page, Table, Text, TextInput, toast } from "../ui";
import { green, red, slate } from "../ui/theme";
import { sizeName, usePos } from "./context";
import { ItemSearch } from "./pickers";

export default function StockCount() {
  const { api } = usePos();
  const [rows, setRows] = useState([]);
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  const pick = (item) => setRows((now) => (now.some((r) => r.variantId === item.variantId)
    ? now.map((r) => (r.variantId === item.variantId ? { ...r, counted: String(Number(r.counted || 0) + 1) } : r))
    : [{ ...item, counted: "1" }, ...now]));
  const save = async () => {
    if (rows.some((r) => r.counted === "")) {
      toast.error("Enter a number for every product");
      return;
    }
    const result = await run(() => api.post("/stock-count", { note, items: rows.map((r) => ({ productId: r.productId, variantId: r.variantId, stock: Number(r.counted) })) }));
    if (!result) return;
    const failed = new Set(result.failed.map((f) => f.variantId));
    setRows(rows.filter((r) => failed.has(r.variantId)));
    if (failed.size) toast.error(`${failed.size} could not be saved: ${result.failed[0].message}`);
    else {
      setNote("");
      toast.success(`${result.updated} saved`);
    }
  };
  return (
    <Page title="Stock count" subtitle="Scan each item, or type how many are on the shelf. The stock is set to your number.">
      <Card>
        <ItemSearch onPick={pick} />
        <View style={{ marginTop: 16, marginHorizontal: -16 }}>
          <Table
            rows={rows} rowKey={(r) => r.variantId} empty={<Empty title="Nothing counted yet" />}
            columns={[
              { title: "Product", w: 170, cell: (r) => (
                <View>
                  <Text size={14} color={slate[700]}>{sizeName(r)}</Text>
                  {r.rackCode ? <Text size={12} color={slate[500]}>Rack {r.rackCode}</Text> : null}
                </View>
              ) },
              { title: "System says", right: true, cell: (r) => count(r.stock) },
              { title: "Counted", w: 140, cell: (r) => <NumberInput accessibilityLabel={`Counted ${r.name}`} style={{ width: 108 }} value={r.counted} onChange={(counted) => setRows((now) => now.map((x) => (x.variantId === r.variantId ? { ...x, counted } : x)))} /> },
              { title: "Difference", right: true, cell: (r) => {
                const d = Math.round((Number(r.counted || 0) - r.stock) * 1000) / 1000;
                return <Text size={14} weight={700} color={d < 0 ? red[700] : d > 0 ? green[700] : slate[700]}>{d > 0 ? "+" : ""}{count(d)}</Text>;
              } },
              { title: "", right: true, w: 70, cell: (r) => <Button variant="ghost" size="icon" icon={Trash2} accessibilityLabel={`Remove ${r.name}`} onPress={() => setRows((now) => now.filter((x) => x.variantId !== r.variantId))} /> },
            ]}
          />
        </View>
        {rows.length > 0 ? (
          <View style={{ marginTop: 16, gap: 12 }}>
            <Field label="Note"><TextInput maxLength={200} value={note} onChange={setNote} /></Field>
            <Button busy={busy} style={{ alignSelf: "flex-end" }} onPress={save}>Save count</Button>
          </View>
        ) : null}
      </Card>
    </Page>
  );
}
