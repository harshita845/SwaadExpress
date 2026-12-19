import { useState } from "react"
import { Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { Phone, Plus, Send } from "lucide-react"
import { cn } from "@food/utils/utils"
import { getMediaUrl } from "@/shared/utils/media"
import { telHref, useSupportContact } from "@food/hooks/useSupportContact"
import { useAction, useFilters, useQuery } from "../../Grocery/shared/hooks"
import { formatDateTime } from "../../Grocery/shared/format"
import { Button, Card, Empty, Field, FormModal, ListCard, Loaded, Page, Pill, Select, TextArea, TextInput, Uploader } from "../../Grocery/shared/ui"
import { BASE, SELLER_EVENT, refresh, sellerApi } from "../api"

const TOPICS = [["general", "Something else"], ["orders", "Orders and riders"], ["payouts", "Payments and withdrawals"], ["products", "Products and approval"], ["account", "My account"]]

function NewTicket({ onClose }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const orderId = params.get("orderId")
  const number = params.get("number")
  const [form, setForm] = useState({ subject: number ? `Order ${number}` : "", category: orderId ? "orders" : "general", text: "", image: "" })
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }))
  const { busy, run } = useAction()
  const save = async () => {
    const ticket = await run(() => sellerApi.post("/tickets", { ...form, orderId: orderId || null }), { done: "Sent. SwaadExpress will reply here" })
    if (ticket) {
      refresh()
      navigate(`${BASE}/help/${ticket._id}`, { replace: true })
    }
  }
  return (
    <FormModal open onClose={onClose} title="Ask SwaadExpress" subtitle={number ? `About order ${number}` : "We usually reply within a day."} onSave={save} saveLabel="Send" busy={busy}>
      <Field label="Topic"><Select value={form.category} onChange={set("category")} options={TOPICS} /></Field>
      <Field label="Subject" required><TextInput required maxLength={160} value={form.subject} onChange={set("subject")} autoFocus /></Field>
      <Field label="What happened?" required><TextArea required rows={5} maxLength={2000} value={form.text} onChange={set("text")} /></Field>
      <Field group label="Picture"><Uploader folder="grocery/tickets" value={form.image} onChange={set("image")} /></Field>
    </FormModal>
  )
}

function TicketList() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [f, setFilters] = useFilters()
  const query = useQuery(() => sellerApi.get("/tickets", { page: f.page, status: f.status }), [f.page, f.status], { every: 30000, event: SELLER_EVENT })
  const { supportPhone } = useSupportContact()
  // A link from an order opens the form straight away.
  const [writing, setWriting] = useState(() => params.has("orderId"))
  const close = () => {
    setWriting(false)
    if (params.has("orderId")) setParams({}, { replace: true })
  }
  return (
    <Page
      title="Help" subtitle="Questions about orders, payouts or your shop"
      actions={(
        <>
          {supportPhone && <Button variant="outline" asChild><a href={telHref(supportPhone)}><Phone />Call support</a></Button>}
          <Button onClick={() => setWriting(true)}><Plus />New question</Button>
        </>
      )}
    >
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={(t) => navigate(`${BASE}/help/${t._id}`)}
        empty={<Empty title="You have not asked anything yet" />}
        filters={<Field label="Status"><Select className="w-40" value={f.status} onChange={(status) => setFilters({ status })} options={[["", "All"], ["open", "Open"], ["in_progress", "In progress"], ["closed", "Closed"]]} /></Field>}
        columns={[
          { title: "Subject", cell: (t) => <b className="text-slate-900">{t.subject}</b> },
          { title: "Last message", cell: (t) => formatDateTime(t.lastMessageAt) },
          { title: "Status", cell: (t) => <Pill status={t.status} /> },
        ]}
      />
      {writing && <NewTicket onClose={close} />}
    </Page>
  )
}

function Thread() {
  const { id } = useParams()
  const query = useQuery(() => sellerApi.get(`/tickets/${id}`), [id], { every: 15000, event: SELLER_EVENT })
  const [text, setText] = useState("")
  const [image, setImage] = useState("")
  const { busy, run } = useAction()
  const send = async (event) => {
    event.preventDefault()
    if (await run(() => sellerApi.post(`/tickets/${id}/messages`, { text: text.trim(), image }))) {
      setText("")
      setImage("")
      query.reload()
    }
  }
  const t = query.data
  return (
    <Page back={`${BASE}/help`} title={t?.subject || "Question"} actions={t && <Pill status={t.status} />}>
      <Loaded query={query}>
        {(ticket) => (
          <Card>
            <ol className="space-y-3">
              {ticket.messages.map((m, i) => (
                <li key={m._id || i} className={cn("flex", m.from === "OWNER" && "justify-end")}>
                  <div className={cn("max-w-[85%] rounded-xl px-3 py-2 text-sm", m.from === "OWNER" ? "bg-gold-100 text-gold-900" : "bg-slate-100 text-slate-800")}>
                    {m.text && <p className="whitespace-pre-line break-words">{m.text}</p>}
                    {m.image && <a href={getMediaUrl(m.image)} target="_blank" rel="noreferrer"><img src={getMediaUrl(m.image)} alt="Attached" className="mt-1 max-h-52 rounded-lg" /></a>}
                    <p className="mt-1 text-xs text-slate-500">{m.from === "OWNER" ? "You" : "SwaadExpress"} · {formatDateTime(m.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
            {ticket.status === "closed" ? <p className="mt-4 text-center text-sm text-slate-500">This question is closed. Ask a new one if you still need help.</p> : (
              <form onSubmit={send} className="mt-4 space-y-3 border-t border-border pt-4">
                <TextArea aria-label="Reply" placeholder="Write a reply" maxLength={2000} value={text} onChange={setText} />
                <div className="flex items-end justify-between gap-3">
                  <Uploader folder="grocery/tickets" value={image} onChange={setImage} />
                  <Button type="submit" busy={Boolean(busy)} disabled={!text.trim() && !image}><Send />Send</Button>
                </div>
              </form>
            )}
          </Card>
        )}
      </Loaded>
    </Page>
  )
}

export default function Help() {
  return (
    <Routes>
      <Route index element={<TicketList />} />
      <Route path=":id" element={<Thread />} />
    </Routes>
  )
}
