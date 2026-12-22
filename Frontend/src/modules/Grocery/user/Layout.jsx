import { useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, ChevronDown, ChevronRight, Heart, Home, LayoutGrid, MapPin, Search, ShoppingBag, ShoppingCart, User } from "lucide-react"
import { useAppLocation } from "@food/hooks/useAppLocation"
import { useAppLogo } from "@food/hooks/useAppLogo"
import { cn } from "@food/utils/utils"
import { money } from "../shared/format"
import ServiceSwitch from "./ServiceSwitch"
import { useStore } from "./store"
import SearchHint from "./SearchHint"
import { Button, Empty, SOFT_TEXT } from "./ui"

const TABS = [
  { to: "/grocery", label: "Home", Icon: Home, end: true },
  { to: "/grocery/categories", label: "Categories", Icon: LayoutGrid },
  { to: "/grocery/search", label: "Search", Icon: Search },
  { to: "/grocery/orders", label: "Orders", Icon: ShoppingBag, end: true },
  { to: "/food/user/profile", label: "Profile", Icon: User },
]
const TAB_PATHS = ["/grocery", "/grocery/categories", "/grocery/search", "/grocery/orders"]

const placeName = (location) => location?.area || location?.mainTitle || location?.city || "Select location"

function PlaceButton({ className }) {
  const { effectiveLocation } = useAppLocation()
  return (
    <Link to="/grocery/address" state={{ backTo: "/grocery" }} className={cn("flex min-w-0 items-center gap-2", className)}>
      <span className="flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#F3D27A,#B8902A)]"><MapPin className="h-[18px] w-[18px] md:h-5 md:w-5 text-[#0B0B0B]" strokeWidth={2.4} /></span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-[15px] font-bold text-white"><span className="truncate">{placeName(effectiveLocation)}</span><ChevronDown className="h-4 w-4 shrink-0 text-[#F3D27A]" /></span>
        <span className="block truncate text-[11px] text-white/75">{effectiveLocation?.formattedAddress || effectiveLocation?.address || "Choose where to deliver"}</span>
      </span>
    </Link>
  )
}

function CartLink() {
  const { itemCount } = useStore()
  return (
    <Link to="/grocery/cart" aria-label={`Cart, ${itemCount} items`} className="relative flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-full border border-[#F3D27A]/50 text-[#F3D27A]">
      <ShoppingCart className="h-[18px] w-[18px]" />
      {itemCount > 0 && <span key={itemCount} className="grocery-pop absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-gradient px-1 text-[10px] font-extrabold text-[#17130B]">{itemCount}</span>}
    </Link>
  )
}

const SearchLink = ({ className }) => (
  <Link to="/grocery/search" className={cn("flex h-11 items-center gap-2.5 rounded-2xl border-[1.5px] border-[#D4AF37]/80 bg-white px-3.5 text-[13px] font-semibold text-gray-500", className)}>
    <Search className="h-[18px] w-[18px] shrink-0 text-[#8C6914]" strokeWidth={2.4} /><SearchHint />
  </Link>
)

function DesktopBar() {
  const logo = useAppLogo("user_app")
  return (
    <header className="sticky top-0 z-50 hidden border-b border-[#D4AF37]/25 bg-[#0F0C07] md:block">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center gap-2 px-6 lg:gap-4">
        <Link to="/grocery" className="shrink-0"><img src={logo || "/brand/swaadexpress-wordmark.png"} alt="SwaadExpress" className="h-10 w-auto" /></Link>
        <ServiceSwitch side="grocery" labels="wide" className="shrink-0" />
        <PlaceButton className="max-w-[200px] overflow-hidden" />
        <SearchLink className="h-11 min-w-[130px] flex-1 lg:min-w-[200px]" />
        <nav className="flex shrink-0 items-center gap-1" aria-label="Grocery">
          {TABS.filter((t) => t.label !== "Search").map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} title={label} aria-label={label} className={({ isActive }) => cn("rounded-full p-2.5", isActive ? "bg-[#D4AF37]/15 text-[#F3D27A]" : "text-neutral-300 hover:text-[#F3D27A]")}>
              <Icon className="h-[18px] w-[18px]" />
            </NavLink>
          ))}
        </nav>
        <Link to="/grocery/wishlist" aria-label="Wishlist" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-300 hover:text-[#F3D27A]"><Heart className="h-[18px] w-[18px]" /></Link>
        <CartLink />
      </div>
    </header>
  )
}

function BottomTabs() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom,0px),10px)] md:hidden">
      <nav aria-label="Grocery" className="pointer-events-auto mx-auto flex h-[60px] max-w-md items-center gap-1 rounded-[22px] border border-[#ECE5D3] bg-white px-1.5 shadow-[0_14px_36px_-16px_rgba(23,19,11,0.35)] dark:border-gray-800 dark:bg-[#1a1a1a]">
        {TABS.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cn("flex h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] text-[10px] font-semibold transition active:scale-95", isActive ? "bg-[#F6EDCF] font-bold text-[#8C6914] dark:bg-[#8C6914]/25 dark:text-[#F3D27A]" : "text-slate-500 dark:text-gray-400")}>
            <Icon className="h-[19px] w-[19px]" /><span className="leading-none">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function CartBar({ aboveTabs }) {
  const { itemCount, cart, savingCart } = useStore()
  if (!itemCount) return null
  return (
    <div className={cn("grocery-slide-up pointer-events-none fixed inset-x-0 z-40 px-3 md:bottom-6", aboveTabs ? "bottom-[calc(76px+max(env(safe-area-inset-bottom,0px),8px))]" : "bottom-[max(env(safe-area-inset-bottom,0px),12px)]")}>
      <Link to="/grocery/cart" className="pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-2xl bg-gold-gradient px-3.5 py-2.5 text-[#17130B] shadow-[0_16px_36px_-14px_rgba(0,0,0,0.55)]">
        <span className="flex items-center gap-2.5">
          <ShoppingCart className="h-[18px] w-[18px]" />
          <span className="text-[13px] font-extrabold">{itemCount} item{itemCount > 1 ? "s" : ""}{cart?.totals?.subtotal > 0 && <span className={cn(savingCart && "opacity-50")}> · {money(cart.totals.subtotal)}</span>}</span>
        </span>
        <span className="flex items-center text-[13px] font-extrabold">View cart<ChevronRight className="h-4 w-4" /></span>
      </Link>
    </div>
  )
}

/** Frame of every grocery page: header, page, cart bar and tabs. */
export default function Layout() {
  const { settings } = useStore()
  const { pathname } = useLocation()
  const path = pathname.replace(/\/+$/, "")
  const isHome = path === "/grocery"
  const withTabs = TAB_PATHS.includes(path)
  const withCartBar = withTabs || /^\/grocery\/(products|product|wishlist)/.test(path)
  const off = settings && !settings.isEnabled

  return (
    <div className="min-h-dvh bg-[#FAF8F3] text-gray-900 dark:bg-[#0a0a0a] dark:text-white">
      <DesktopBar />
      {isHome && (
        <header className="rounded-b-[24px] bg-gradient-to-b from-[#1C170D] to-[#0B0B0B] px-4 pb-3 pt-[max(env(safe-area-inset-top),10px)] md:hidden">
          <div className="flex items-center justify-between gap-2.5"><PlaceButton className="flex-1" /><Link to="/grocery/wishlist" aria-label="Wishlist" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#F3D27A]"><Heart className="h-[18px] w-[18px]" /></Link><CartLink /></div>
          <ServiceSwitch side="grocery" className="mt-2.5" />
          {!off && <SearchLink className="mt-2.5" />}
        </header>
      )}
      <main className={cn("mx-auto max-w-7xl px-4 md:px-6 md:pb-16", withTabs ? "pb-36" : withCartBar ? "pb-24" : "pb-8")}>
        {off && !path.startsWith("/grocery/orders") && !path.startsWith("/grocery/address") ? (
          <Empty title="Grocery is taking a short break" text="We are not taking grocery orders right now. Food delivery is open as usual.">
            <Button as={Link} to="/food/user">Order food</Button>
            <Button as={Link} to="/grocery/orders" tone="line">My grocery orders</Button>
          </Empty>
        ) : <Outlet />}
      </main>
      {withCartBar && !off && <CartBar aboveTabs={withTabs} />}
      {withTabs && <BottomTabs />}
    </div>
  )
}

/** Title row with a back button for every page except home. */
export function Screen({ title, subtitle, back, action, narrow, children }) {
  const navigate = useNavigate()
  const [canGoBack] = useState(() => (window.history.state?.idx || 0) > 0)
  return (
    <div className={cn(narrow && "mx-auto max-w-3xl")}>
      <div className="sticky top-0 z-30 -mx-4 mb-4 flex items-center gap-3 bg-[#FAF8F3]/95 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] backdrop-blur dark:bg-[#0a0a0a]/95 md:static md:mx-0 md:bg-transparent md:px-0 md:pt-6 dark:md:bg-transparent">
        <button type="button" onClick={() => (back || !canGoBack ? navigate(back || "/grocery") : navigate(-1))} aria-label="Back" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#ECE5D3] bg-white dark:border-[#2A2418] dark:bg-[#151310]"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl sm:text-2xl font-extrabold">{title}</h1>
          {subtitle && <p className={cn("truncate text-sm", SOFT_TEXT)}>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
