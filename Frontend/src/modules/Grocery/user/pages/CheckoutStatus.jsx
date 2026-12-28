import { useEffect } from "react"
import { Link, useParams } from "react-router-dom"
import { motion } from "framer-motion"
import { Check, CircleAlert, Loader2, Wallet, X } from "lucide-react"
import { cn } from "@food/utils/utils"
import { useQuery } from "../../shared/hooks"
import { money } from "../../shared/format"
import { userApi } from "../api"
import { isLive, ORDER_WORDS, statusTone } from "../status"
import { ORDER_EVENT, useStore } from "../store"
import { Button, CARD, Empty, GOLD_TEXT, Loaded, SOFT_TEXT } from "../ui"

/** While a payment is being confirmed the page asks every 3 seconds, then only until the order has ended. */
const askAgain = (data) => (!data || data.paymentStatus === "created" ? 3000 : data.orders.some((o) => isLive(o.status)) ? 20000 : 0)

/** Shown after checkout. An order the shop turns down says so here, instead of still being on its way. */
export default function CheckoutStatus() {
  const { id } = useParams()
  const { reloadCart, settings } = useStore()
  const query = useQuery(() => userApi.get(`/checkout/${id}`), [id], { every: askAgain, event: ORDER_EVENT })
  const status = query.data?.paymentStatus
  const done = status === "paid" || status === "not_required"
  useEffect(() => {
    if (done) reloadCart()
  }, [done, reloadCart])

  return (
    <Loaded query={query}>
      {({ orders, total, walletPaid, payable, paymentMethod }) => {
        if (status === "created") return <Empty icon={Loader2} title="Confirming your payment" text="This usually takes a few seconds. Please keep this page open." />
        if (status === "late_refunded") return <Empty icon={Wallet} title="The money is in your wallet" text={`Your payment of ${money(payable)} arrived after the order had expired, so we added it to your SwaadExpress wallet.`}><Button as={Link} to="/grocery/cart">Back to cart</Button></Empty>
        if (!done) return <Empty icon={CircleAlert} title="The payment was not completed" text="No order was placed and your cart is still here. If money left your account, it will be added to your wallet."><Button as={Link} to="/grocery/cart">Back to cart</Button></Empty>
        const ended = orders.length > 0 && orders.every((o) => !isLive(o.status)) ? orders[0].status : ""
        const cancelled = ended === "cancelled"
        const refunded = orders.reduce((sum, o) => sum + (o.refundedAmount || 0), 0)
        return (
          <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
            <motion.span key={cancelled ? "cancelled" : "placed"} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 15 }} className={cn("flex h-24 w-24 items-center justify-center rounded-full", cancelled ? "bg-red-600/10" : "bg-gold-gradient")}>{cancelled ? <X className="h-12 w-12 text-red-600 dark:text-red-400" strokeWidth={3} /> : <Check className="h-12 w-12 text-[#17130B]" strokeWidth={3} />}</motion.span>
            <h1 className="mt-6 text-2xl font-extrabold">{cancelled ? "Order cancelled" : ended ? "Order delivered" : "Order placed"}</h1>
            {ended ? <p className={cn("mt-1 text-sm", SOFT_TEXT)}>{cancelled ? orders[0].cancelReason || "This order was cancelled." : ORDER_WORDS[ended][1]}</p> : <p className={cn("mt-1 text-sm", SOFT_TEXT)}>{settings?.etaLabel ? `It should reach you in about ${settings.etaLabel}.` : "The shop has your order."} {paymentMethod === "cod" ? `Please keep ${money(payable)} ready.` : `${money(total)} paid${walletPaid > 0 && payable > 0 ? `, ${money(walletPaid)} of it from your wallet` : ""}.`}</p>}
            {refunded > 0 && <p className="mt-2 text-sm font-semibold text-[#067647] dark:text-[#48c479]">{money(refunded)} was added to your wallet.</p>}
            <ul className="mt-6 w-full space-y-3 text-left">
              {orders.map((o) => (
                <li key={o._id}><Link to={`/grocery/orders/${o._id}`} className={cn(CARD, "flex items-center justify-between p-4")}><span><span className="block text-sm font-bold">{o.orderNumber}</span><span className={cn("text-xs", SOFT_TEXT)}>{money(o.pricing.total)}</span></span><span className={cn("text-sm font-bold", isLive(o.status) ? GOLD_TEXT : statusTone(o.status))}>{isLive(o.status) ? "Track" : ORDER_WORDS[o.status][0]}</span></Link></li>
              ))}
            </ul>
            <Button as={Link} to="/grocery" tone="line" className="mt-6">Continue shopping</Button>
          </div>
        )
      }}
    </Loaded>
  )
}
