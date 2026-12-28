// Seller/pages/Help.jsx: the list of questions (with the new-question window) and one thread.
import { router, useLocalSearchParams } from "expo-router";
import { Phone, Plus, Send } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { loadSupportPhone, sellerApi, telHref } from "../api/seller";
import { refresh, SELLER_EVENT } from "../lib/events";
import { formatDateTime } from "../lib/format";
import { useAction, useFilters, useQuery } from "../lib/hooks";
import { Button, Card, Empty, Field, FormModal, ListCard, Loaded, Page, Pill, Text, TextArea, TextInput } from "../ui";
import { mediaUrl, Select, Uploader } from "../ui/inputs";
import { colors, gold, slate } from "../ui/theme";

const TOPICS = [["general", "Something else"], ["orders", "Orders and riders"], ["payouts", "Payments and withdrawals"], ["products", "Products and approval"], ["account", "My account"]];

function NewTicket({ orderId, number, onClose }) {
  const [form, setForm] = useState({ subject: number ? `Order ${number}` : "", category: orderId ? "orders" : "general", text: "", image: "" });
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));
  const { busy, run } = useAction();
  const save = async () => {
    const ticket = await run(() => sellerApi.post("/tickets", { ...form, orderId: orderId || null }), { done: "Sent. SwaadExpress will reply here" });
    if (ticket) {
      refresh();
      onClose();
      router.push(`/help/${ticket._id}`);
    }
  };
  return (
    <FormModal open onClose={onClose} title="Ask SwaadExpress" subtitle={number ? `About order ${number}` : "We usually reply within a day."} onSave={save} saveLabel="Send" busy={busy}>
      <Field label="Topic"><Select accessibilityLabel="Topic" value={form.category} onChange={set("category")} options={TOPICS} /></Field>
      <Field label="Subject" required><TextInput required maxLength={160} value={form.subject} onChange={set("subject")} autoFocus /></Field>
      <Field label="What happened?" required><TextArea required rows={5} maxLength={2000} value={form.text} onChange={set("text")} /></Field>
      <Field label="Picture"><Uploader folder="grocery/tickets" value={form.image} onChange={set("image")} /></Field>
    </FormModal>
  );
}

export function TicketList() {
  const params = useLocalSearchParams();
  const [f, setFilters] = useFilters();
  const query = useQuery(() => sellerApi.get("/tickets", { page: f.page, status: f.status }), [f.page, f.status], { every: 30000, event: SELLER_EVENT });
  const [supportPhone, setSupportPhone] = useState("");
  useEffect(() => {
    loadSupportPhone().then(setSupportPhone).catch(() => {});
  }, []);
  // A link from an order opens the form straight away.
  const [writing, setWriting] = useState(() => Boolean(params.orderId));
  const close = () => {
    setWriting(false);
    if (params.orderId) router.setParams({ orderId: undefined, number: undefined });
  };
  return (
    <Page
      title="Help" subtitle="Questions about orders, payouts or your shop"
      actions={(
        <>
          {supportPhone ? <Button variant="outline" icon={Phone} onPress={() => Linking.openURL(telHref(supportPhone)).catch(() => {})}>Call support</Button> : null}
          <Button icon={Plus} onPress={() => setWriting(true)}>New question</Button>
        </>
      )}
    >
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(t) => router.push(`/help/${t._id}`)}
        empty={<Empty title="You have not asked anything yet" />}
        filters={<Field label="Status" style={{ width: 160 }}><Select accessibilityLabel="Status" value={f.status} onChange={(status) => setFilters({ status })} options={[["", "All"], ["open", "Open"], ["in_progress", "In progress"], ["closed", "Closed"]]} /></Field>}
        columns={[
          { title: "Subject", w: 130, cell: (t) => <Text size={14} weight={700}>{t.subject}</Text> },
          { title: "Last message", w: 124, cell: (t) => formatDateTime(t.lastMessageAt) },
          { title: "Status", w: 124, cell: (t) => <Pill status={t.status} /> },
        ]}
      />
      {writing ? <NewTicket orderId={params.orderId || ""} number={params.number || ""} onClose={close} /> : null}
    </Page>
  );
}

export function Thread() {
  const { id } = useLocalSearchParams();
  const query = useQuery(() => sellerApi.get(`/tickets/${id}`), [id], { every: 15000, event: SELLER_EVENT });
  const [text, setText] = useState("");
  const [image, setImage] = useState("");
  const { busy, run } = useAction();
  const send = async () => {
    if (await run(() => sellerApi.post(`/tickets/${id}/messages`, { text: text.trim(), image }))) {
      setText("");
      setImage("");
      query.reload();
    }
  };
  const t = query.data;
  return (
    <Page back="/help" title={t?.subject || "Question"} actions={t ? <Pill status={t.status} /> : null}>
      <Loaded query={query}>
        {(ticket) => (
          <Card>
            <View style={{ gap: 12 }}>
              {ticket.messages.map((m, i) => {
                const mine = m.from === "OWNER";
                return (
                  <View key={m._id || i} style={{ flexDirection: "row", justifyContent: mine ? "flex-end" : "flex-start" }}>
                    <View style={{ maxWidth: "85%", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: mine ? gold[100] : slate[100] }}>
                      {m.text ? <Text size={14} color={mine ? gold[900] : slate[800]}>{m.text}</Text> : null}
                      {m.image ? (
                        <Pressable onPress={() => Linking.openURL(mediaUrl(m.image)).catch(() => {})} accessibilityLabel="Attached picture">
                          <Image source={{ uri: mediaUrl(m.image) }} style={{ width: 200, height: 200, marginTop: 4, borderRadius: 10 }} contentFit="cover" />
                        </Pressable>
                      ) : null}
                      <Text size={12} color={slate[500]} style={{ marginTop: 4 }}>{mine ? "You" : "SwaadExpress"} · {formatDateTime(m.at)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            {ticket.status === "closed" ? <Text size={14} color={slate[500]} align="center" style={{ marginTop: 16 }}>This question is closed. Ask a new one if you still need help.</Text> : (
              <View style={{ marginTop: 16, gap: 12, borderTopWidth: 1, borderColor: colors.border, paddingTop: 16 }}>
                <TextArea accessibilityLabel="Reply" placeholder="Write a reply" maxLength={2000} value={text} onChange={setText} />
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
                  <Uploader folder="grocery/tickets" value={image} onChange={setImage} />
                  <Button icon={Send} busy={Boolean(busy)} disabled={!text.trim() && !image} onPress={send}>Send</Button>
                </View>
              </View>
            )}
          </Card>
        )}
      </Loaded>
    </Page>
  );
}
