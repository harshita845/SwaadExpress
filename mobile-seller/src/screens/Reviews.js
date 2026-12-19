// Seller/pages/Reviews.jsx
import { View } from "react-native";
import { sellerApi } from "../api/seller";
import { formatDate } from "../lib/format";
import { useFilters, useQuery } from "../lib/hooks";
import { Empty, ListCard, Page, Text } from "../ui";
import { Picture } from "../ui/inputs";
import { gold, slate } from "../ui/theme";

const Stars = ({ rating }) => (
  <Text size={14} color={gold[600]} accessibilityLabel={`${rating} out of 5`}>{"★".repeat(rating)}<Text size={14} color={slate[300]}>{"★".repeat(5 - rating)}</Text></Text>
);

export default function Reviews() {
  const [f, setFilters] = useFilters();
  const query = useQuery(() => sellerApi.get("/reviews", { page: f.page }), [f.page]);
  return (
    <Page title="Reviews" subtitle="What customers say about your products">
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No reviews yet" />}
        columns={[
          { title: "Product", w: 200, cell: (r) => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Picture src={r.productId?.images?.[0]} />
              <Text size={14} weight={500} numberOfLines={2} style={{ flex: 1 }}>{r.productId?.name}</Text>
            </View>
          ) },
          { title: "Rating", w: 100, cell: (r) => <Stars rating={r.rating} /> },
          { title: "Comment", w: 240, cell: (r) => r.comment || "-" },
          { title: "Customer", cell: (r) => r.userId?.name || "-" },
          { title: "Date", w: 120, cell: (r) => formatDate(r.createdAt) },
        ]}
      />
    </Page>
  );
}
