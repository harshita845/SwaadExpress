// Grocery/pos/Reports.jsx. CSV files open the share sheet instead of downloading.
import { Download } from "lucide-react-native";
import { View } from "react-native";
import Period from "../components/Period";
import { downloadCsv } from "../lib/csv";
import { count, dayKey, daysAgo, formatDate, money } from "../lib/format";
import { useFilters, useQuery } from "../lib/hooks";
import { Button, Card, Empty, Facts, Field, Grid, Loaded, Page, Pill, Stat, Table, Tabs, Text } from "../ui";
import { DateInput, Select } from "../ui/inputs";
import SalesChart from "../ui/SalesChart";
import { red, slate } from "../ui/theme";
import { MODES, usePos } from "./context";

const nameOf = (r) => [r.name, r.variant || r.variantName].filter(Boolean).join(", ");
const Save = ({ onPress, disabled }) => <Button size="sm" variant="outline" icon={Download} disabled={disabled} onPress={onPress}>CSV</Button>;

function Sales({ f, setFilters }) {
  const { api } = usePos();
  const query = useQuery(() => api.get("/reports/sales", { from: f.from, to: f.to }), [f.from, f.to]);
  const download = () => downloadCsv(`counter-sales-${f.from}-to-${f.to}`, [["Product", "Quantity", "Sales", "Cost", "Profit"], ...query.data.products.map((p) => [nameOf(p), p.quantity, p.sales, p.cost, p.profit])]);
  return (
    <>
      <Card><View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}><Period from={f.from} to={f.to} onChange={setFilters} /></View></Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <Grid>
              <Stat label="Sales" value={money(d.summary.sales)} hint={`${count(d.summary.bills)} bills`} />
              <Stat label="Average bill" value={money(d.summary.bills ? d.summary.sales / d.summary.bills : 0)} />
              <Stat label="Discounts" value={money(d.summary.discount)} />
              <Stat label="GST included" value={money(d.summary.gst)} />
            </Grid>
            <Card title="Sales per day"><SalesChart days={d.days} from={d.from} to={d.to} unit="bill" empty="No bills in these days" /></Card>
            <Card title="Paid with">{d.payments.length ? <Facts rows={d.payments.map((p) => [MODES[p.mode], money(p.amount)])} /> : <Empty title="No payments" />}</Card>
            <Card title="Billed by" flush><Table rowKey={(s) => s.name} rows={d.staff} columns={[{ title: "Name", cell: (s) => s.name }, { title: "Bills", right: true, cell: (s) => count(s.bills) }, { title: "Sales", right: true, cell: (s) => money(s.sales) }]} /></Card>
            <Card title="Products sold" flush actions={<Save disabled={!d.products.length} onPress={download} />}>
              <Table
                rows={d.products} rowKey={(p) => `${p.productId}-${p.name}-${p.variant}`}
                columns={[{ title: "Product", w: 140, cell: nameOf }, { title: "Quantity", right: true, cell: (p) => count(p.quantity) }, { title: "Sales", right: true, cell: (p) => money(p.sales) }, { title: "Cost", right: true, cell: (p) => money(p.cost) }, { title: "Profit", right: true, cell: (p) => <Text size={14} weight={700} color={p.profit < 0 ? red[700] : slate[700]}>{money(p.profit)}</Text> }]}
              />
            </Card>
          </>
        )}
      </Loaded>
    </>
  );
}

function Gst({ f, setFilters }) {
  const { api } = usePos();
  const query = useQuery(() => api.get("/reports/gst", { from: f.from, to: f.to }), [f.from, f.to]);
  const columns = (hsn) => [
    { title: "GST rate", w: 96, cell: (r) => `${r.rate}%` }, ...(hsn ? [{ title: "HSN", w: 90, cell: (r) => r.hsnCode || "-" }] : []), { title: "Without GST", right: true, cell: (r) => money(r.taxable) },
    { title: "CGST", right: true, cell: (r) => money(r.cgst) }, { title: "SGST", right: true, cell: (r) => money(r.sgst) }, { title: "With GST", right: true, cell: (r) => money(r.amount) },
  ];
  const download = () => downloadCsv(`counter-gst-${f.from}-to-${f.to}`, [
    ["Type", "GST rate", "HSN", "Without GST", "CGST", "SGST", "With GST"],
    ...query.data.sales.map((r) => ["Sale", r.rate, r.hsnCode, r.taxable, r.cgst, r.sgst, r.amount]), ...query.data.purchases.map((r) => ["Purchase", r.rate, "", r.taxable, r.cgst, r.sgst, r.amount]),
  ]);
  return (
    <>
      <Card><View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 12 }}><Period from={f.from} to={f.to} onChange={setFilters} /></View></Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <View style={{ gap: 12 }}>
              <Stat label="GST in sales" value={money(d.collected)} />
              <Stat label="GST in purchases" value={money(d.paid)} />
              <Stat label="Difference" value={money(d.payable)} />
            </View>
            <Card title="Counter sales" flush actions={<Save disabled={!d.sales.length && !d.purchases.length} onPress={download} />}><Table rows={d.sales} rowKey={(r) => `${r.rate}-${r.hsnCode}`} columns={columns(true)} /></Card>
            <Card title="Purchases" flush><Table rows={d.purchases} rowKey={(r) => String(r.rate)} columns={columns(false)} /></Card>
            <Text size={12} color={slate[500]}>Only counter bills and purchases are counted here. Online orders are not included.</Text>
          </>
        )}
      </Loaded>
    </>
  );
}

function Stock({ f, setFilters }) {
  const { api } = usePos();
  const query = useQuery(() => api.get("/reports/stock", { expiryDays: f.expiryDays }), [f.expiryDays]);
  const shared = [{ title: "Product", w: 140, cell: nameOf }, { title: "Rack", w: 80, cell: (r) => r.rackCode || "-" }, { title: "In stock", right: true, cell: (r) => <Text size={14} weight={700} color={r.stock <= 0 ? red[700] : slate[700]}>{count(r.stock)}</Text> }];
  return (
    <Loaded query={query}>
      {(d) => (
        <>
          <View style={{ gap: 12 }}>
            <Stat label="Products" value={count(d.productCount)} />
            <Stat label="Stock at buying price" value={money(d.costValue)} />
            <Stat label="Stock at selling price" value={money(d.saleValue)} />
          </View>
          <Card title={`To order again (${d.reorder.length})`} flush actions={<Save disabled={!d.reorder.length} onPress={() => downloadCsv(`reorder-${dayKey()}`, [["Product", "Rack", "In stock", "Warn below"], ...d.reorder.map((r) => [nameOf(r), r.rackCode, r.stock, r.lowStockAt])])} />}>
            <Table rows={d.reorder} rowKey={(r) => r.variantId} empty={<Empty title="Everything is well stocked" />} columns={[...shared, { title: "Warn below", right: true, cell: (r) => count(r.lowStockAt) }]} />
          </Card>
          <Card title="Expiring soon" flush actions={<View style={{ width: 160 }}><Select accessibilityLabel="Expiring within" value={f.expiryDays} onChange={(expiryDays) => setFilters({ expiryDays })} options={[["7", "Next 7 days"], ["30", "Next 30 days"], ["90", "Next 90 days"]]} /></View>}>
            <Table rows={d.expiring} rowKey={(r) => r.variantId} empty={<Empty title="Nothing expires soon" />} columns={[...shared, { title: "Use before", w: 190, cell: (r) => (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text size={14} color={slate[700]}>{formatDate(r.expiresAt)}</Text>
                {r.expired ? <Pill label="Expired" tone="red" /> : null}
              </View>
            ) }]} />
          </Card>
        </>
      )}
    </Loaded>
  );
}

const Part = ({ title, rows }) => <Card title={title}>{rows.length ? <Facts rows={rows} /> : <Text size={14} color={slate[500]}>None</Text>}</Card>;

function DayClose({ f, setFilters }) {
  const { api } = usePos();
  const query = useQuery(() => api.get("/reports/day-close", { date: f.date }), [f.date]);
  const modes = (amounts) => Object.keys(MODES).filter((m) => amounts[m]).map((m) => [MODES[m], money(amounts[m])]);
  return (
    <>
      <Card><Field label="Day" style={{ width: 192 }}><DateInput accessibilityLabel="Day" max={dayKey()} value={f.date} onChange={(date) => date && setFilters({ date })} /></Field></Card>
      <Loaded query={query}>
        {(d) => (
          <>
            <View style={{ gap: 12 }}>
              <Stat label="Cash taken" value={money(d.cashIn)} hint="Cash bills and cash from credit customers" />
              <Stat label="Paid for purchases" value={money(d.purchasesPaid)} />
              <Stat label="Paid to suppliers" value={money(Object.values(d.toSuppliers).reduce((a, b) => a + b, 0))} />
            </View>
            <Part title="Bills paid with" rows={modes(d.payments)} />
            <Part title="Received from credit customers" rows={modes(d.fromCustomers)} />
            <Part title="Paid to suppliers" rows={modes(d.toSuppliers)} />
          </>
        )}
      </Loaded>
    </>
  );
}

const VIEWS = { sales: ["Sales", Sales, ["reports"]], gst: ["GST", Gst, ["reports"]], stock: ["Stock", Stock, ["reports", "stock"]], "day-close": ["Day close", DayClose, ["reports", "pos"]] };

export default function Reports() {
  const { can } = usePos();
  const tabs = Object.entries(VIEWS).filter(([, [, , permissions]]) => permissions.some(can));
  const [f, setFilters] = useFilters({ view: tabs[0][0], from: daysAgo(6), to: dayKey(), date: dayKey(), expiryDays: "30" });
  const [, View_] = (tabs.find(([key]) => key === f.view) || tabs[0])[1];
  return (
    <Page title="Counter reports">
      <Tabs value={f.view} onChange={(view) => setFilters({ view })} tabs={tabs.map(([key, [label]]) => [key, label])} />
      <View_ f={f} setFilters={setFilters} />
    </Page>
  );
}
