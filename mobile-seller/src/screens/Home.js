// Seller/pages/Home.jsx
import { router } from "expo-router";
import { Clock, Pencil, XCircle } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { sellerApi } from "../api/seller";
import { SELLER_EVENT } from "../lib/events";
import { count, dayKey, daysAgo, money } from "../lib/format";
import { useQuery } from "../lib/hooks";
import { allowedMenu, link } from "../menu";
import { useSession } from "../session";
import { Button, Card, Empty, Grid, Loaded, Page, Stat, Text } from "../ui";
import { Picture } from "../ui/inputs";
import SalesChart from "../ui/SalesChart";
import { colors, gold, red, shadow, slate } from "../ui/theme";

function Waiting() {
  const { seller, isOwner } = useSession();
  const rejected = seller.status === "rejected";
  return (
    <Page title={`Welcome, ${seller.ownerName}`}>
      <Card>
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 32 }}>
          {rejected ? <XCircle size={48} color={red[600]} /> : <Clock size={48} color={gold[600]} />}
          <Text size={20} weight={700} align="center">{rejected ? "Your shop was not approved" : "Your shop is waiting for approval"}</Text>
          <Text size={14} color={slate[600]} align="center">
            {rejected ? "Correct your details and save them. Your shop is then sent for approval again." : "SwaadExpress checks every shop before it can sell. You will get a message here once it is done. Make sure your documents and bank details are added."}
          </Text>
          {rejected && seller.rejectionReason ? <Text size={14} color={red[700]} style={{ backgroundColor: red[50], borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 }}>Reason: {seller.rejectionReason}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
            {isOwner ? <Button variant="primary" icon={Pencil} onPress={() => router.push("/shop")}>{rejected ? "Correct my details" : "Check my details"}</Button> : null}
            <Button variant="outline" onPress={() => router.push("/help")}>Ask for help</Button>
          </View>
        </View>
      </Card>
    </Page>
  );
}

function Dashboard() {
  const query = useQuery(() => sellerApi.get("/dashboard"), [], { every: 60000, event: SELLER_EVENT });
  return (
    <Loaded query={query}>
      {(d) => (
        <>
          <Grid>
            <Stat label="New orders" value={count(d.orders.placed)} tone={d.orders.placed ? "alert" : ""} hint="Waiting for you" to="/orders?status=placed" />
            <Stat label="To pack" value={count((d.orders.accepted || 0) + (d.orders.packed || 0))} hint={`${count(d.orders.packed)} packed, waiting for the rider`} to="/orders?status=accepted" />
            <Stat label="Online today" value={money(d.today.sales)} hint={`${count(d.today.orders)} orders`} />
            <Stat label="Counter today" value={money(d.today.counterSales)} hint={`${count(d.today.counterBills)} bills`} />
          </Grid>
          <Card title="Delivered in the last 7 days"><SalesChart days={d.last7Days} from={daysAgo(6)} to={dayKey()} /></Card>
          <View style={{ gap: 12 }}>
            {d.balances ? <Stat label="Can be withdrawn" value={money(d.balances.available)} hint={`${money(d.balances.onHold)} on hold`} to="/earnings" /> : null}
            <Stat label="Products" value={count(d.products.total)} hint={`${count(d.products.lowStock)} running low, ${count(d.products.outOfStock)} out of stock`} to="/products" tone={d.products.outOfStock ? "alert" : ""} />
          </View>
          <Card title="Best sellers">
            {!d.topProducts.length ? <Empty title="Nothing sold online yet" /> : d.topProducts.map((p, i) => (
              <View key={p._id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
                <Picture src={p.images?.[0]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text size={14} weight={600} numberOfLines={1}>{p.name}</Text>
                  <Text size={12} color={slate[500]} style={{ lineHeight: 24 }}>{count(p.totalStock)} in stock</Text>
                </View>
                <Text size={14} weight={700}>{count(p.soldCount)} sold</Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </Loaded>
  );
}

export default function Home() {
  const session = useSession();
  const { seller, staff, isApproved, can } = session;
  if (!isApproved) return <Waiting />;
  const showNumbers = ["orders", "reports", "finance"].some(can);
  return (
    <Page title={`Hello, ${staff?.name || seller.ownerName}`} subtitle={seller.isOpen ? "Your shop is open for orders" : "Your shop is closed. Customers cannot order"}>
      {showNumbers ? <Dashboard /> : (
        <Grid>
          {allowedMenu(session).filter((m) => m.to).map(({ to, label, Icon }) => (
            <Pressable key={to} onPress={() => router.push(link(to))} style={({ pressed }) => [{ alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: pressed ? gold[400] : colors.border, backgroundColor: "#FFFFFF", padding: 20 }, shadow]}>
              <Icon size={24} color={gold[700]} />
              <Text size={14} weight={600} color={slate[800]}>{label}</Text>
            </Pressable>
          ))}
        </Grid>
      )}
    </Page>
  );
}
