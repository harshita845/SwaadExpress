import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ChevronRight, LifeBuoy, RotateCw, ShoppingBag } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@food/utils/utils"
import ServiceSwitch from "../ServiceSwitch"
import { useAction, useQuery } from "../../shared/hooks"
import { formatDateTime, money } from "../../shared/format"
import { userApi } from "../api"
import { Screen } from "../Layout"
import { isLive, ORDER_WORDS, statusTone } from "../status"
import { ORDER_EVENT, useStore } from "../store"
import { Button, CARD, Empty, GOLD_TEXT, Loaded, Picture, Skeleton, SOFT_TEXT } from "../ui"

/** Puts an old order's items back in the cart and opens it. */
export function useReorder() {
  const { setCart, openStoreConflict } = useStore()
  const navigate = useNavigate()
  const { busy, run } = useAction()
  const reorder = (orderId) => run(async () => {
    try {
      const { cart, skipped } = await userApi.post(`/orders/${orderId}/reorder`)
      setCart(cart)
      if (skipped.length) toast.message(`Not available now: ${skipped.join(", ")}`)
      navigate("/grocery/cart")
    } catch (err) {
      if (openStoreConflict(err, {
        run: async () => {
          const { cart, skipped } = await userApi.post(`/orders/${orderId}/reorder`)
          setCart(cart)
          if (skipped.length) toast.message(`Not available now: ${skipped.join(", ")}`)
          navigate("/grocery/cart")
        },
      })) return
      throw err
    }
  }, { key: orderId })
  return { busy, reorder }
}

function OrderCard({ order, busy, onReorder }) {
  const live = isLive(order.status)
  const names = order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")
  return (
    <li className={cn(CARD, "p-4", live && "!border-[#D4AF37]")}>
      <Link to={`/grocery/orders/${order._id}`} className="block">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0"><span className="block truncate text-base sm:text-[17px] font-extrabold">{order.seller?.shopName}</span><span className={cn("mt-0.5 block text-sm", SOFT_TEXT)}>{order.orderNumber} · {formatDateTime(order.createdAt)}</span></span>
          <span className={cn("flex shrink-0 items-center gap-0.5 text-sm font-bold", statusTone(order.status))}>{order.returnStatus && order.returnStatus !== "none" ? "Return" : ORDER_WORDS[order.status][0]}<ChevronRight className="h-4 w-4" /></span>
        </span>
        <span className="mt-3 flex items-center gap-2">
          {order.items.slice(0, 4).map((i) => <Picture key={i.variantId} src={i.image} className="h-11 w-11 rounded-lg bg-white" />)}
          {order.items.length > 4 && <span className={cn("text-sm font-bold", SOFT_TEXT)}>+{order.items.length - 4}</span>}
        </span>
        <span className={cn("mt-2.5 line-clamp-1 block text-sm", SOFT_TEXT)}>{names}</span>
      </Link>
      <div className="mt-3 flex items-center justify-between border-t border-[#F0EADB] pt-3 dark:border-[#2A2418]">
        <span className="text-base font-extrabold">{money(order.total)}</span>
        {live
          ? <Link to={`/grocery/orders/${order._id}`} className={cn("text-base font-bold", GOLD_TEXT)}>Track order</Link>
          : <Button tone="quiet" className="!py-2 text-[15px]" busy={busy} onClick={() => onReorder(order._id)}><RotateCw className="h-4 w-4" />Order again</Button>}
      </div>
    </li>
  )
}

export default function Orders() {
  const [limit, setLimit] = useState(15)
  const query = useQuery(() => userApi.get("/orders", { limit }), [limit], { every: 30000, event: ORDER_EVENT })
  const { busy, reorder } = useReorder()
  return (
    <Screen narrow title="Your grocery orders" back="/grocery" action={<Link to="/grocery/help" aria-label="Help" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ECE5D3] dark:border-[#2A2418]"><LifeBuoy className="h-5 w-5" /></Link>}>
      <ServiceSwitch side="grocery" foodPath="/food/user/orders" groceryPath="/grocery/orders" className="mb-4 max-w-xs md:hidden" />
      <Loaded query={query} skeleton={<div className="space-y-4">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-44" />)}</div>}>
        {({ items, total }) => (items.length ? (
          <>
            <ul className="space-y-4">{items.map((o) => <OrderCard key={o._id} order={o} busy={busy === o._id} onReorder={reorder} />)}</ul>
            {total > items.length && limit < 100 && <div className="mt-5 text-center"><Button tone="line" busy={query.loading} onClick={() => setLimit(limit + 15)}>Show more</Button></div>}
          </>
        ) : <Empty icon={ShoppingBag} title="No grocery orders yet" text="Your orders will show up here."><Button as={Link} to="/grocery">Start shopping</Button></Empty>)}
      </Loaded>
    </Screen>
  )
}
