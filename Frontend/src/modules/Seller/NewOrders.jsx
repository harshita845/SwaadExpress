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
    const tick = () => setNow(Date.now())
    tick() // the clock stood still until now
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [on])
  return now
}
const left = (until, now) => {
  const seconds = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

// Another screen of the shop may answer first and no live message tells this one, so it looks sooner while an order waits.
const pauseFor = (data) => (data?.items.length ? 5000 : 20000)

/**
 * Rings and asks while an order waits for the shop. It reads the list itself, so an order is not
 * missed when the live connection dropped. "Later" stops the ringing for that order only.
 */
export default function NewOrders() {
  const { can } = useSession()
  const navigate = useNavigate()
  const allowed = can("orders")
  const query = useQuery(() => (allowed ? sellerApi.get("/orders", { status: "placed", limit: 20 }) : Promise.resolve({ items: [] })), [allowed], { every: pauseFor, event: SELLER_EVENT })
  const [later, setLater] = useState(() => new Set())
  const [muted, setMuted] = useState(false)
  const audio = useRef(null)
  const { busy, run } = useAction()
  const waiting = (query.data?.items || []).filter((o) => !later.has(o._id))
  const order = waiting[0]
  const now = useNow(Boolean(order))
  const orderId = order?._id

  useEffect(() => {
    if (!orderId) return undefined
    const sound = audio.current || (audio.current = Object.assign(new Audio(ring), { loop: true }))
    // Browsers only play sound after the page was touched once.
    const play = () => sound.play().then(() => setMuted(false)).catch(() => setMuted(true))
    play()
    window.addEventListener("pointerdown", play, { once: true })
    return () => { sound.pause(); window.removeEventListener("pointerdown", play) }
  }, [orderId])

  if (!order) return null
  const hide = () => setLater((s) => new Set([...s, order._id]))
  // The server has answered: this order is no longer waiting, so its window closes now.
  const close = () => { hide(); refresh() }
  const failed = (err) => {
    if ([404, 409].includes(err.response?.status)) close()
    throw err
  }
  const accept = async () => {
    if (await run(() => sellerApi.post(`/orders/${order._id}/accept`).catch(failed), { done: "Order accepted. Start packing" })) { close(); navigate(`${BASE}/orders/${order._id}`) }
  }
  // "Turn down" cancels on the server, which also allows it after accepting: ask first.
  const turnDown = async (reason) => {
    const latest = await sellerApi.get(`/orders/${order._id}`).catch(failed)
    if (latest.status !== "placed") { close(); throw new Error("This order is no longer waiting for you") }
    await sellerApi.post(`/orders/${order._id}/cancel`, { reason }).catch(failed)
    close()
  }
  return (
    <Modal
      open onClose={hide} title="New order" subtitle={`${order.orderNumber}${waiting.length > 1 ? `, and ${waiting.length - 1} more waiting` : ""}`}
      footer={(
        <>
          <ConfirmButton variant="outline" danger title={`Turn down ${order.orderNumber}?`} confirmLabel="Turn down" body="The customer is told and refunded." ask={{ label: "Reason, shown to the customer", placeholder: "For example: items out of stock" }} done="Order turned down" onConfirm={turnDown}>Turn down</ConfirmButton>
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
