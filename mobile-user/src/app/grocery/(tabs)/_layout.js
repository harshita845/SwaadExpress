// Bottom tabs of grocery: Home, Categories, Search, Orders (Profile opens the food profile).
import { Tabs } from "expo-router";
import { GroceryTabBar } from "../../../components/grocery/frame";
import { usePalette } from "../../../components/grocery/ui";

export default function GroceryTabsLayout() {
  const p = usePalette();
  return (
    <Tabs
      tabBar={(props) => <GroceryTabBar {...props} />}
      backBehavior="firstRoute"
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: p.page } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="categories" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="orders" />
    </Tabs>
  );
}
