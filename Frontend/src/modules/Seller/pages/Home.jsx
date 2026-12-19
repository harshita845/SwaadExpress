import { Link } from "react-router-dom"
import { Clock, Pencil, XCircle } from "lucide-react"
import SalesChart from "../../Grocery/shared/SalesChart"
import { useQuery } from "../../Grocery/shared/hooks"
import { count, dayKey, daysAgo, money } from "../../Grocery/shared/format"
import { Button, Card, Empty, Loaded, Page, Picture, Stat } from "../../Grocery/shared/ui"
import { BASE, SELLER_EVENT, sellerApi } from "../api"
import { allowedMenu } from "../menu"
import { useSession } from "../session"

function Waiting() {
  const { seller, isOwner } = useSession()
  const rejected = seller.status === "rejected"
  return (
    <Page title={`Welcome, ${seller.ownerName}`}>
      <Card>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          {rejected ? <XCircle className="w-12 h-12 text-red-600" /> : <Clock className="w-12 h-12 text-gold-600" />}
          <h2 className="text-xl font-bold text-slate-900">{rejected ? "Your shop was not approved" : "Your shop is waiting for approval"}</h2>
          <p className="max-w-lg text-sm text-slate-600">
            {rejected ? "Correct your details and save them. Your shop is then sent for approval again." : "SwaadExpress checks every shop before it can sell. You will get a message here once it is done. Make sure your documents and bank details are added."}
          </p>
          {rejected && seller.rejectionReason && <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">Reason: {seller.rejectionReason}</p>}
          <div className="flex flex-wrap justify-center gap-2">
            {isOwner && <Button asChild><Link to={`${BASE}/shop`}><Pencil />{rejected ? "Correct my details" : "Check my details"}</Link></Button>}
            <Button variant="outline" asChild><Link to={`${BASE}/help`}>Ask for help</Link></Button>
          </div>
        </div>
      </Card>
    </Page>
  )
}

function Dashboard() {
  const query = useQuery(() => sellerApi.get("/dashboard"), [], { every: 60000, event: SELLER_EVENT })
  return (
    <Loaded query={query}>
      {(d) => (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="New orders" value={count(d.orders.placed)} tone={d.orders.placed ? "alert" : ""} hint="Waiting for you" to={`${BASE}/orders?status=placed`} />
            <Stat label="To pack" value={count((d.orders.accepted || 0) + (d.orders.packed || 0))} hint={`${count(d.orders.packed)} packed, waiting for the rider`} to={`${BASE}/orders?status=accepted`} />
            <Stat label="Online today" value={money(d.today.sales)} hint={`${count(d.today.orders)} orders`} />
            <Stat label="Counter today" value={money(d.today.counterSales)} hint={`${count(d.today.counterBills)} bills`} />
          </div>
          <div className="grid lg:grid-cols-3 gap-4 items-start">
            <Card title="Delivered in the last 7 days" className="lg:col-span-2"><SalesChart days={d.last7Days} from={daysAgo(6)} to={dayKey()} /></Card>
            <div className="min-w-0 space-y-3">
              {d.balances && <Stat label="Can be withdrawn" value={money(d.balances.available)} hint={`${money(d.balances.onHold)} on hold`} to={`${BASE}/earnings`} />}
              <Stat label="Products" value={count(d.products.total)} hint={`${count(d.products.lowStock)} running low, ${count(d.products.outOfStock)} out of stock`} to={`${BASE}/products`} tone={d.products.outOfStock ? "alert" : ""} />
            </div>
          </div>
          <Card title="Best sellers">
            {!d.topProducts.length ? <Empty title="Nothing sold online yet" /> : (
              <ul className="divide-y divide-border">
                {d.topProducts.map((p) => (
                  <li key={p._id} className="flex items-center gap-3 py-2.5">
                    <Picture src={p.images?.[0]} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{p.name}</span><span className="text-xs text-slate-500">{count(p.totalStock)} in stock</span></span>
                    <span className="text-sm font-bold">{count(p.soldCount)} sold</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </Loaded>
  )
}

export default function Home() {
  const session = useSession()
  const { seller, staff, isApproved, can } = session
  if (!isApproved) return <Waiting />
  const showNumbers = ["orders", "reports", "finance"].some(can)
  return (
    <Page title={`Hello, ${staff?.name || seller.ownerName}`} subtitle={seller.isOpen ? "Your shop is open for orders" : "Your shop is closed. Customers cannot order"}>
      {showNumbers ? <Dashboard /> : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {allowedMenu(session).filter((m) => m.to).map(({ to, label, Icon }) => (
            <Link key={to} to={`${BASE}/${to}`} className="flex flex-col items-center gap-2 rounded-xl border border-border bg-white p-5 text-sm font-semibold text-slate-800 shadow-sm hover:border-gold-400"><Icon className="w-6 h-6 text-gold-700" />{label}</Link>
          ))}
        </div>
      )}
    </Page>
  )
}
