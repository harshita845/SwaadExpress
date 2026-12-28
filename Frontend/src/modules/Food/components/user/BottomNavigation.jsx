import { Link, useLocation } from "react-router-dom"
import { Tag, User, Home as HomeIcon, UtensilsCrossed, ShoppingBag, Search } from "lucide-react"
import { useState, useEffect } from "react"
import { getPublicLandingSettings } from "@food/api"
import { useAppLocation } from "@food/hooks/useAppLocation"

export default function BottomNavigation() {
  const location = useLocation()
  const pathname = location.pathname
  const { zoneId, loading: zoneLoading } = useAppLocation()
  const [under250PriceLimit, setUnder250PriceLimit] = useState(250)
  const [showDining, setShowDining] = useState(true)

  // Fetch landing settings to get dynamic price limit and features
  useEffect(() => {
    if (zoneLoading) return undefined
    let cancelled = false
    getPublicLandingSettings(zoneId || null)
      .then((settings) => {
        if (cancelled || !settings) return
        if (typeof settings.under250PriceLimit === 'number') {
          setUnder250PriceLimit(settings.under250PriceLimit)
        }
        if (typeof settings.showDining === 'boolean') {
          setShowDining(settings.showDining)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUnder250PriceLimit(250)
          setShowDining(true)
        }
      })
    return () => { cancelled = true }
  }, [zoneId, zoneLoading])

  // Check active routes - support both /user/* and /* paths
  const isDining = pathname === "/food/dining" || pathname.startsWith("/food/user/dining")
  const isUnder250 = pathname === "/food/under-250" || pathname.startsWith("/food/user/under-250")
  const isOrders = pathname === "/food/orders" || pathname.startsWith("/food/user/orders")
  const isProfile = pathname === "/food/profile" || pathname.startsWith("/food/user/profile")
  const isSearch = pathname.startsWith("/food/user/search")
  const isHome =
    !isDining &&
    !isUnder250 &&
    !isOrders &&
    !isProfile &&
    !isSearch &&
    (pathname === "/food" ||
      pathname === "/food/" ||
      pathname === "/food/user" ||
      (pathname.startsWith("/food/user") &&
        !pathname.includes("/dining") &&
        !pathname.includes("/under-250") &&
        !pathname.includes("/profile")))

  const tabs = [
    { to: "/food/user/", label: "Home", Icon: HomeIcon, active: isHome },
    { to: "/food/user/search", label: "Search", Icon: Search, active: isSearch },
    { to: "/food/user/under-250", label: `Under ₹${under250PriceLimit}`, Icon: Tag, active: isUnder250 },
    { to: "/food/user/orders", label: "Orders", Icon: ShoppingBag, active: isOrders },
    { to: "/food/user/profile", label: "Profile", Icon: User, active: isProfile },
  ]

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom,0px),12px)] pl-[max(env(safe-area-inset-left,0px),12px)] pr-[max(env(safe-area-inset-right,0px),12px)] pointer-events-none box-border">
      <nav
        aria-label="Main"
        className="pointer-events-auto mx-auto max-w-md flex items-center justify-between gap-1 px-1.5 h-[68px] rounded-[26px] bg-white dark:bg-[#1a1a1a] border border-[#ECE5D3] dark:border-gray-800 shadow-[0_14px_36px_-16px_rgba(23,19,11,0.35)]"
      >
        {tabs.map(({ to, label, Icon, active }) => (
          <Link
            key={to}
            to={to}
            aria-current={active ? "page" : undefined}
            className={`flex-1 min-w-0 h-[54px] flex flex-col items-center justify-center gap-1 rounded-[20px] transition-all duration-300 active:scale-95 ${active
                ? "bg-[#F6EDCF] dark:bg-[#8C6914]/25 text-[#8C6914] dark:text-[#F3D27A]"
                : "text-slate-500 dark:text-gray-400 hover:text-[#8C6914]"
              }`}
          >
            <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 2} fill={active && Icon === HomeIcon ? "currentColor" : "none"} />
            <span className={`text-[10px] sm:text-xs leading-none whitespace-nowrap ${active ? "font-bold" : "font-semibold"}`}>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
