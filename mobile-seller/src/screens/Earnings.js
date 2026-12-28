// Seller/pages/Earnings.jsx
import { router } from "expo-router";
import { Wallet } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { sellerApi } from "../api/seller";
import Period from "../components/Period";
import { refresh, SELLER_EVENT } from "../lib/events";
import { dayKey, daysAgo, formatDate, formatDateTime, money } from "../lib/format";
import { useAction, useFilters, useQuery } from "../lib/hooks";
import { uuid } from "../lib/uuid";
import { useSession } from "../session";
import { Button, Empty, Field, FormModal, Grid, ListCard, Loaded, NumberInput, Page, Pill, Stat, Tabs, Text } from "../ui";
import { amber, gold, slate } from "../ui/theme";

function Withdraw({ available, onClose }) {
  const { seller, reload } = useSession();
  useEffect(() => { reload(); }, [reload]); // the bank may have been added or changed on another device
  const [amount, setAmount] = useState(String(available || ""));
  // One key for this window: pressing Withdraw twice sends one request.
  const [key] = useState(() => uuid());
  const { busy, run } = useAction();
  const hasBank = seller.bank?.accountNumber || seller.bank?.upiId;
  const save = async () => {
    if (await run(() => sellerApi.post("/finance/withdrawals", { amount: Number(amount), idempotencyKey: key }), { done: "Withdrawal requested. SwaadExpress will send it soon" })) {
      refresh();
      onClose();
    }
  };
  return (
    <FormModal open onClose={onClose} title="Withdraw money" subtitle={`You can withdraw up to ${money(available)}`} onSave={save} saveLabel="Request withdrawal" busy={busy}>
      {!hasBank ? (
        <Text size={14} color={amber[900]} style={{ backgroundColor: amber[50], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
          Add your bank account or UPI ID on the <Text size={14} weight={600} color={amber[900]} style={{ textDecorationLine: "underline" }} onPress={() => { onClose(); router.push("/shop"); }}>Shop</Text> page first.
        </Text>
      ) : null}
      <Field label="Amount" required><NumberInput prefix="₹" required min="1" max={available} step="0.01" value={amount} onChange={setAmount} autoFocus /></Field>
      {hasBank ? <Text size={12} color={slate[500]}>It is sent to {seller.bank.accountNumber ? `account ending ${seller.bank.accountNumber.slice(-4)}` : seller.bank.upiId}.</Text> : null}
    </FormModal>
  );
}

function Withdrawals() {
  const [f, setFilters] = useFilters();
  const query = useQuery(() => sellerApi.get("/finance/withdrawals", { page: f.page }), [f.page], { event: SELLER_EVENT });
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No withdrawals yet" />}
      columns={[
        { title: "Asked on", w: 120, cell: (w) => formatDateTime(w.createdAt) },
        { title: "Amount", right: true, cell: (w) => <Text size={14} weight={700}>{money(w.amount)}</Text> },
        { title: "Status", cell: (w) => <Pill status={w.status} /> },
        { title: "Reference", w: 180, cell: (w) => (
          <View>
            <Text size={14} color={slate[700]}>{w.reference || "-"}</Text>
            {w.note ? <Text size={12} color={slate[500]}>{w.note}</Text> : null}
          </View>
        ) },
      ]}
    />
  );
}

function Orders() {
  const [f, setFilters] = useFilters({ from: daysAgo(29), to: dayKey() });
  const query = useQuery(() => sellerApi.get("/finance/earnings", { page: f.page, from: f.from, to: f.to }), [f.page, f.from, f.to], { event: SELLER_EVENT });
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No delivered orders in these dates" />}
      filters={<Period from={f.from} to={f.to} onChange={setFilters} />}
      columns={[
        { title: "Order", w: 136, cell: (o) => <Text size={14} weight={600} color={gold[700]} onPress={() => router.push(`/orders/${o._id}`)}>{o.orderNumber}</Text> },
        { title: "Delivered", w: 120, cell: (o) => formatDate(o.deliveredAt) },
        { title: "Sales", right: true, cell: (o) => money(o.sales) },
        { title: "Commission", right: true, cell: (o) => money(o.commission) },
        { title: "Returned", right: true, cell: (o) => (o.reversal ? `-${money(o.reversal)}` : "-") },
        { title: "Your earning", right: true, cell: (o) => <Text size={14} weight={700}>{money(o.earning)}</Text> },
        { title: "", w: 190, cell: (o) => (o.state === "ready" ? <Pill label="Can be withdrawn" tone="green" /> : <Pill label={`On hold till ${formatDate(o.payoutAt)}`} tone="amber" />) },
      ]}
    />
  );
}

export default function Earnings() {
  const { isOwner } = useSession();
  const [f, setFilters] = useFilters({ view: "orders" });
  const [withdrawing, setWithdrawing] = useState(false);
  const balance = useQuery(() => sellerApi.get("/finance/balance"), [], { event: SELLER_EVENT });
  const available = balance.data?.available || 0;
  return (
    <Page
      title="Earnings"
      subtitle="Money from delivered orders, after SwaadExpress commission. Each order is held for a few days in case it is returned."
      actions={isOwner ? <Button icon={Wallet} disabled={!available} onPress={() => setWithdrawing(true)}>Withdraw</Button> : null}
    >
      <Loaded query={balance}>
        {(b) => (
          <Grid>
            <Stat label="Can be withdrawn" value={money(b.available)} tone={b.available ? "alert" : ""} />
            <Stat label="On hold" value={money(b.onHold)} hint="Becomes free after the return time" />
            <Stat label="Being sent" value={money(b.pending)} hint="Withdrawals waiting" />
            <Stat label="Withdrawn" value={money(b.withdrawn)} hint={`${money(b.totalEarned)} earned in all`} />
          </Grid>
        )}
      </Loaded>
      <Tabs value={f.view} onChange={(view) => setFilters({ view, from: null, to: null })} tabs={[["orders", "Orders"], ["withdrawals", "Withdrawals"]]} />
      {f.view === "withdrawals" ? <Withdrawals /> : <Orders />}
      {withdrawing ? <Withdraw available={available} onClose={() => setWithdrawing(false)} /> : null}
    </Page>
  );
}
