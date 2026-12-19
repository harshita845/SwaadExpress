import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { BellRing } from "lucide-react"
import ring from "@food/assets/audio/restaurant-order-ring.wav"
import { useAction, useQuery } from "../Grocery/shared/hooks"
import { money } from "../Grocery/shared/format"
import { Button, ConfirmButton, Modal } from "../Grocery/shared/ui"
import { BASE, SELLER_EVENT, refresh, sellerApi } from "./api"
import { useSession } from "./session"

function useNow(on) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!on) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [on])
  return now
}
const left = (until, now) => {
  const seconds = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/**
 * Rings and asks while an order waits for the shop. It reads the list itself, so an order is not
 * missed when the live connection dropped. "Later" stops the ringing for that order only.
 */
export default function NewOrders() {
  const { can } = useSession()
  const navigate = useNavigate()
  const allowed = can("orders")
  const query = useQuery(() => (allowed ? sellerApi.get("/orders", { status: "placed", limit: 20 }) : Promise.resolve({ items: [] })), [allowed], { every: 20000, event: SELLER_EVENT })
  const [later, setLater] = useState(() => new Set())
  const [muted, setMuted] = useState(false)
  const audio = useRef(null)
  const { busy, run } = useAction()
  const order = (query.data?.items || []).find((o) => !later.has(o._id))
  const now = useNow(Boolean(order))

  useEffect(() => {
    if (!order) return undefined
    const sound = audio.current || (audio.current = Object.assign(new Audio(ring), { loop: true }))
    // Browsers only play sound after the page was touched once.
    const play = () => sound.play().then(() => setMuted(false)).catch(() => setMuted(true))
    play()
    window.addEventListener("pointerdown", play, { once: true })
    return () => { sound.pause(); window.removeEventListener("pointerdown", play) }
  }, [order])

  if (!order) return null
  const accept = async () => {
    if (await run(() => sellerApi.post(`/orders/${order._id}/accept`), { done: "Order accepted. Start packing" })) { refresh(); navigate(`${BASE}/orders/${order._id}`) }
  }
  const waiting = query.data.items.length - later.size
  return (
    <Modal
      open onClose={() => setLater(new Set([...later, order._id]))} title="New order" subtitle={`${order.orderNumber}${waiting > 1 ? `, and ${waiting - 1} more waiting` : ""}`}
      footer={(
        <>
          <ConfirmButton variant="outline" danger title={`Turn down ${order.orderNumber}?`} confirmLabel="Turn down" body="The customer is told and refunded." ask={{ label: "Reason, shown to the customer", placeholder: "For example: items out of stock" }} done="Order turned down" onConfirm={async (reason) => { await sellerApi.post(`/orders/${order._id}/cancel`, { reason }); refresh() }}>Turn down</ConfirmButton>
          <Button busy={busy} onClick={accept}>Accept</Button>
        </>
      )}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-gold-50 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-gold-900"><BellRing className="w-5 h-5 animate-pulse" />Answer within</span>
          <span className="text-2xl font-bold tabular-nums text-gold-900">{order.acceptBy ? left(order.acceptBy, now) : "-"}</span>
        </div>
        {muted && <p className="text-xs text-slate-500">Tap anywhere on the page to hear the ring.</p>}
        <ul className="divide-y divide-border text-sm">
          {order.items.map((i) => <li key={i._id} className="flex justify-between gap-3 py-2"><span><b>{i.quantity} x</b> {i.name}{i.variantName && <span className="text-slate-500">, {i.variantName}</span>}</span><span className="tabular-nums">{money(i.lineTotal)}</span></li>)}
        </ul>
        <p className="flex justify-between border-t border-border pt-3 font-bold"><span>Items total</span><span>{money(order.subtotal)}</span></p>
        <p className="text-sm text-slate-600">{[order.customer.name, order.customer.area, `${order.distanceKm} km away`].filter(Boolean).join(" · ")}</p>
        {order.instructions && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">{order.instructions}</p>}
      </div>
    </Modal>
  )
}
