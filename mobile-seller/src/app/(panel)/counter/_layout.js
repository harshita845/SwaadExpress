// Seller/pages/Counter.jsx + Grocery/pos/index.jsx: the counter of this shop, for the owner and staff.
import { Stack } from "expo-router";
import { useMemo } from "react";
import { View } from "react-native";
import { counterApi } from "../../../api/seller";
import Allowed from "../../../components/Allowed";
import { PosContext } from "../../../pos/context";
import CounterNav, { openPages } from "../../../pos/CounterNav";
import { useSession } from "../../../session";
import { Empty } from "../../../ui";
import { colors } from "../../../ui/theme";

const BASE = "/counter";

function Counter() {
  const { seller, can } = useSession();
  const value = useMemo(() => ({ api: counterApi, base: BASE, shop: seller, can }), [seller, can]);
  if (!openPages(can).length) return <Empty title="You do not have access to the counter" />;
  return (
    <PosContext.Provider value={value}>
      <View style={{ flex: 1 }}>
        <CounterNav base={BASE} can={can} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page }, animation: "none" }} />
      </View>
    </PosContext.Provider>
  );
}

export default function CounterLayout() {
  return <Allowed to="counter"><Counter /></Allowed>;
}
