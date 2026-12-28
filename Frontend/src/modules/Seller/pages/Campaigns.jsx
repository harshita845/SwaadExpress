import { useDeferredValue, useState } from "react"
import { Megaphone } from "lucide-react"
import { useAction, useQuery } from "../../Grocery/shared/hooks"
import { formatDate, formatDateTime, money } from "../../Grocery/shared/format"
import { Button, Card, ConfirmButton, Empty, Loaded, Modal, Page, Picture, Pill, SearchBox, Spinner } from "../../Grocery/shared/ui"
import { SELLER_EVENT, refresh, sellerApi } from "../api"

const discountText = (c) => (c.discountType === "percent"
  ? `${c.discountValue}% off${c.maxDiscount ? `, up to ${money(c.maxDiscount)}` : ""}`
  : `${money(c.discountValue)} off`)

function ChooseProducts({ campaign, onClose }) {
  const [q, setQ] = useState("")
  const search = useDeferredValue(q.trim())
  const products = useQuery(() => sellerApi.get("/products", { approvalStatus: "approved", limit: 100, q: search }), [search])
  const [chosen, setChosen] = useState(() => new Set((campaign.entry?.status === "joined" ? campaign.entry.productIds : []).map(String)))
  const { busy, run } = useAction()
  const list = products.data?.items || []
  const more = (products.data?.total || 0) - list.length
  const flip = (id) => setChosen((now) => {
    const next = new Set(now)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const save = async () => {
    if (await run(() => sellerApi.put(`/campaigns/${campaign._id}`, { join: true, productIds: [...chosen] }), { done: "You joined the campaign" })) {
      refresh()
      onClose()
    }
  }
  return (
    <Modal
      open onClose={onClose} wide title={`Join ${campaign.name}`}
      subtitle={`${discountText(campaign)}. The discount comes out of your price. Products outside the campaign's categories are left out.`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!chosen.size} onClick={save}>Join with {chosen.size} {chosen.size === 1 ? "product" : "products"}</Button></>}
    >
      <SearchBox value={q} onChange={setQ} placeholder="Find a product" className="mb-3" />
      {products.loading && !products.data ? <Spinner /> : !list.length ? <Empty title="No approved products" /> : (
        <ul className="divide-y divide-border">
          {list.map((p) => (
            <li key={p._id}>
              <label className="flex cursor-pointer items-center gap-3 py-2">
                <input type="checkbox" name="product" className="h-4 w-4 accent-gold-600" checked={chosen.has(p._id)} onChange={() => flip(p._id)} />
                <Picture src={p.images?.[0]} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{p.name}</span>
                <span className="text-sm text-slate-600">{money(p.minPrice)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="mt-2 text-xs text-slate-500">{more} more products. Search to find them; products you already ticked stay ticked.</p>}
    </Modal>
  )
}

function CampaignCard({ campaign: c, onJoin }) {
  const joined = c.entry?.status === "joined"
  const running = new Date(c.startsAt) <= new Date()
  return (
    <Card flush className="overflow-hidden">
      {c.bannerImage && <Picture src={c.bannerImage} className="h-36 w-full rounded-none" />}
      <div className="space-y-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-slate-900">{c.name}</h2>
          {c.entry && <Pill status={c.entry.status} />}
          {running && <Pill label="Running now" tone="green" />}
        </div>
        <p className="text-sm font-semibold text-gold-700">{discountText(c)}</p>
        {c.description && <p className="text-sm text-slate-600">{c.description}</p>}
        <p className="text-xs text-slate-500">
          {formatDateTime(c.startsAt)} to {formatDateTime(c.endsAt)}
          <br />{c.canJoin ? `Join by ${formatDate(c.joinBy)}` : "Joining has closed"}
          {joined && <><br />{c.entry.productIds.length} of your products are in it</>}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {c.canJoin && <Button size="sm" onClick={() => onJoin(c)}>{joined ? "Change products" : "Join"}</Button>}
          {joined && (
            <ConfirmButton
              size="sm" variant="outline" danger title="Leave this campaign?" body="Your products go back to their normal price." confirmLabel="Leave"
              done="You left the campaign" onConfirm={async () => { await sellerApi.put(`/campaigns/${c._id}`, { join: false }); refresh() }}
            >Leave</ConfirmButton>
          )}
        </div>
      </div>
    </Card>
  )
}

export default function Campaigns() {
  const query = useQuery(() => sellerApi.get("/campaigns"), [], { event: SELLER_EVENT })
  const [joining, setJoining] = useState(null)
  return (
    <Page title="Campaigns" subtitle="Sales run by SwaadExpress. Join with your products to be shown to more customers.">
      <Loaded query={query}>
        {(list) => (!list.length ? <Card><Empty title="No campaigns right now"><Megaphone className="mx-auto mt-2 h-8 w-8 text-gold-500" /></Empty></Card> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((c) => <CampaignCard key={c._id} campaign={c} onJoin={setJoining} />)}
          </div>
        ))}
      </Loaded>
      {joining && <ChooseProducts campaign={joining} onClose={() => setJoining(null)} />}
    </Page>
  )
}
