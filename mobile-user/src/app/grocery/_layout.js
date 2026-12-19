// Grocery screens share one store (cart, wishlist, live order updates). Food screens never mount it.
import { Stack } from "expo-router";
import { GroceryStoreProvider } from "../../components/grocery/store";
import { usePalette } from "../../components/grocery/ui";

export default function GroceryLayout() {
  const p = usePalette();
  return (
    <GroceryStoreProvider>
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: p.page } }} />
    </GroceryStoreProvider>
  );
}
