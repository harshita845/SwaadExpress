// Seller/pages/Campaigns.jsx
import { Check, Megaphone } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { sellerApi } from "../api/seller";
import { refresh, SELLER_EVENT } from "../lib/events";
import { formatDate, formatDateTime, money } from "../lib/format";
import { useAction, useQuery } from "../lib/hooks";
import { Button, Card, ConfirmButton, Empty, Loaded, Modal, Page, Pill, SearchBox, Spinner, Text } from "../ui";
import { Picture } from "../ui/inputs";
import { colors, gold, slate } from "../ui/theme";

const discountText = (c) => (c.discountType === "percent"
  ? `${c.discountValue}% off${c.maxDiscount ? `, up to ${money(c.maxDiscount)}` : ""}`
  : `${money(c.discountValue)} off`);

function ChooseProducts({ campaign, onClose }) {
  const [q, setQ] = useState("");
  const products = useQuery(() => sellerApi.get("/products", { approvalStatus: "approved", limit: 100, q }), [q]);
  const [chosen, setChosen] = useState(() => new Set((campaign.entry?.status === "joined" ? campaign.entry.productIds : []).map(String)));
  const { busy, run } = useAction();
  const list = products.data?.items || [];
  const more = (products.data?.total || 0) - list.length;
  const flip = (id) => setChosen((now) => {
    const next = new Set(now);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const save = async () => {
    if (await run(() => sellerApi.put(`/campaigns/${campaign._id}`, { join: true, productIds: [...chosen] }), { done: "You joined the campaign" })) {
      refresh();
      onClose();
    }
  };
  return (
    <Modal
      open onClose={onClose} wide title={`Join ${campaign.name}`}
      subtitle={`${discountText(campaign)}. The discount comes out of your price. Products outside the campaign's categories are left out.`}
      footer={<><Button variant="outline" onPress={onClose}>Cancel</Button><Button busy={busy} disabled={!chosen.size} onPress={save}>{`Join with ${chosen.size} ${chosen.size === 1 ? "product" : "products"}`}</Button></>}
    >
      <SearchBox value={q} onChange={setQ} placeholder="Find a product" style={{ marginBottom: 12 }} />
      {products.loading && !products.data ? <Spinner /> : !list.length ? <Empty title="No approved products" /> : list.map((p, i) => {
        const on = chosen.has(p._id);
        return (
          <Pressable key={p._id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => flip(p._id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
            <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: on ? gold[600] : slate[300], backgroundColor: on ? gold[600] : "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
              {on ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
            </View>
            <Picture src={p.images?.[0]} />
            <Text size={14} weight={500} numberOfLines={1} style={{ flex: 1 }}>{p.name}</Text>
            <Text size={14} color={slate[600]}>{money(p.minPrice)}</Text>
          </Pressable>
        );
      })}
      {more > 0 ? <Text size={12} color={slate[500]} style={{ marginTop: 8 }}>{more} more products. Search to find them; products you already ticked stay ticked.</Text> : null}
    </Modal>
  );
}

function CampaignCard({ campaign: c, onJoin }) {
  const joined = c.entry?.status === "joined";
  const running = new Date(c.startsAt) <= new Date();
  return (
    <Card flush style={{ overflow: "hidden" }}>
      {c.bannerImage ? <Picture src={c.bannerImage} style={{ width: "100%", height: 144, borderRadius: 0, borderWidth: 0, marginTop: -12 }} /> : null}
      <View style={{ gap: 8, padding: 16 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Text size={16} weight={700}>{c.name}</Text>
          {c.entry ? <Pill status={c.entry.status} /> : null}
          {running ? <Pill label="Running now" tone="green" /> : null}
        </View>
        <Text size={14} weight={600} color={gold[700]}>{discountText(c)}</Text>
        {c.description ? <Text size={14} color={slate[600]}>{c.description}</Text> : null}
        <Text size={12} color={slate[500]}>
          {formatDateTime(c.startsAt)} to {formatDateTime(c.endsAt)}
          {"\n"}{c.canJoin ? `Join by ${formatDate(c.joinBy)}` : "Joining has closed"}
          {joined ? `\n${c.entry.productIds.length} of your products are in it` : ""}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 }}>
          {c.canJoin ? <Button size="sm" onPress={() => onJoin(c)}>{joined ? "Change products" : "Join"}</Button> : null}
          {joined ? (
            <ConfirmButton
              size="sm" variant="outline" danger title="Leave this campaign?" body="Your products go back to their normal price." confirmLabel="Leave"
              done="You left the campaign" onConfirm={async () => { await sellerApi.put(`/campaigns/${c._id}`, { join: false }); refresh(); }}
            >Leave</ConfirmButton>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

export default function Campaigns() {
  const query = useQuery(() => sellerApi.get("/campaigns"), [], { event: SELLER_EVENT });
  const [joining, setJoining] = useState(null);
  return (
    <Page title="Campaigns" subtitle="Sales run by SwaadExpress. Join with your products to be shown to more customers.">
      <Loaded query={query}>
        {(list) => (!list.length ? (
          <Card><Empty title="No campaigns right now"><View style={{ alignItems: "center", marginTop: 8 }}><Megaphone size={32} color={gold[500]} /></View></Empty></Card>
        ) : list.map((c) => <CampaignCard key={c._id} campaign={c} onJoin={setJoining} />))}
      </Loaded>
      {joining ? <ChooseProducts campaign={joining} onClose={() => setJoining(null)} /> : null}
    </Page>
  );
}
