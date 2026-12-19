import { useState } from "react"
import { Link, NavLink, Outlet, useLocation } from "react-router-dom"
import { Bell, LogOut, Menu, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@food/utils/utils"
import { useQuery } from "../Grocery/shared/hooks"
import { Picture } from "../Grocery/shared/ui"
import { Switch } from "@food/components/ui/switch"
import { BASE, SELLER_EVENT, sellerApi } from "./api"
import { allowedMenu } from "./menu"
import NewOrders from "./NewOrders"
import { useSession } from "./session"

const link = (to) => (to ? `${BASE}/${to}` : BASE)

function OpenSwitch() {
  const { seller, setSeller, can } = useSession()
  const [busy, setBusy] = useState(false)
  if (!can("orders")) return null
  const change = async (isOpen) => {
    setBusy(true)
    try {
      setSeller(await sellerApi.patch("/me/availability", { isOpen }))
      toast.success(isOpen ? "The shop is open" : "The shop is closed. Customers cannot order")
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-white/85">
      <span className="hidden sm:inline">{seller.isOpen ? "Open" : "Closed"}</span>
      <Switch checked={seller.isOpen} disabled={busy} onCheckedChange={change} aria-label="Shop open for orders" className="data-[state=checked]:bg-green-600" />
    </label>
  )
}

function NavList({ items, counts, onPick }) {
  return (
    <nav aria-label="Seller menu" className="space-y-0.5">
      {items.map(({ to, label, Icon, badge }) => (
        <NavLink key={to} to={link(to)} end={!to} onClick={onPick} className={({ isActive }) => cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium", isActive ? "bg-gold-gradient text-[#17130B]" : "text-white/80 hover:bg-white/10 hover:text-white")}>
          <Icon className="w-[18px] h-[18px] shrink-0" /><span className="flex-1">{label}</span>
          {badge && counts?.[badge] > 0 && <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{counts[badge]}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

export default function Layout() {
  const session = useSession()
  const { seller, staff, isApproved, signOut } = session
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const items = allowedMenu(session)
  const counts = useQuery(() => (isApproved ? sellerApi.get("/waiting") : Promise.resolve({})), [isApproved], { every: 60000, event: SELLER_EVENT }).data
  const unread = useQuery(() => sellerApi.get("/notifications", { limit: 1 }), [], { every: 60000, event: SELLER_EVENT }).data?.unread
  const tabs = items.filter((m) => m.tab)
  const who = staff ? `${staff.name}, staff` : seller.ownerName
  const brand = (
    <Link to={BASE} className="flex min-w-0 items-center gap-2.5">
      <Picture src={seller.logo} alt="" className="w-9 h-9 border-white/20" />
      <span className="min-w-0"><span className="block truncate text-sm font-bold text-white">{seller.shopName}</span><span className="block text-[11px] font-semibold uppercase tracking-wide text-[#F3D27A]">SwaadExpress Seller</span></span>
    </Link>
  )
  const footer = (
    <div className="border-t border-white/10 p-3">
      <p className="px-3 pb-2 text-xs text-white/60 truncate">{who}</p>
      <button type="button" onClick={signOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white"><LogOut className="w-[18px] h-[18px]" />Log out</button>
    </div>
  )
  return (
    <div className="min-h-dvh bg-[#FAF7EE] text-slate-900 lg:pl-60 [--seller-tabs:64px] lg:[--seller-tabs:0px]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-[#0F0C07] lg:flex">
        <div className="border-b border-white/10 p-4">{brand}</div>
        <div className="flex-1 overflow-y-auto p-3"><NavList items={items} counts={counts} /></div>
        {footer}
      </aside>

      {/* Messages appear below the header on phones, so they never cover the open switch or the bell. */}
      <style>{"@media (max-width: 600px) { [data-sonner-toaster][data-y-position=\"top\"] { --mobile-offset-top: 64px !important; } }"}</style>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[#D4AF37]/25 bg-[#0F0C07] px-3 lg:px-6">
        <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-lg p-2 text-white lg:hidden"><Menu className="w-5 h-5" /></button>
        <div className="min-w-0 flex-1 lg:hidden">{brand}</div>
        <div className="hidden flex-1 lg:block" />
        {isApproved && <OpenSwitch />}
        <Link to={link("notifications")} aria-label={`Notifications${unread ? `, ${unread} new` : ""}`} className="relative rounded-full p-2 text-[#F3D27A] hover:bg-white/10">
          <Bell className="w-5 h-5" />
          {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
        </Link>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col bg-[#0F0C07]">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 p-4">{brand}<button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="p-1 text-white"><X className="w-5 h-5" /></button></div>
            <div className="flex-1 overflow-y-auto p-3"><NavList items={items} counts={counts} onPick={() => setOpen(false)} /></div>
            {footer}
          </div>
        </div>
      )}

      <main className="pb-[var(--seller-tabs)]"><Outlet /></main>

      {tabs.length > 1 && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid h-16 border-t border-[#D4AF37]/25 bg-[#0F0C07] lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map(({ to, label, Icon, badge }) => {
            const active = to ? pathname.startsWith(link(to)) : pathname === BASE
            return (
              <Link key={to} to={link(to)} className={cn("relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", active ? "text-[#F3D27A]" : "text-white/70")}>
                <Icon className="w-5 h-5" />{label}
                {badge && counts?.[badge] > 0 && <span className="absolute right-[calc(50%-20px)] top-2 h-2 w-2 rounded-full bg-red-600" />}
              </Link>
            )
          })}
        </nav>
      )}
      {isApproved && <NewOrders />}
    </div>
  )
}
