// All grocery categories (web: Grocery/user/pages/Categories.jsx).
import { View } from "react-native";
import { groceryPublic } from "../../api/grocery";
import { GroceryOff, GroceryScreen, useGroceryOff } from "../../components/grocery/frame";
import { useQuery } from "../../components/grocery/hooks";
import { openCategory } from "../../components/grocery/links";
import { Empty, Loaded, SectionTitle, TileGrid } from "../../components/grocery/ui";

export default function GroceryCategoriesScreen() {
  const off = useGroceryOff();
  const query = useQuery(() => groceryPublic.get("/categories"), [], { cacheKey: "grocery:categories" });
  return (
    <GroceryScreen title="Categories" back="/grocery">
      {off ? (
        <GroceryOff />
      ) : (
        <Loaded query={query}>
          {(tree) => {
            const filled = tree.filter((h) => h.children.length);
            if (!filled.length) return <Empty title="Categories are coming soon" />;
            return (
              <View style={{ gap: 32 }}>
                {filled.map((header) => (
                  <View key={header._id}>
                    <SectionTitle title={header.name} onSeeAll={() => openCategory(header)} />
                    <TileGrid categories={header.children} onPick={openCategory} />
                  </View>
                ))}
              </View>
            );
          }}
        </Loaded>
      )}
    </GroceryScreen>
  );
}
