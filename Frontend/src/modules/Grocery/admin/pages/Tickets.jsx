import { useNavigate } from "react-router-dom"
import { adminApi } from "../../shared/api"
import { useFilters, useQuery } from "../../shared/hooks"
import { formatDateTime } from "../../shared/format"
import { Empty, ListCard, Page, Pill, Select, Tabs } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"

export const FROM = { USER: "Customer", SELLER: "Seller" }

export default function Tickets() {
  const navigate = useNavigate()
  const [f, setFilters] = useFilters()
  const query = useQuery(() => adminApi.get("/tickets", { page: f.page, status: f.status, ownerType: f.ownerType }), [JSON.stringify(f)], { every: 30000, event: GROCERY_EVENT })
  return (
    <Page title="Support Tickets" subtitle="Questions from grocery customers and sellers">
      <Tabs value={f.status || ""} onChange={(status) => setFilters({ status })} tabs={[["", "All"], ["open", "Open"], ["in_progress", "In progress"], ["closed", "Closed"]]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(t) => navigate(`${BASE}/tickets/${t._id}`)} empty={<Empty title="No tickets here" />}
        filters={<Select aria-label="From" className="w-52" value={f.ownerType} onChange={(ownerType) => setFilters({ ownerType })} options={[["", "Customers and sellers"], ["USER", "Customers"], ["SELLER", "Sellers"]]} />}
        columns={[
          { title: "Subject", cell: (t) => <><span className="font-semibold text-slate-900">{t.subject}</span><span className="block max-w-md truncate text-xs text-slate-500">{t.messages.at(-1)?.text}</span></> },
          { title: "From", cell: (t) => <>{t.owner?.name || "-"}<span className="block text-xs text-slate-500">{FROM[t.ownerType]} · {t.owner?.phone}</span></> },
          { title: "Last message", cell: (t) => <>{formatDateTime(t.lastMessageAt)}{t.status !== "closed" && t.messages.at(-1)?.from === "OWNER" && <span className="block text-xs font-semibold text-gold-700">Waiting for a reply</span>}</> },
          { title: "Status", cell: (t) => <Pill status={t.status} /> },
        ]}
      />
    </Page>
  )
}
