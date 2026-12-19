// Saved products (web: Grocery/user/pages/Wishlist.jsx).
import { router } from "expo-router";
import { Heart } from "lucide-react-native";
import { groceryUser } from "../../api/grocery";
import { FloatingCartBar, GroceryScreen } from "../../components/grocery/frame";
import { useQuery } from "../../components/grocery/hooks";
import { useStore } from "../../components/grocery/store";
import { Empty, GButton, GridSkeleton, Loaded, ProductGrid } from "../../components/grocery/ui";

export default function GroceryWishlistScreen() {
  const { place, wishlist } = useStore();
  const query = useQuery(() => groceryUser.get("/wishlist", place), [place]);
  return (
    <GroceryScreen title="Wishlist" bottom={112} overlay={<FloatingCartBar />}>
      <Loaded query={query} skeleton={<GridSkeleton />}>
        {({ items }) => {
          const saved = wishlist.size ? items.filter((p) => wishlist.has(p._id)) : items;
          return saved.length ? (
            <ProductGrid products={saved} />
          ) : (
            <Empty icon={Heart} title="Nothing saved yet" text="Tap the heart on a product to find it here later.">
              <GButton title="Start shopping" onPress={() => router.navigate("/grocery")} />
            </Empty>
          );
        }}
      </Loaded>
    </GroceryScreen>
  );
}
