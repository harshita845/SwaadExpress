import { Link } from "react-router-dom"
import { adminApi } from "../../shared/api"
import { useFilters, useQuery } from "../../shared/hooks"
import { formatDateTime, money } from "../../shared/format"
import { ConfirmButton, Empty, ListCard, Page, Pill, Tabs } from "../../shared/ui"
import { GROCERY_ADMIN as BASE, GROCERY_EVENT } from "../menu"

const bankLine = (b = {}) => [b.accountHolder, b.accountNumber && `A/c ${b.accountNumber}`, b.ifsc, b.bankName, b.upiId && `UPI ${b.upiId}`].filter(Boolean).join(" · ")

export default function Payouts() {
  const [f, setFilters] = useFilters({ status: "pending" })
  const query = useQuery(() => adminApi.get("/withdrawals", { page: f.page, status: f.status }), [JSON.stringify(f)], { event: GROCERY_EVENT })
  const decide = async (row, body) => {
    await adminApi.post(`/withdrawals/${row._id}/decide`, body)
    window.dispatchEvent(new Event(GROCERY_EVENT))
  }
  return (
    <Page title="Seller Payouts" subtitle="Send the money first, then enter the bank or UPI reference here">
      <Tabs value={f.status} onChange={(status) => setFilters({ status })} tabs={[["pending", "Requested"], ["approved", "Paid"], ["rejected", "Refused"], ["", "All"]]} />
      <ListCard
        query={query} onPage={(page) => setFilters({ page })} empty={<Empty title="No payout requests here" />}
        columns={[
          { title: "Shop", cell: (w) => <><Link className="font-semibold text-slate-900 hover:text-gold-700" to={`${BASE}/sellers/${w.sellerId?._id}`}>{w.sellerId?.shopName || "-"}</Link><span className="block text-xs text-slate-500">{w.sellerId?.phone}</span></> },
          { title: "Amount", right: true, cell: (w) => <b>{money(w.amount)}</b> },
          { title: "Pay to", className: "max-w-xs", cell: (w) => bankLine(w.bank) || "-" },
          { title: "Asked on", cell: (w) => formatDateTime(w.createdAt) },
          { title: "Status", cell: (w) => <><Pill status={w.status} label={w.status === "approved" ? "Paid" : w.status === "rejected" ? "Refused" : "Requested"} />{(w.reference || w.note) && <span className="block mt-1 text-xs text-slate-500">{w.reference || w.note}</span>}</> },
          {
            title: "", cell: (w) => w.status === "pending" && (
              <div className="flex gap-2">
                <ConfirmButton size="sm" title={`Paid ${money(w.amount)} to ${w.sellerId?.shopName}?`} body={bankLine(w.bank)} ask={{ label: "Payment reference (UTR)", required: true }} confirmLabel="Mark as paid" done="Marked as paid" onConfirm={(reference) => decide(w, { status: "approved", reference })}>Mark paid</ConfirmButton>
                <ConfirmButton size="sm" variant="outline" danger title="Refuse this payout?" body="The amount goes back to the shop's balance." ask={{ label: "Reason, shown to the seller", required: true }} done="Payout refused" onConfirm={(note) => decide(w, { status: "rejected", note })}>Refuse</ConfirmButton>
              </div>
            ),
          },
        ]}
      />
    </Page>
  )
}
