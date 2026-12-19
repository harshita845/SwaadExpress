import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { Pencil, Phone, Plus } from "lucide-react"
import { useAction, useFilters, useQuery } from "../shared/hooks"
import { formatDateTime, money } from "../shared/format"
import { Button, Card, ConfirmButton, Empty, Facts, Field, FormModal, ListCard, Loaded, NumberInput, Page, Pager, SearchBox, Select, Stat, Table, TextInput } from "../shared/ui"
import { MODES, modeOptions, usePos } from "./context"
import { PartyForm } from "./pickers"

const WORDS = {
  customer: { title: "Customers", one: "customer", subtitle: "Regular customers, and what they owe the shop", due: "Owes the shop", pay: "Money received", path: "customers", reference: "bills" },
  supplier: { title: "Suppliers", one: "supplier", subtitle: "Who the shop buys from, and what it owes them", due: "The shop owes", pay: "Money paid", path: "suppliers", reference: "purchases" },
}
const ENTRY = { bill: "Bill on credit", payment: "Payment", purchase: "Purchase on credit", adjustment: "Correction", reversal: "Taken off" }

export function Parties({ kind }) {
  const { api, base } = usePos()
  const words = WORDS[kind]
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [f, setFilters] = useFilters()
  const query = useQuery(() => api.get("/parties", { kind, q: f.q, due: f.due, page: f.page }), [JSON.stringify(f)])
  const open = (party) => navigate(`${base}/${words.path}/${party._id}`)
  return (
    <Page title={words.title} subtitle={words.subtitle} actions={<Button onClick={() => setAdding(true)}><Plus />Add {words.one}</Button>}>
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} onRow={open} empty={<Empty title={`No ${words.title.toLowerCase()} found`} />}
        filters={(
          <>
            <SearchBox value={f.q} onChange={(q) => setFilters({ q })} placeholder="Name or phone" />
            <Field label="Show"><Select className="w-40" value={f.due} onChange={(due) => setFilters({ due })} options={[["", "Everyone"], ["true", "With a balance"]]} /></Field>
          </>
        )}
        columns={[
          { title: "Name", cell: (p) => <span className="font-semibold text-slate-900">{p.name}</span> },
          { title: "Phone", cell: (p) => p.phone || "-" },
          { title: words.due, right: true, cell: (p) => <b className={p.balance > 0 ? "text-amber-800" : ""}>{money(p.balance)}</b> },
          ...(kind === "customer" ? [{ title: "Credit limit", right: true, cell: (p) => (p.creditLimit ? money(p.creditLimit) : "None") }] : []),
        ]}
      />
      {adding && <PartyForm kind={kind} onClose={() => setAdding(false)} onSaved={open} />}
    </Page>
  )
}

function MoneyModal({ party, words, onClose, onSaved }) {
  const { api } = usePos()
  const [amount, setAmount] = useState(party.balance > 0 ? party.balance : "")
  const [mode, setMode] = useState("cash")
  const [note, setNote] = useState("")
  const { busy, run } = useAction()
  const save = async () => { if (await run(() => api.post(`/parties/${party._id}/payments`, { amount: Number(amount), mode, note }), { done: "Payment saved" })) onSaved() }
  return (
    <FormModal open onClose={onClose} title={words.pay} subtitle={party.name} onSave={save} busy={busy}>
      <Field label="Amount" required><NumberInput prefix="₹" required min="0.01" autoFocus value={amount} onChange={setAmount} /></Field>
      <Field label="Paid with"><Select value={mode} onChange={setMode} options={modeOptions} /></Field>
      <Field label="Note"><TextInput maxLength={200} value={note} onChange={setNote} /></Field>
    </FormModal>
  )
}

function CorrectModal({ party, words, onClose, onSaved }) {
  const { api } = usePos()
  const [v, setV] = useState({ way: "add", amount: "", note: "" })
  const set = (field) => (value) => setV((now) => ({ ...now, [field]: value }))
  const { busy, run } = useAction()
  const save = async () => { if (await run(() => api.post(`/parties/${party._id}/adjustments`, { amount: Number(v.amount) * (v.way === "add" ? 1 : -1), note: v.note }), { done: "Balance corrected" })) onSaved() }
  return (
    <FormModal open onClose={onClose} title="Correct the balance" subtitle={`${words.due} ${money(party.balance)} now`} onSave={save} busy={busy}>
      <Field label="Change"><Select value={v.way} onChange={set("way")} options={[["add", "Add to what is due"], ["take", "Take off what is due"]]} /></Field>
      <Field label="Amount" required><NumberInput prefix="₹" required min="0.01" value={v.amount} onChange={set("amount")} /></Field>
      <Field label="Reason" required><TextInput required maxLength={200} placeholder="For example: balance from the old book" value={v.note} onChange={set("note")} /></Field>
    </FormModal>
  )
}

export function PartyDetail({ kind }) {
  const { id } = useParams()
  const { api, base, can } = usePos()
  const navigate = useNavigate()
  const words = WORDS[kind]
  const list = `${base}/${words.path}`
  const [open, setOpen] = useState("")
  const [page, setPage] = useState(1)
  const query = useQuery(() => api.get(`/parties/${id}/ledger`, { page }), [id, page])
  const party = query.data?.party
  const done = () => { setOpen(""); query.reload() }
  const linkOf = (entry) => (entry.referenceId && (kind === "supplier" ? can("stock") : can("pos") || can("reports")) ? `${base}/${words.reference}/${entry.referenceId}` : "")
  return (
    <Page
      back={list} title={party?.name || ""} subtitle={party && `${words.one === "customer" ? "Customer" : "Supplier"}${party.isDeleted ? ", deleted" : ""}`}
      actions={party && !party.isDeleted && (
        <>
          <Button onClick={() => setOpen("pay")}>{words.pay}</Button>
          {can("parties") && (
            <>
              <Button variant="outline" onClick={() => setOpen("correct")}>Correct balance</Button>
              <Button variant="outline" onClick={() => setOpen("edit")}><Pencil />Edit</Button>
              <ConfirmButton variant="outline" danger title={`Delete ${party.name}?`} body="Old bills keep the name." done="Deleted" onConfirm={async () => { await api.del(`/parties/${id}`); navigate(list, { replace: true }) }}>Delete</ConfirmButton>
            </>
          )}
        </>
      )}
    >
      <Loaded query={query}>
        {({ party: p, ...ledger }) => (
          <div className="grid lg:grid-cols-3 gap-4 items-start">
            <div className="min-w-0 space-y-4">
              <Stat label={p.balance < 0 ? "Paid in advance" : words.due} value={money(Math.abs(p.balance))} />
              <Card title="Details"><Facts rows={[["Phone", p.phone && <a key="p" href={`tel:${p.phone}`} className="inline-flex items-center gap-1 text-gold-700 hover:underline"><Phone className="w-3.5 h-3.5" />{p.phone}</a>], ["Email", p.email], ["Address", p.address], ["GSTIN", p.gstin], kind === "customer" && ["Credit limit", p.creditLimit ? money(p.creditLimit) : "None"]]} /></Card>
            </div>
            <Card title="Account" flush className="lg:col-span-2">
              <Table
                rows={ledger.items} empty={<Empty title="No entries yet" />}
                columns={[
                  { title: "Date", cell: (e) => formatDateTime(e.createdAt) },
                  { title: "Entry", cell: (e) => <>{linkOf(e) ? <Link className="font-medium text-gold-700 hover:underline" to={linkOf(e)}>{ENTRY[e.type]}</Link> : ENTRY[e.type]}<span className="block text-xs text-slate-500">{[MODES[e.mode], e.note].filter(Boolean).join(" · ")}</span></> },
                  { title: "Amount", right: true, cell: (e) => <span className={e.amount < 0 ? "text-green-700" : ""}>{e.amount > 0 ? "+" : ""}{money(e.amount)}</span> },
                  { title: "Balance", right: true, cell: (e) => money(e.balanceAfter) },
                  { title: "By", cell: (e) => e.byName },
                ]}
              />
              <Pager data={ledger} onPage={setPage} />
            </Card>
          </div>
        )}
      </Loaded>
      {open === "pay" && <MoneyModal party={party} words={words} onClose={() => setOpen("")} onSaved={done} />}
      {open === "correct" && <CorrectModal party={party} words={words} onClose={() => setOpen("")} onSaved={done} />}
      {open === "edit" && <PartyForm kind={kind} party={party} onClose={() => setOpen("")} onSaved={done} />}
    </Page>
  )
}
