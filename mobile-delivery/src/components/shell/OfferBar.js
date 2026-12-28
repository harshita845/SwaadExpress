// The phone rings for a new order on every page. A grocery offer opens by itself; a food offer comes up on the
// Feed, so on the pages over the tabs (Pocket and Profile sub-pages, help, notifications) this bar leads to it.
// The tabs have it in ShellOverlays; it sits at the same height here, above a page's own bottom button.
import { usePathname } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useDelivery } from "../../context/DeliveryContext";
import { FoodOfferBanner, TABS } from "../grocery/GroceryJobs";
import { useTabBarHeight } from "./DeliveryTabBar";

export default function OfferBar() {
  const { visibleOffer } = useDelivery();
  const pathname = usePathname();
  const bottom = useTabBarHeight() + 19;
  if (!visibleOffer || TABS.includes(pathname)) return null;
  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom }]}>
      <FoodOfferBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", left: 0, right: 0, paddingHorizontal: 18, zIndex: 300 },
});
