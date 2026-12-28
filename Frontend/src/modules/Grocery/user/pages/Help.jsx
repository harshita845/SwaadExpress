import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { ChevronDown, Headset, Phone, Send } from "lucide-react"
import { cn } from "@food/utils/utils"
import { telHref, useSupportContact } from "@food/hooks/useSupportContact"
import { useAction, useQuery } from "../../shared/hooks"
import { formatDateTime, STATUS } from "../../shared/format"
import { userApi } from "../api"
import { Screen } from "../Layout"
import Photos from "../Photos"
import { ORDER_EVENT } from "../store"
import { Button, CARD, GOLD_TEXT, INPUT, Loaded, Picture, SOFT_TEXT } from "../ui"

function Ticket({ ticket, open, onToggle, onChanged }) {
  const [text, setText] = useState("")
  const { busy, run } = useAction()
  const send = async (event) => {
    event.preventDefault()
    if (!text.trim()) return
    if (await run(() => userApi.post(`/tickets/${ticket._id}/messages`, { text: text.trim() }))) { setText(""); onChanged() }
  }
  return (
    <li className={CARD}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 p-4 text-left">
        <span className="min-w-0"><span className="block truncate text-sm font-bold">{ticket.subject}</span><span className={cn("text-xs", SOFT_TEXT)}>{formatDateTime(ticket.lastMessageAt)}</span></span>
        <span className={cn("flex shrink-0 items-center gap-1 text-xs font-bold", GOLD_TEXT)}>{STATUS[ticket.status][0]}<ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} /></span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-[#F0EADB] p-4 dark:border-[#2A2418]">
          {ticket.messages.map((m, i) => (
            <div key={i} className={cn("max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm", m.from === "OWNER" ? "ml-auto bg-[#F6EDCF] dark:bg-[#8C6914]/30" : "bg-gray-100 dark:bg-white/10")}>
              {m.image && <Picture width={400} src={m.image} className="mb-2 max-h-48 rounded-lg" />}
              <p className="whitespace-pre-line break-words">{m.text}</p>
              <p className={cn("mt-1 text-[10px]", SOFT_TEXT)}>{m.from === "OWNER" ? "You" : "SwaadExpress"} · {formatDateTime(m.at)}</p>
            </div>
          ))}
          {ticket.status === "closed" ? <p className={cn("text-center text-xs", SOFT_TEXT)}>This request is closed.</p> : (
            <form onSubmit={send} className="flex gap-2"><input name="reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Write a reply" aria-label="Reply" className={INPUT} /><Button type="submit" busy={Boolean(busy)} disabled={!text.trim()} aria-label="Send">{!busy && <Send className="h-4 w-4" />}</Button></form>
          )}
        </div>
      )}
    </li>
  )
}

export default function Help() {
  const [params] = useSearchParams()
  const orderId = params.get("orderId")
  const number = params.get("number")
  const query = useQuery(() => userApi.get("/tickets", { limit: 30 }), [], { every: 30000, event: ORDER_EVENT })
  const [opened, setOpened] = useState("")
  const [subject, setSubject] = useState(number ? `Problem with order ${number}` : "")
  const [text, setText] = useState("")
  const [images, setImages] = useState([])
  const [uploading, setUploading] = useState(false)
  const { busy, run } = useAction()
  const { supportPhone } = useSupportContact()

  const send = async (event) => {
    event.preventDefault()
    const ticket = await run(() => userApi.post("/tickets", { subject: subject.trim(), text: text.trim(), image: images[0] || "", orderId: orderId || null }), { done: "Sent. We will reply here." })
    if (!ticket) return
    setText(""); setImages([]); setSubject(""); setOpened(ticket._id)
    query.reload()
  }

  return (
    <Screen narrow title="Help" back={orderId ? `/grocery/orders/${orderId}` : "/grocery/orders"} action={<a href={telHref(supportPhone)} aria-label="Call support" className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-gradient text-[#17130B]"><Phone className="h-4 w-4" /></a>}>
      <form onSubmit={send} className={cn(CARD, "space-y-3 p-4")}>
        <h2 className="flex items-center gap-2 text-sm font-extrabold"><Headset className={cn("h-5 w-5", GOLD_TEXT)} />Tell us what happened</h2>
        <input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} placeholder="Subject" aria-label="Subject" className={INPUT} />
        <textarea name="details" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={4} placeholder="Write the details here" aria-label="Details" className={INPUT} />
        <div className="flex items-end justify-between gap-3"><Photos value={images} onChange={setImages} max={1} onBusy={setUploading} /><Button type="submit" busy={Boolean(busy)} disabled={!subject.trim() || !text.trim() || uploading}>Send</Button></div>
      </form>
      <Loaded query={query}>
        {({ items }) => items.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-sm font-extrabold">Your requests</h2>
            <ul className="space-y-3">{items.map((t) => <Ticket key={t._id} ticket={t} open={opened === t._id} onToggle={() => setOpened(opened === t._id ? "" : t._id)} onChanged={query.reload} />)}</ul>
          </section>
        )}
      </Loaded>
    </Screen>
  )
}
