// The signed-in panel: header, menu, bottom bar and the new-order window around every page.
import { Redirect, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, View } from "react-native";
import NewOrders from "../../components/NewOrders";
import OrderAlertSetup from "../../components/OrderAlertSetup";
import { Drawer, Header, TabBar, useCounts } from "../../components/Shell";
import { useSession } from "../../session";
import { Button, Card, Empty, Spinner, Text } from "../../ui";
import { colors, slate } from "../../ui/theme";

function Panel() {
  const { isApproved } = useSession();
  const [menu, setMenu] = useState(false);
  const { counts, unread } = useCounts();
  // Back closes the menu first.
  useEffect(() => {
    if (!menu) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu(false);
      return true;
    });
    return () => sub.remove();
  }, [menu]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.page }}>
      <Header unread={unread} onMenu={() => setMenu(true)} />
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page }, animation: "slide_from_right" }} />
      </View>
      <TabBar counts={counts} />
      <Drawer open={menu} onClose={() => setMenu(false)} counts={counts} />
      {isApproved ? <NewOrders /> : null}
      {isApproved ? <OrderAlertSetup /> : null}
    </KeyboardAvoidingView>
  );
}

export default function PanelLayout() {
  const session = useSession();
  if (session.status === "start") return null;
  if (session.status === "loading") {
    if (!session.problem) return <Spinner />;
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: colors.page }}>
        <Card>
          <Empty title="The panel could not be loaded">
            <View style={{ alignItems: "center", gap: 12 }}>
              <Text size={14} color={slate[500]} align="center">{session.problem}</Text>
              <Button variant="outline" onPress={session.reload}>Try again</Button>
            </View>
          </Empty>
        </Card>
      </View>
    );
  }
  if (session.status === "out") return <Redirect href="/login" />;
  return <Panel />;
}
