import { useNavigate } from "react-router-dom"
import { Bell } from "lucide-react"
import { cn } from "@food/utils/utils"
import { useAction, useFilters, useQuery } from "../../Grocery/shared/hooks"
import { formatDateTime } from "../../Grocery/shared/format"
import { Button, Card, Empty, Loaded, Page, Pager } from "../../Grocery/shared/ui"
import { BASE, SELLER_EVENT, refresh, sellerApi } from "../api"
import { useSession } from "../session"

export default function Notifications() {
  const navigate = useNavigate()
  const { isApproved, can } = useSession()
  const [f, setFilters] = useFilters()
  const query = useQuery(() => sellerApi.get("/notifications", { page: f.page }), [f.page], { event: SELLER_EVENT })
  const { busy, run } = useAction()
  const readAll = async () => { if (await run(() => sellerApi.post("/notifications/read", {}))) refresh() }
  const open = async (n) => {
    if (!n.isRead) sellerApi.post("/notifications/read", { ids: [n._id] }).then(refresh).catch(() => {})
    if (n.orderId && isApproved && can("orders")) navigate(`${BASE}/orders/${n.orderId}`)
    else if (n.type === "grocery_ticket") navigate(`${BASE}/help`)
  }
  return (
    <Page title="Notifications" actions={query.data?.unread > 0 && <Button variant="outline" busy={Boolean(busy)} onClick={readAll}>Mark all read</Button>}>
      <Card flush>
        <Loaded query={query}>
          {(page) => (!page.items.length ? <Empty title="No notifications yet"><Bell className="mx-auto mt-2 h-8 w-8 text-gold-400" /></Empty> : (
            <>
              <ul className="divide-y divide-border">
                {page.items.map((n) => (
                  <li key={n._id}>
                    <button type="button" onClick={() => open(n)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-gold-50", !n.isRead && "bg-gold-50/60")}>
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-gold-500")} aria-label={n.isRead ? undefined : "Not read"} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm text-slate-900", !n.isRead && "font-semibold")}>{n.title}</span>
                        {n.body && <span className="block text-sm text-slate-600">{n.body}</span>}
                        <span className="text-xs text-slate-500">{formatDateTime(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Pager data={page} onPage={(next) => setFilters({ page: next })} />
            </>
          ))}
        </Loaded>
      </Card>
    </Page>
  )
}
