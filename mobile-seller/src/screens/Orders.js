// Seller/pages/Orders.jsx (also the Returns page)
import { router } from "expo-router";
import { sellerApi } from "../api/seller";
import { SELLER_EVENT } from "../lib/events";
import { PAYMENT, formatDateTime, money, returnLabel } from "../lib/format";
import { useFilters, useQuery } from "../lib/hooks";
import { Empty, ListCard, Page, Pill, SearchBox, Tabs, Text } from "../ui";

const ORDER_TABS = [["placed", "New"], ["accepted", "Packing"], ["packed", "Packed"], ["out_for_delivery", "On the way"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["", "All"]];
const RETURN_TABS = [["requested", "To answer"], ["dropped", "To check"], ["approved,pickup_assigned,picked_up", "Coming back"], ["disputed", "Disputed"], ["refunded", "Refunded"], ["rejected", "Refused"], ["", "All"]];

export const ReturnPill = ({ status }) => {
  const [label, tone] = returnLabel(status) || [status, "gray"];
  return <Pill label={label} tone={tone} />;
};

export default function Orders({ returns = false }) {
  const [f, setFilters] = useFilters({ status: returns ? "requested" : "placed" });
  const query = useQuery(() => sellerApi.get("/orders", {
    page: f.page, q: f.q, ...(returns ? { returns: "true", returnStatus: f.status } : { status: f.status }),
  }), [JSON.stringify(f)], { every: 30000, event: SELLER_EVENT });
  return (
    <Page title={returns ? "Returns" : "Orders"}>
      <Tabs value={f.status} onChange={(status) => setFilters({ status })} tabs={returns ? RETURN_TABS : ORDER_TABS} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(o) => router.push(`/orders/${o._id}`)} empty={<Empty title={returns ? "No returns here" : "No orders here"} />}
        filters={<SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Order number" />}
        columns={[
          { title: "Order", w: 136, cell: (o) => <Text size={14} weight={600}>{o.orderNumber}</Text> },
          { title: "Placed", w: 120, cell: (o) => formatDateTime(o.createdAt) },
          { title: "Items", right: true, cell: (o) => o.items.reduce((n, i) => n + i.quantity, 0) },
          { title: "Value", right: true, cell: (o) => money(o.subtotal) },
          { title: "Payment", w: 104, cell: (o) => PAYMENT[o.paymentMethod] },
          { title: "Status", w: 140, cell: (o) => (returns ? <ReturnPill status={o.return.status} /> : <Pill status={o.status} />) },
          ...(returns ? [{ title: "Refund", right: true, cell: (o) => money(o.return.refundAmount) }] : [{ title: "Rider", w: 100, cell: (o) => o.rider?.name || "-" }]),
        ]}
      />
    </Page>
  );
}
