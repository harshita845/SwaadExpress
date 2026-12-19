// Grocery/pos/index.jsx: the counter's pages and the staff permissions of which one is enough (the
// same rules as on the server), with the row of page links on top.
import { router, usePathname } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../ui";
import { colors, gold, slate } from "../ui/theme";

export const PAGES = [
  ["till", "Till", ["pos"]],
  ["bills", "Bills", ["pos", "reports"]],
  ["customers", "Customers", ["parties", "pos"]],
  ["suppliers", "Suppliers", ["parties", "pos"]],
  ["purchases", "Purchases", ["stock"]],
  ["stock-count", "Stock count", ["stock"]],
  ["reports", "Reports", ["reports", "stock", "pos"]],
  ["settings", "Settings", ["pos"]],
];

export const openPages = (can) => PAGES.filter(([, , permissions]) => permissions.some(can));

export default function CounterNav({ base, can }) {
  const pathname = usePathname();
  return (
    <View style={{ borderBottomWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF" }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 4 }} accessibilityLabel="Counter">
        {openPages(can).map(([path, name]) => {
          const active = pathname === `${base}/${path}` || pathname.startsWith(`${base}/${path}/`);
          return (
            <Pressable key={path} onPress={() => router.navigate(`${base}/${path}`)} accessibilityRole="tab" accessibilityState={{ selected: active }} style={{ paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 2, borderColor: active ? gold[600] : "transparent" }}>
              <Text size={14} weight={600} color={active ? gold[800] : slate[600]}>{name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
