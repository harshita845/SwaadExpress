import { Star } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useAction, useFilters, useQuery } from "../../shared/hooks"
import { formatDate } from "../../shared/format"
import { Button, Empty, ListCard, Page, Picture, Pill, Tabs } from "../../shared/ui"
import { GROCERY_EVENT } from "../menu"

const Stars = ({ rating }) => (
  <span className="flex" role="img" aria-label={`${rating} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-4 h-4 ${n <= rating ? "fill-gold-400 text-gold-500" : "text-slate-300"}`} />)}</span>
)

export default function Reviews() {
  const [f, setFilters] = useFilters({ status: "pending" })
  const { busy, run } = useAction()
  const query = useQuery(() => adminApi.get("/reviews", { page: f.page, status: f.status }), [JSON.stringify(f)], { event: GROCERY_EVENT })
  const decide = (review, status) => run(async () => {
    await adminApi.post(`/reviews/${review._id}/decide`, { status })
    window.dispatchEvent(new Event(GROCERY_EVENT))
  }, { key: review._id + status, done: status === "approved" ? "Review is now public" : "Review hidden" })
  return (
    <Page title="Reviews" subtitle="A review is public only after you approve it">
      <Tabs value={f.status} onChange={(status) => setFilters({ status })} tabs={[["pending", "To check"], ["approved", "Public"], ["rejected", "Hidden"], ["", "All"]]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No reviews here" />}
        columns={[
          { title: "Product", cell: (r) => <div className="flex items-center gap-3"><Picture src={r.productId?.images?.[0]} /><span className="font-semibold text-slate-900">{r.productId?.name || "Removed product"}</span></div> },
          { title: "Review", className: "max-w-md", cell: (r) => <><Stars rating={r.rating} /><p className="mt-1">{r.comment || <span className="text-slate-500">No text</span>}</p>{r.images.length > 0 && <div className="mt-2 flex gap-1">{r.images.map((src) => <Picture key={src} src={src} />)}</div>}</> },
          { title: "Customer", cell: (r) => <>{r.userId?.name || "Customer"}<span className="block text-xs text-slate-500">{formatDate(r.createdAt)}</span></> },
          { title: "Status", cell: (r) => <Pill status={r.status} label={{ pending: "To check", approved: "Public", rejected: "Hidden" }[r.status]} /> },
          {
            title: "", cell: (r) => (
              <span className="flex gap-2">
                {r.status !== "approved" && <Button size="sm" busy={busy === `${r._id}approved`} disabled={Boolean(busy)} onClick={() => decide(r, "approved")}>Publish</Button>}
                {r.status !== "rejected" && <Button size="sm" variant="outline" busy={busy === `${r._id}rejected`} disabled={Boolean(busy)} onClick={() => decide(r, "rejected")}>Hide</Button>}
              </span>
            ),
          },
        ]}
      />
    </Page>
  )
}
