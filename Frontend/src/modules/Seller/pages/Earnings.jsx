import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Wallet } from "lucide-react"
import Period from "../../Grocery/shared/Period"
import { useAction, useFilters, useQuery } from "../../Grocery/shared/hooks"
import { daysAgo, dayKey, formatDate, formatDateTime, money } from "../../Grocery/shared/format"
import { Button, Empty, Field, FormModal, ListCard, Loaded, NumberInput, Page, Pill, Stat, Tabs } from "../../Grocery/shared/ui"
import { BASE, SELLER_EVENT, refresh, sellerApi } from "../api"
import { useSession } from "../session"

function Withdraw({ available, onClose }) {
  const { seller, reload } = useSession()
  useEffect(() => { reload() }, [reload]) // the bank may have been added or changed on another device
  const [amount, setAmount] = useState(String(available || ""))
  // One key for this window: pressing Withdraw twice sends one request.
  const [key] = useState(() => crypto.randomUUID())
  const { busy, run } = useAction()
  const hasBank = seller.bank?.accountNumber || seller.bank?.upiId
  const save = async () => {
    if (await run(() => sellerApi.post("/finance/withdrawals", { amount: Number(amount), idempotencyKey: key }), { done: "Withdrawal requested. SwaadExpress will send it soon" })) {
      refresh()
      onClose()
    }
  }
  return (
    <FormModal open onClose={onClose} title="Withdraw money" subtitle={`You can withdraw up to ${money(available)}`} onSave={save} saveLabel="Request withdrawal" busy={busy}>
      {!hasBank && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Add your bank account or UPI ID on the <Link className="font-semibold underline" to={`${BASE}/shop`}>Shop</Link> page first.</p>}
      <Field label="Amount" required><NumberInput prefix="₹" required min="1" max={available} step="0.01" value={amount} onChange={setAmount} autoFocus /></Field>
      {hasBank && <p className="text-xs text-slate-500">It is sent to {seller.bank.accountNumber ? `account ending ${seller.bank.accountNumber.slice(-4)}` : seller.bank.upiId}.</p>}
    </FormModal>
  )
}

function Withdrawals() {
  const [f, setFilters] = useFilters()
  const query = useQuery(() => sellerApi.get("/finance/withdrawals", { page: f.page }), [f.page], { event: SELLER_EVENT })
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No withdrawals yet" />}
      columns={[
        { title: "Asked on", cell: (w) => formatDateTime(w.createdAt) },
        { title: "Amount", right: true, cell: (w) => <b>{money(w.amount)}</b> },
        { title: "Status", cell: (w) => <Pill status={w.status} /> },
        { title: "Reference", cell: (w) => <>{w.reference || "-"}{w.note && <span className="block text-xs text-slate-500">{w.note}</span>}</> },
      ]}
    />
  )
}

function Orders() {
  const [f, setFilters] = useFilters({ from: daysAgo(29), to: dayKey() })
  const query = useQuery(() => sellerApi.get("/finance/earnings", { page: f.page, from: f.from, to: f.to }), [f.page, f.from, f.to], { event: SELLER_EVENT })
  return (
    <ListCard
      query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No delivered orders in these dates" />}
      filters={<Period from={f.from} to={f.to} onChange={setFilters} />}
      columns={[
        { title: "Order", cell: (o) => <Link className="font-semibold text-gold-700 hover:underline" to={`${BASE}/orders/${o._id}`}>{o.orderNumber}</Link> },
        { title: "Delivered", cell: (o) => formatDate(o.deliveredAt) },
        { title: "Sales", right: true, cell: (o) => money(o.sales) },
        { title: "Commission", right: true, cell: (o) => money(o.commission) },
        { title: "Returned", right: true, cell: (o) => (o.reversal ? `-${money(o.reversal)}` : "-") },
        { title: "Your earning", right: true, cell: (o) => <b>{money(o.earning)}</b> },
        { title: "", cell: (o) => (o.state === "ready" ? <Pill label="Can be withdrawn" tone="green" /> : <Pill label={`On hold till ${formatDate(o.payoutAt)}`} tone="amber" />) },
      ]}
    />
  )
}

export default function Earnings() {
  const { isOwner } = useSession()
  const [f, setFilters] = useFilters({ view: "orders" })
  const [withdrawing, setWithdrawing] = useState(false)
  const balance = useQuery(() => sellerApi.get("/finance/balance"), [], { event: SELLER_EVENT })
  const available = balance.data?.available || 0
  return (
    <Page
      title="Earnings"
      subtitle="Money from delivered orders, after SwaadExpress commission. Each order is held for a few days in case it is returned."
      actions={isOwner && <Button disabled={!available} onClick={() => setWithdrawing(true)}><Wallet />Withdraw</Button>}
    >
      <Loaded query={balance}>
        {(b) => (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Can be withdrawn" value={money(b.available)} tone={b.available ? "alert" : ""} />
            <Stat label="On hold" value={money(b.onHold)} hint="Becomes free after the return time" />
            <Stat label="Being sent" value={money(b.pending)} hint="Withdrawals waiting" />
            <Stat label="Withdrawn" value={money(b.withdrawn)} hint={`${money(b.totalEarned)} earned in all`} />
          </div>
        )}
      </Loaded>
      <Tabs value={f.view} onChange={(view) => setFilters({ view, from: null, to: null })} tabs={[["orders", "Orders"], ["withdrawals", "Withdrawals"]]} />
      {f.view === "withdrawals" ? <Withdrawals /> : <Orders />}
      {withdrawing && <Withdraw available={available} onClose={() => setWithdrawing(false)} />}
    </Page>
  )
}
