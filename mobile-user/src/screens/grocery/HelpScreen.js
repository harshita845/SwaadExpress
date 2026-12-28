// Grocery help requests (web: Grocery/user/pages/Help.jsx).
import { useLocalSearchParams } from "expo-router";
import { ChevronDown, Headset, Phone, Send } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native";
import Text from "../../components/ui/Text";
import { inputFont } from "../../components/ui/primitives";
import { useSupportTelHref } from "../../context/AppSettingsContext";
import { groceryUser } from "../../api/grocery";
import { withProtected } from "../../navigation/Protected";
import { GroceryScreen, RoundButton } from "../../components/grocery/frame";
import { formatDateTime, TICKET_STATUS } from "../../components/grocery/format";
import { useAction, useQuery } from "../../components/grocery/hooks";
import Photos from "../../components/grocery/Photos";
import { Card, GButton, Loaded, Picture, usePalette } from "../../components/grocery/ui";

function Input({ multiline, style, ...props }) {
  const p = usePalette();
  return (
    <TextInput
      placeholderTextColor="#99a1af"
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      style={[styles.input, inputFont, { borderColor: p.border, backgroundColor: p.input, color: p.text }, multiline && styles.lines, style]}
      {...props}
    />
  );
}

function Ticket({ ticket, open, onToggle, onChanged }) {
  const p = usePalette();
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  const send = async () => {
    if (!text.trim()) return;
    if (await run(() => groceryUser.post(`/tickets/${ticket._id}/messages`, { text: text.trim() }))) {
      setText("");
      onChanged();
    }
  };
  return (
    <Card>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.ticketHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: p.text }}>
            {ticket.subject}
          </Text>
          <Text style={{ fontSize: 12, lineHeight: 24, color: p.soft }}>{formatDateTime(ticket.lastMessageAt)}</Text>
        </View>
        <View style={styles.ticketStatus}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: p.gold }}>{TICKET_STATUS[ticket.status] || ticket.status}</Text>
          <ChevronDown size={16} color={p.gold} style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }} />
        </View>
      </Pressable>
      {open ? (
        <View style={[styles.thread, { borderTopColor: p.divider }]}>
          {ticket.messages.map((m, i) => {
            const mine = m.from === "OWNER";
            return (
              <View
                key={i}
                style={[
                  styles.bubble,
                  mine
                    ? { alignSelf: "flex-end", backgroundColor: p.isDark ? "rgba(140,105,20,0.3)" : "#F6EDCF" }
                    : { alignSelf: "flex-start", backgroundColor: p.isDark ? "rgba(255,255,255,0.1)" : "#f3f4f6" },
                ]}
              >
                {m.image ? <Picture src={m.image} fit="cover" width={200} style={{ width: 200, height: 160, borderRadius: 8, marginBottom: 8 }} /> : null}
                <Text style={{ fontSize: 14, color: p.text }}>{m.text}</Text>
                <Text style={{ marginTop: 4, fontSize: 10, color: p.soft }}>
                  {mine ? "You" : "SwaadExpress"} · {formatDateTime(m.at)}
                </Text>
              </View>
            );
          })}
          {ticket.status === "closed" ? (
            <Text style={{ textAlign: "center", fontSize: 12, color: p.soft }}>This request is closed.</Text>
          ) : (
            <View style={styles.reply}>
              <Input value={text} onChangeText={setText} maxLength={2000} placeholder="Write a reply" accessibilityLabel="Reply" style={{ flex: 1 }} onSubmitEditing={send} />
              <GButton icon={busy ? undefined : Send} busy={Boolean(busy)} disabled={!text.trim()} onPress={send} accessibilityLabel="Send" />
            </View>
          )}
        </View>
      ) : null}
    </Card>
  );
}

function GroceryHelpScreen() {
  const p = usePalette();
  const params = useLocalSearchParams();
  const orderId = params.orderId || "";
  const number = params.number || "";
  const query = useQuery(() => groceryUser.get("/tickets", { limit: 30 }), [], { every: 30000, orders: true });
  const [opened, setOpened] = useState("");
  const [subject, setSubject] = useState(number ? `Problem with order ${number}` : "");
  const [text, setText] = useState("");
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const { busy, run } = useAction();
  const supportHref = useSupportTelHref();

  const send = async () => {
    const ticket = await run(() => groceryUser.post("/tickets", { subject: subject.trim(), text: text.trim(), image: images[0] || "", orderId: orderId || null }), {
      done: "Sent. We will reply here.",
    });
    if (!ticket) return;
    setText("");
    setImages([]);
    setSubject("");
    setOpened(ticket._id);
    query.reload();
  };

  return (
    <GroceryScreen
      title="Help"
      back={orderId ? `/grocery/orders/${orderId}` : "/grocery/orders"}
      action={<RoundButton icon={Phone} size={16} gold label="Call support" onPress={() => Linking.openURL(supportHref).catch(() => {})} />}
    >
      <Card style={{ padding: 16, gap: 12 }}>
        <View style={styles.formTitle}>
          <Headset size={20} color={p.gold} />
          <Text style={{ fontSize: 14, fontWeight: "800", color: p.text }}>Tell us what happened</Text>
        </View>
        <Input value={subject} onChangeText={setSubject} maxLength={160} placeholder="Subject" accessibilityLabel="Subject" />
        <Input value={text} onChangeText={setText} maxLength={2000} placeholder="Write the details here" accessibilityLabel="Details" multiline />
        <View style={styles.formFoot}>
          <Photos value={images} onChange={setImages} max={1} onBusy={setUploading} />
          <GButton title="Send" busy={Boolean(busy)} disabled={!subject.trim() || !text.trim() || uploading} onPress={send} />
        </View>
      </Card>
      <Loaded query={query}>
        {({ items }) =>
          items.length > 0 ? (
            <View style={{ marginTop: 24 }}>
              <Text style={{ marginBottom: 12, fontSize: 14, fontWeight: "800", color: p.text }}>Your requests</Text>
              <View style={{ gap: 12 }}>
                {items.map((t) => (
                  <Ticket key={t._id} ticket={t} open={opened === t._id} onToggle={() => setOpened(opened === t._id ? "" : t._id)} onChanged={query.reload} />
                ))}
              </View>
            </View>
          ) : null
        }
      </Loaded>
    </GroceryScreen>
  );
}

export default withProtected(GroceryHelpScreen);

const styles = StyleSheet.create({
  input: { minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8, fontSize: 16 },
  lines: { minHeight: 122, paddingVertical: 12, lineHeight: 24, marginBottom: 7 }, // the browser leaves this much under a <textarea>
  ticketHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 16 },
  ticketStatus: { flexDirection: "row", alignItems: "center", gap: 4 },
  thread: { borderTopWidth: 1, padding: 16, gap: 12 },
  bubble: { maxWidth: "85%", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  reply: { flexDirection: "row", gap: 8 },
  formTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  formFoot: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
});
