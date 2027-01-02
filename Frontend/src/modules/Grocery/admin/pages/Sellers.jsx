import { Link, useNavigate } from "react-router-dom"
import { Plus, Trash2 } from "lucide-react"
import { adminApi } from "../../shared/api"
import { useFilters, useQuery } from "../../shared/hooks"
import { formatDate } from "../../shared/format"
import { Button, ConfirmButton, Empty, ListCard, Page, Picture, Pill, SearchBox, Select, Tabs } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"

export default function Sellers() {
  const navigate = useNavigate()
  const [f, setFilters] = useFilters()
  const query = useQuery(() => adminApi.get("/sellers", { page: f.page, q: f.q, status: f.status, isActive: f.isActive }), [JSON.stringify(f)], { event: GROCERY_EVENT })
  return (
    <Page title="Sellers" subtitle="Shops that sell groceries" actions={<Button asChild><Link to={`${BASE}/sellers/new`}><Plus />Add seller</Link></Button>}>
      <Tabs value={f.status || ""} onChange={(status) => setFilters({ status })} tabs={[["", "All"], ["pending", "Waiting for approval"], ["approved", "Approved"], ["rejected", "Rejected"]]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(s) => navigate(`${BASE}/sellers/${s._id}`)}
        empty={<Empty title="No sellers here">Shops apply from the seller panel, or you can add one yourself.</Empty>}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Shop, owner or phone" />
            <Select aria-label="Account" className="w-44" value={f.isActive} onChange={(isActive) => setFilters({ isActive })} options={[["", "On and off"], ["true", "Switched on"], ["false", "Switched off"]]} />
          </>
        )}
        columns={[
          { title: "Shop", cell: (s) => <div className="flex items-center gap-3"><Picture src={s.logo} /><span><span className="block font-semibold text-slate-900">{s.shopName}</span><span className="block text-xs text-slate-500">{[s.address?.locality, s.address?.city].filter(Boolean).join(", ")}</span></span></div> },
          { title: "Owner", cell: (s) => <>{s.ownerName}<span className="block text-xs text-slate-500">{s.phone}</span></> },
          { title: "Delivers within", right: true, cell: (s) => `${s.serviceRadiusKm} km` },
          { title: "Joined", cell: (s) => formatDate(s.createdAt) },
          { title: "Status", cell: (s) => <span className="flex gap-1"><Pill status={s.status} />{!s.isActive && <Pill label="Switched off" tone="gray" />}{s.status === "approved" && s.isActive && !s.isOpen && <Pill label="Shop closed" tone="gray" />}</span> },
          {
            title: "",
            right: true,
            cell: (s) => (
              <ConfirmButton
                size="icon-sm"
                variant="ghost"
                danger
                aria-label={`Delete ${s.shopName}`}
                title={`Delete ${s.shopName}?`}
                body="This removes the shop, its staff, products, counter bills and personal details for good. Past orders and payouts stay in your accounts as &quot;Deleted shop&quot;. Running orders, open returns and the return period must be over. Money still owed is added to Seller Payouts."
                confirmLabel="Delete"
                done="Seller deleted"
                onConfirm={async () => {
                  await adminApi.del(`/sellers/${s._id}`)
                  query.reload()
                  window.dispatchEvent(new Event(GROCERY_EVENT))
                }}
              >
                <Trash2 />
              </ConfirmButton>
            ),
          },
        ]}
      />
    </Page>
  )
}
