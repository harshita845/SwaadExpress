// Seller/pages/Notifications.jsx
import { router } from "expo-router";
import { Bell } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { sellerApi } from "../api/seller";
import { refresh, SELLER_EVENT } from "../lib/events";
import { formatDateTime } from "../lib/format";
import { useAction, useFilters, useQuery } from "../lib/hooks";
import { useSession } from "../session";
import { Button, Card, Empty, Loaded, Page, Pager, Text } from "../ui";
import { colors, gold, slate } from "../ui/theme";

export default function Notifications() {
  const { isApproved, can } = useSession();
  const [f, setFilters] = useFilters();
  const query = useQuery(() => sellerApi.get("/notifications", { page: f.page }), [f.page], { event: SELLER_EVENT });
  const { busy, run } = useAction();
  const readAll = async () => {
    if (await run(() => sellerApi.post("/notifications/read", {}))) refresh();
  };
  const open = (n) => {
    if (!n.isRead) sellerApi.post("/notifications/read", { ids: [n._id] }).then(refresh).catch(() => {});
    if (n.orderId && isApproved && can("orders")) router.push(`/orders/${n.orderId}`);
    else if (n.type === "grocery_ticket") router.push("/help");
  };
  return (
    <Page title="Notifications" actions={query.data?.unread > 0 ? <Button variant="outline" busy={Boolean(busy)} onPress={readAll}>Mark all read</Button> : null}>
      <Card flush>
        <Loaded query={query}>
          {(page) => (!page.items.length ? (
            <Empty title="No notifications yet"><View style={{ alignItems: "center", marginTop: 8 }}><Bell size={32} color={gold[400]} /></View></Empty>
          ) : (
            <>
              {page.items.map((n, i) => (
                <Pressable key={n._id} onPress={() => open(n)} style={({ pressed }) => [{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: colors.border }, (!n.isRead || pressed) && { backgroundColor: pressed ? gold[50] : "rgba(251,247,235,0.6)" }]}>
                  <View style={{ marginTop: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: n.isRead ? "transparent" : gold[500] }} accessibilityLabel={n.isRead ? undefined : "Not read"} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text size={14} weight={n.isRead ? 400 : 600}>{n.title}</Text>
                    {n.body ? <Text size={14} color={slate[600]}>{n.body}</Text> : null}
                    <Text size={12} color={slate[500]} style={{ lineHeight: 24 }}>{formatDateTime(n.createdAt)}</Text>
                  </View>
                </Pressable>
              ))}
              <Pager data={page} onPage={(next) => setFilters({ page: next })} />
            </>
          ))}
        </Loaded>
      </Card>
    </Page>
  );
}
