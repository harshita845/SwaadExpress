import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { Send } from "lucide-react"
import { cn } from "@food/utils/utils"
import { getMediaUrl } from "@/shared/utils/media"
import { adminApi } from "../../shared/api"
import { useAction, useQuery } from "../../shared/hooks"
import { formatDateTime } from "../../shared/format"
import { Button, Card, Loaded, Page, Pill, TextArea, Uploader } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"
import { FROM } from "./Tickets"

export default function TicketDetail() {
  const { id } = useParams()
  const query = useQuery(() => adminApi.get(`/tickets/${id}`), [id], { every: 10000, event: GROCERY_EVENT })
  const { busy, run } = useAction()
  const [text, setText] = useState("")
  const [image, setImage] = useState("")
  const t = query.data
  const refresh = () => window.dispatchEvent(new Event(GROCERY_EVENT))
  const send = async (event) => {
    event.preventDefault()
    if (await run(() => adminApi.post(`/tickets/${id}/messages`, { text, image }), { key: "send" })) { setText(""); setImage(""); refresh() }
  }
  const setStatus = async (status, done) => { if (await run(() => adminApi.patch(`/tickets/${id}`, { status }), { key: "status", done })) refresh() }
  return (
    <Page
      back={`${BASE}/tickets`} title={t?.subject || "Ticket"}
      subtitle={t && [FROM[t.ownerType], t.owner?.name, t.owner?.phone].filter(Boolean).join(" · ")}
      actions={t && (
        <>
          <Pill status={t.status} />
          {t.orderId && <Button variant="outline" asChild><Link to={`${BASE}/orders/${t.orderId._id}`}>Order {t.orderId.orderNumber}</Link></Button>}
          {t.status === "closed"
            ? <Button variant="outline" busy={busy === "status"} onClick={() => setStatus("in_progress", "Ticket opened again")}>Open again</Button>
            : <Button variant="outline" busy={busy === "status"} onClick={() => setStatus("closed", "Ticket closed")}>Close ticket</Button>}
        </>
      )}
    >
      <Loaded query={query}>
        {(ticket) => (
          <Card>
            <ol className="space-y-3">
              {ticket.messages.map((m) => (
                <li key={m._id} className={cn("flex", m.from === "ADMIN" && "justify-end")}>
                  <div className={cn("max-w-[85%] rounded-xl px-3 py-2 text-sm", m.from === "ADMIN" ? "bg-gold-100 text-gold-900" : "bg-slate-100 text-slate-800")}>
                    {m.text && <p className="whitespace-pre-line break-words">{m.text}</p>}
                    {m.image && <a href={getMediaUrl(m.image)} target="_blank" rel="noreferrer"><img src={getMediaUrl(m.image)} alt="Attached" className="mt-1 max-h-52 rounded-lg" /></a>}
                    <p className="mt-1 text-xs text-slate-500">{m.from === "ADMIN" ? "SwaadExpress" : ticket.owner?.name || FROM[ticket.ownerType]} · {formatDateTime(m.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
            {ticket.status === "closed" ? <p className="mt-4 text-center text-sm text-slate-500">This ticket is closed. Open it again to reply.</p> : (
              <form onSubmit={send} className="mt-4 space-y-3 border-t border-border pt-4">
                <TextArea aria-label="Reply" placeholder="Write a reply" maxLength={2000} value={text} onChange={setText} />
                <div className="flex items-end justify-between gap-3">
                  <Uploader folder="grocery/tickets" value={image} onChange={setImage} />
                  <Button type="submit" busy={busy === "send"} disabled={!text.trim() && !image}><Send />Send</Button>
                </div>
              </form>
            )}
          </Card>
        )}
      </Loaded>
    </Page>
  )
}
