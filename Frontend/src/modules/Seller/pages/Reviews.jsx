import { useFilters, useQuery } from "../../Grocery/shared/hooks"
import { formatDate } from "../../Grocery/shared/format"
import { Empty, ListCard, Page, Picture } from "../../Grocery/shared/ui"
import { sellerApi } from "../api"

const Stars = ({ rating }) => <span className="whitespace-nowrap text-gold-600" aria-label={`${rating} out of 5`}>{"★".repeat(rating)}<span className="text-slate-300">{"★".repeat(5 - rating)}</span></span>

export default function Reviews() {
  const [f, setFilters] = useFilters()
  const query = useQuery(() => sellerApi.get("/reviews", { page: f.page }), [f.page])
  return (
    <Page title="Reviews" subtitle="What customers say about your products">
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No reviews yet" />}
        columns={[
          { title: "Product", cell: (r) => <div className="flex items-center gap-3"><Picture src={r.productId?.images?.[0]} /><span className="max-w-60 truncate font-medium">{r.productId?.name}</span></div> },
          { title: "Rating", cell: (r) => <Stars rating={r.rating} /> },
          { title: "Comment", cell: (r) => <span className="block max-w-md whitespace-pre-line">{r.comment || "-"}</span> },
          { title: "Customer", cell: (r) => r.userId?.name || "-" },
          { title: "Date", cell: (r) => formatDate(r.createdAt) },
        ]}
      />
    </Page>
  )
}
