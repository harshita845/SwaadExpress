import { useState, useEffect, useMemo } from "react"
import { Link, useLocation } from "react-router-dom"
import {
  Search,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link as LinkIcon,
  UtensilsCrossed,
  Building2,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  LayoutDashboard,
  Gift,
  DollarSign,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,
  IndianRupee,
  PiggyBank,
  Lock,
  ListChecks,
  Image as ImageIcon,
  Code,
} from "lucide-react"
import { cn } from "@food/utils/utils"
import { Input } from "@food/components/ui/input"
import { adminSidebarMenu } from "@food/utils/adminSidebarMenu"
import { getCachedSettings, loadBusinessSettings } from "@food/utils/businessSettings"
import { adminAPI } from "@food/api"
import { adminApi as groceryApi } from "@/modules/Grocery/shared/api"
import { GROCERY_ADMIN, GROCERY_EVENT, adminSide, firstGroceryPath, groceryBadges, grocerySidebarMenu, mayOpen, mayUseGrocery } from "@/modules/Grocery/admin/menu"
import ServiceToggle from "@/modules/Grocery/admin/ServiceToggle"
const debugLog = (...args) => { }
const debugWarn = (...args) => { }
const debugError = (...args) => { }


// Icon mapping
const iconMap = {
  ImageIcon,
  Code,
  LayoutDashboard,
  UtensilsCrossed,
  Building2,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link: LinkIcon,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  Gift,
  DollarSign,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,
  IndianRupee,
  PiggyBank,
  Lock,
  ListChecks,
  X,
}

export default function AdminSidebar({ isOpen = false, onClose, onCollapseChange }) {
  const location = useLocation()
  const [searchQuery, setSearchQuery] = useState("")
  const [badges, setBadges] = useState({})
  const [adminUser, setAdminUser] = useState(null)
  // Food | Grocery: the address decides which half of the menu is shown
  const side = adminSide(location.pathname)
  const [groceryCounts, setGroceryCounts] = useState({})

  useEffect(() => {
    const loadAdminUser = () => {
      try {
        const userStr = localStorage.getItem('admin_user');
        if (userStr) setAdminUser(JSON.parse(userStr));
      } catch (e) { }
    }
    loadAdminUser()
    window.addEventListener('adminAuthChanged', loadAdminUser)
    return () => window.removeEventListener('adminAuthChanged', loadAdminUser)
  }, [])

  useEffect(() => {
    const fetchBadges = async () => {
      try {
        const res = await adminAPI.getSidebarBadges()
        if (res?.data?.success) {
          setBadges(res.data.counts || {})
        }
      } catch (error) {
        debugError("Error fetching sidebar badges:", error)
      }
    }
    fetchBadges()
    const timer = setInterval(fetchBadges, 30000)

    const handleUpdateEvent = (e) => {
      if (e?.detail?.badges) {
        setBadges((prev) => ({ ...prev, ...e.detail.badges }))
      }
      fetchBadges()
    }
    window.addEventListener('sidebar_badges_update', handleUpdateEvent)
    window.addEventListener('adminNotificationsUpdated', handleUpdateEvent)

    return () => {
      clearInterval(timer)
      window.removeEventListener('sidebar_badges_update', handleUpdateEvent)
      window.removeEventListener('adminNotificationsUpdated', handleUpdateEvent)
    }
  }, [])

  const canUseGrocery = Boolean(adminUser) && mayUseGrocery(adminUser)
  useEffect(() => {
    if (!canUseGrocery) return undefined
    const load = () => groceryApi.get("/waiting").then((waiting) => setGroceryCounts(groceryBadges(waiting))).catch((error) => debugError("Error fetching grocery badges:", error))
    load()
    const timer = setInterval(load, 60000)
    window.addEventListener(GROCERY_EVENT, load)
    return () => {
      clearInterval(timer)
      window.removeEventListener(GROCERY_EVENT, load)
    }
  }, [canUseGrocery])

  const getBadgeCount = (label = "", path = "") => {
    if (path?.startsWith(GROCERY_ADMIN)) return groceryCounts[path] || 0
    const l = label.toLowerCase()
    const p = path?.toLowerCase() || ""
    const isCurrentCashLimitPage = location.pathname?.toLowerCase().includes("cash-limit-settlement")
    const cashLimitCount = isCurrentCashLimitPage ? 0 : (badges.cashLimitSettlements || 0)

    // FOOD MANAGEMENT
    if (p.includes("food-approval")) return badges.foodApprovals || 0
    if (l === "foods") return badges.foods || 0

    // RESTAURANT MANAGEMENT
    if (l === "restaurants") return (badges.restaurants || 0) + (badges.restaurantComplaints || 0)
    if (p.includes("restaurants/joining-request")) return badges.restaurants || 0
    if (p.includes("restaurants/complaints")) return badges.restaurantComplaints || 0

    // ORDER MANAGEMENT
    if (l === "orders") return (badges.orders || 0) + (badges.offlinePayments || 0)
    if (p.includes("orders/pending")) return badges.orders || 0
    if (p.includes("orders/offline-payments")) return badges.offlinePayments || 0

    // CUSTOMER MANAGEMENT
    if (p.includes("contact-messages")) return badges.contactMessages || 0
    if (p === "/admin/food/support-tickets") return badges.userSupportTickets || 0

    // DELIVERYMAN MANAGEMENT
    if (l === "deliveryman") return (badges.deliveryPartners || 0) + (badges.earningAddons || 0) + cashLimitCount
    if (p.includes("delivery-partners/join-request")) return badges.deliveryPartners || 0
    if (p.includes("delivery-withdrawal")) return badges.deliveryWithdrawals || 0
    if (p.includes("delivery-emergency-help")) return badges.emergencyHelp || 0
    if (p.includes("delivery-support-tickets")) return badges.deliverySupportTickets || 0
    if (p.includes("earning-addon-history")) return badges.earningAddons || 0
    if (p.includes("cash-limit-settlement")) return cashLimitCount

    // MANAGE INQUIRY
    if (l === "manage inquiry") return badges.totalInquiries || 0
    if (p.includes("inquiries/restaurant")) return badges.restaurantInquiries || 0
    if (p.includes("inquiries/delivery")) return badges.deliveryInquiries || 0
    if (p.includes("inquiries/seller")) return badges.sellerInquiries || 0

    // HELP & SUPPORT
    if (p.includes("safety-emergency-reports")) return badges.safetyReports || 0

    // TRANSACTION MANAGEMENT
    if (p.includes("restaurant-withdraws")) return badges.restaurantWithdrawals || 0

    return 0
  }
  const [logoUrl, setLogoUrl] = useState(() => localStorage.getItem('admin_app_logo') || getCachedSettings()?.logo?.url || null)
  const [companyName, setCompanyName] = useState(() => getCachedSettings()?.companyName || null)

  // Load business settings logo
  useEffect(() => {
    const loadLogo = async () => {
      try {
        const adminLogo = localStorage.getItem('admin_app_logo');
        if (adminLogo) {
          setLogoUrl(adminLogo);
        } else {
          // First check cache
          let cached = getCachedSettings()
          if (cached) {
            if (cached.logo?.url) {
              setLogoUrl(cached.logo.url)
            }
            if (cached.companyName) {
              setCompanyName(cached.companyName)
            }
          }

          // Always try to load fresh data to ensure we have the latest
          const settings = await loadBusinessSettings()
          if (settings) {
            if (settings.logo?.url) {
              setLogoUrl(settings.logo.url)
            }
            if (settings.companyName) {
              setCompanyName(settings.companyName)
            }
          }
        }
      } catch (error) {
        debugError('Error loading logo:', error)
      }
    }

    // Load immediately
    loadLogo()

    // Listen for business settings updates
    const handleSettingsUpdate = () => {
      const adminLogo = localStorage.getItem('admin_app_logo');
      if (adminLogo) {
        setLogoUrl(adminLogo);
      } else {
        const cached = getCachedSettings()
        if (cached) {
          if (cached.logo?.url) {
            setLogoUrl(cached.logo.url)
          }
          if (cached.companyName) {
            setCompanyName(cached.companyName)
          }
        }
      }
    }

    // Listen for themeLoaded
    const handleThemeLoaded = () => {
      const adminLogo = localStorage.getItem('admin_app_logo');
      if (adminLogo) setLogoUrl(adminLogo);
    };

    window.addEventListener('businessSettingsUpdated', handleSettingsUpdate)
    window.addEventListener('themeLoaded', handleThemeLoaded)

    return () => {
      window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate)
      window.removeEventListener('themeLoaded', handleThemeLoaded)
    }
  }, [])

  // Get initial states from consolidated admin_sidebar_state
  const getInitialStates = () => {
    try {
      const saved = localStorage.getItem('admin_sidebar_state')
      if (saved) {
        return JSON.parse(saved)
      }
    } catch (e) {
      debugError('Error loading sidebar state:', e)
    }
    return { isCollapsed: false, expandedSections: {} }
  }

  const [isCollapsed, setIsCollapsed] = useState(() => getInitialStates().isCollapsed)
  const isVisuallyCollapsed = isCollapsed && !isOpen
  const [expandedSections, setExpandedSections] = useState(() => {
    const initialState = getInitialStates().expandedSections
    if (Object.keys(initialState || {}).length > 0) return initialState

    // Generate defaults if empty
    const state = {}
    adminSidebarMenu.forEach((item) => {
      if (item.type === "section") {
        item.items.forEach((subItem) => {
          if (subItem.type === "expandable") {
            state[subItem.label.toLowerCase().replace(/\s+/g, "")] = false
          }
        })
      }
    })
    return state
  })

  // Save states to consolidated localStorage and notify parent
  useEffect(() => {
    try {
      const currentState = JSON.parse(localStorage.getItem('admin_sidebar_state') || '{}')
      localStorage.setItem('admin_sidebar_state', JSON.stringify({
        ...currentState,
        isCollapsed
      }))
      if (onCollapseChange) {
        onCollapseChange(isCollapsed)
      }
    } catch (e) {
      debugError('Error saving sidebar collapsed state:', e)
    }
  }, [isCollapsed, onCollapseChange])

  // Notify parent on initial load
  useEffect(() => {
    if (onCollapseChange) {
      onCollapseChange(isCollapsed)
    }
  }, [])

  const toggleCollapse = () => {
    setIsCollapsed(prev => !prev)
  }

  // expandedSections state is initialized above in getInitialStates consolidation


  // Filter menu items based on search query and sub-admin permissions
  const filteredMenuData = useMemo(() => {
    const roleMenu = side === "grocery" ? grocerySidebarMenu : adminSidebarMenu
    let sourceMenu = roleMenu

    if (adminUser?.role === 'SUB_ADMIN') {
      const allowed = adminUser.accessibleModules || []
      sourceMenu = []
      roleMenu.forEach((item) => {
        if (item.type === "section") {
          const filteredItems = item.items.reduce((acc, subItem) => {
            if (subItem.type === "expandable") {
              // Check if they have the main parent permission OR any specific sub-permission
              const allowedSubItems = (subItem.subItems || []).filter(si =>
                allowed.includes(subItem.label) || allowed.includes(si.label)
              )
              if (allowedSubItems.length > 0) {
                acc.push({ ...subItem, subItems: allowedSubItems })
              } else if (allowed.includes(subItem.label)) {
                // If no specific sub-items allowed but parent is allowed, show all (backwards compatibility)
                acc.push(subItem)
              }
            } else if (mayOpen(adminUser, subItem)) {
              acc.push(subItem)
            }
            return acc
          }, [])
          if (filteredItems.length > 0) {
            sourceMenu.push({ ...item, items: filteredItems })
          }
        } else if (item.type === "link" || item.type === "expandable") {
          if (mayOpen(adminUser, item)) {
            sourceMenu.push(item)
          }
        }
      })
    }

    if (!searchQuery.trim()) {
      return sourceMenu
    }

    const query = searchQuery.toLowerCase().trim()
    const filtered = []

    sourceMenu.forEach((item) => {
      if (item.type === "link") {
        if (item.label.toLowerCase().includes(query)) {
          filtered.push(item)
        }
      } else if (item.type === "section") {
        const filteredItems = []

        item.items.forEach((subItem) => {
          if (subItem.type === "link") {
            if (subItem.label.toLowerCase().includes(query)) {
              filteredItems.push(subItem)
            }
          } else if (subItem.type === "expandable") {
            const matchesLabel = subItem.label.toLowerCase().includes(query)
            const matchingSubItems = subItem.subItems?.filter(
              (si) => si.label.toLowerCase().includes(query)
            ) || []

            if (matchesLabel || matchingSubItems.length > 0) {
              filteredItems.push({
                ...subItem,
                subItems: matchesLabel ? subItem.subItems : matchingSubItems,
              })
            }
          }
        })

        if (filteredItems.length > 0) {
          filtered.push({
            ...item,
            items: filteredItems,
          })
        }
      }
    })

    return filtered
  }, [searchQuery, adminUser, side])

  // A sub-admin without any food page gets no Food button
  const firstFoodPath = useMemo(() => {
    if (adminUser?.role !== "SUB_ADMIN") return "/admin/food"
    const pages = adminSidebarMenu.flatMap((item) => item.items || [item]).flatMap((item) => (item.subItems || [item]).map((page) => ({
      path: page.path, permissions: [item.label, page.label],
    })))
    return pages.find((page) => mayOpen(adminUser, page))?.path
  }, [adminUser])

  // Auto-expand sections with matches when searching
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim()

      setExpandedSections((prev) => {
        const newExpandedState = { ...prev }

        adminSidebarMenu.forEach((item) => {
          if (item.type === "section") {
            item.items.forEach((subItem) => {
              if (subItem.type === "expandable") {
                const matchesLabel = subItem.label.toLowerCase().includes(query)
                const hasMatchingSubItems = subItem.subItems?.some(
                  (si) => si.label.toLowerCase().includes(query)
                )

                if (matchesLabel || hasMatchingSubItems) {
                  const sectionKey = subItem.label.toLowerCase().replace(/\s+/g, "")
                  newExpandedState[sectionKey] = true
                }
              }
            })
          }
        })

        return newExpandedState
      })
    }
  }, [searchQuery])

  // Auto-expand the active section based on current URL
  useEffect(() => {
    const currentPath = location.pathname.replace(/\/+$/, "") || "/"
    adminSidebarMenu.forEach((item) => {
      if (item.type === "section") {
        item.items?.forEach((subItem) => {
          if (subItem.type === "expandable" && subItem.subItems) {
            const hasActiveChild = subItem.subItems.some((si) => {
              const target = String(si.path || "").replace(/\/+$/, "") || "/"
              return currentPath === target || currentPath.startsWith(`${target}/`)
            })
            if (hasActiveChild) {
              const sectionKey = subItem.label.toLowerCase().replace(/\s+/g, "")
              setExpandedSections((prev) => ({
                ...prev,
                [sectionKey]: true,
              }))
            }
          }
        })
      }
    })
  }, [location.pathname])

  const isActive = (path, allPaths = []) => {
    const currentPath = location.pathname.replace(/\/+$/, "") || "/"
    const targetPath = String(path || "").replace(/\/+$/, "") || "/"
    const matchesPath = (candidatePath) =>
      currentPath === candidatePath || currentPath.startsWith(`${candidatePath}/`)

    if (["/admin", "/admin/food", GROCERY_ADMIN].includes(targetPath)) {
      return currentPath === targetPath
    }

    // For subItems, check if this is the most specific match
    if (allPaths.length > 0) {
      // Sort paths by length (longest first) to find most specific match
      const sortedPaths = [...allPaths].sort((a, b) => b.length - a.length)
      const bestMatch = sortedPaths.find((candidatePath) =>
        matchesPath(String(candidatePath || "").replace(/\/+$/, "") || "/")
      )
      return (String(bestMatch || "").replace(/\/+$/, "") || "/") === targetPath
    }

    return matchesPath(targetPath)
  }

  useEffect(() => {
    try {
      const currentState = JSON.parse(localStorage.getItem('admin_sidebar_state') || '{}')
      localStorage.setItem('admin_sidebar_state', JSON.stringify({
        ...currentState,
        expandedSections
      }))
    } catch (e) {
      debugError('Error saving sidebar state:', e)
    }
  }, [expandedSections])

  const toggleSection = (sectionKey) => {
    setExpandedSections((prev) => {
      const isCurrentlyOpen = Boolean(prev[sectionKey])

      // Accordion behavior:
      // 1) If current section is open -> close it.
      // 2) If current section is closed -> open it and close all others.
      if (isCurrentlyOpen) {
        return {
          ...prev,
          [sectionKey]: false,
        }
      }

      // Close every remembered section, then open this one (it may not be in a
      // sidebar state saved before the section existed)
      const next = {}
      Object.keys(prev).forEach((key) => {
        next[key] = false
      })
      next[sectionKey] = true
      return next
    })
  }

  const renderMenuItem = (item, index, isInSection = false) => {
    if (item.type === "link") {
      const Icon = iconMap[item.icon] || Utensils
      return (
        <Link
          key={item.path || item.label || index}
          to={item.path}
          onClick={() => {
            if (window.innerWidth < 1024 && onClose) {
              onClose()
            }
          }}
          className={cn(
            "flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all duration-300 ease-out menu-item-animate text-left",
            isInSection ? "text-base font-bold" : "text-base font-bold",
            item.label === "Log out" ? "text-red-500 hover:bg-red-500/10 hover:text-red-400" :
              isActive(item.path)
                ? "bg-gradient-to-r from-[#D4AF37]/25 via-[#D4AF37]/10 to-transparent text-[#F3D27A] ring-1 ring-[#D4AF37]/30 shadow-[0_8px_24px_-14px_rgba(212,175,55,0.7)]"
                : "text-neutral-300 hover:bg-white/[0.04] hover:text-[#F3D27A] hover:translate-x-0.5",
            isVisuallyCollapsed && "justify-center px-2"
          )}
          style={{ animationDelay: `${index * 0.05}s` }}
          title={isVisuallyCollapsed ? item.label : undefined}
        >
          <Icon className={cn(
            "shrink-0 transition-all duration-300 text-left",
            isInSection ? "w-4 h-4" : "w-4 h-4",
            isActive(item.path) ? "text-[#E6C35C] scale-110" : "text-neutral-400"
          )} />
          {!isVisuallyCollapsed && (
            <div className="flex-1 flex items-center justify-between overflow-hidden">
              <span className="text-left font-bold">
                {item.label}
              </span>
              {getBadgeCount(item.label, item.path) > 0 && (
                <span className="shrink-0 bg-orange-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                  {getBadgeCount(item.label, item.path) > 99 ? "99+" : getBadgeCount(item.label, item.path)}
                </span>
              )}
            </div>
          )}
          {isVisuallyCollapsed && getBadgeCount(item.label, item.path) > 0 && (
            <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-orange-500 rounded-full border-2 border-neutral-950 animate-pulse" />
          )}
        </Link>
      )
    }

    if (item.type === "expandable") {
      const Icon = iconMap[item.icon] || Utensils
      const sectionKey = item.label.toLowerCase().replace(/\s+/g, "")
      const isExpanded = expandedSections[sectionKey] || false

      if (isVisuallyCollapsed) {
        return (
          <div key={item.path || item.label || index} className="menu-item-animate" style={{ animationDelay: `${index * 0.05}s` }}>
            <button
              type="button"
              onClick={() => toggleSection(sectionKey)}
              className={cn(
                "w-full flex items-center justify-center px-2 py-2 rounded-lg transition-all duration-300 ease-out text-base font-bold",
                "text-neutral-300 hover:bg-white/[0.04] hover:text-[#F3D27A]"
              )}
              title={item.label}
            >
              <div className="relative">
                <Icon className="w-4 h-4 shrink-0 text-neutral-300 transition-transform duration-300" />
                {getBadgeCount(item.label, item.path) > 0 && (
                  <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-orange-500 rounded-full border-2 border-neutral-950 animate-pulse" />
                )}
              </div>
            </button>
          </div>
        )
      }

      return (
        <div key={item.path || item.label || index} className="menu-item-animate" style={{ animationDelay: `${index * 0.05}s` }}>
          <button
            type="button"
            onClick={() => toggleSection(sectionKey)}
            className={cn(
              "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-all duration-300 ease-out text-base font-bold text-left cursor-pointer",
              isExpanded ? "text-[#F3D27A] bg-white/[0.03]" : "text-neutral-200 hover:bg-white/[0.04] hover:text-[#F3D27A]"
            )}
          >
            <div className="flex items-center gap-2.5 text-left flex-1 min-w-0">
              <Icon className={cn("w-4 h-4 shrink-0 transition-transform duration-300", isExpanded ? "text-[#E6C35C]" : "text-neutral-400")} />
              <span className="font-bold text-left">{item.label}</span>
              {getBadgeCount(item.label, item.path) > 0 && (
                <span className="shrink-0 bg-orange-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                  {getBadgeCount(item.label, item.path) > 99 ? "99+" : getBadgeCount(item.label, item.path)}
                </span>
              )}
            </div>
            <div className="transition-transform duration-300 shrink-0" style={{ transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)' }}>
              <ChevronDown className="w-4 h-4 shrink-0 text-[#D4AF37]/70" />
            </div>
          </button>
          {isExpanded && item.subItems && (
            <div className="ml-5 mt-1 space-y-0.5 border-l border-[#D4AF37]/15 pl-3 submenu-animate overflow-hidden">
              {item.subItems.map((subItem, subIndex) => {
                const allSubPaths = item.subItems.map(si => si.path)
                return (
                  <Link
                    key={subItem.path || subItem.label}
                    to={subItem.path}
                    onClick={() => {
                      if (window.innerWidth < 1024 && onClose) {
                        onClose()
                      }
                    }}
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-md transition-all duration-300 ease-out text-base font-bold text-left",
                      isActive(subItem.path, allSubPaths)
                        ? "bg-[#D4AF37]/12 text-[#F3D27A]"
                        : "text-neutral-400 hover:bg-white/[0.04] hover:text-[#F3D27A]"
                    )}
                    style={{ animationDelay: `${subIndex * 0.03}s` }}
                  >
                    <span className={cn(
                      "w-1.5 h-1.5 rounded-full shrink-0 transition-all duration-300",
                      isActive(subItem.path, allSubPaths) ? "bg-[#D4AF37] scale-125 shadow-[0_0_8px_rgba(212,175,55,0.8)]" : "bg-neutral-600"
                    )}></span>
                    <span className="text-left flex-1">{subItem.label}</span>
                    {getBadgeCount(subItem.label, subItem.path) > 0 && (
                      <span className="shrink-0 bg-orange-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                        {getBadgeCount(subItem.label, subItem.path) > 99 ? "99+" : getBadgeCount(subItem.label, subItem.path)}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      )
    }

    return null
  }

  return (
    <>
      <style>{`
        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateX(-10px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        
        @keyframes expandDown {
          from {
            opacity: 0;
            max-height: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            max-height: 500px;
            transform: translateY(0);
          }
        }
        
        .menu-item-animate {
          animation: slideIn 0.3s ease-out forwards;
        }
        
        .submenu-animate {
          animation: expandDown 0.3s ease-out forwards;
        }
        
        .admin-sidebar-scroll {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
        }
        
        .admin-sidebar-scroll::-webkit-scrollbar {
          width: 2px;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-track {
          background: rgba(17, 24, 39, 0.4);
        }
        .admin-sidebar-scroll::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.2);
          border-radius: 10px;
          transition: background 0.2s ease;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.35);
        }
        .admin-sidebar-scroll:hover::-webkit-scrollbar {
          width: 6px;
        }
        .admin-sidebar-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 255, 255, 0.25) rgba(17, 24, 39, 0.4);
        }
      `}</style>
      <div
        className={cn(
          "fixed left-0 top-0 z-[70] flex h-[100dvh] flex-col overflow-hidden",
          "transform transition-all duration-300 ease-in-out",
          "lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full",
          "w-[min(20rem,calc(100vw-1.5rem))]",
          isVisuallyCollapsed ? "lg:w-20" : "lg:w-80",
          "bg-[#0B0B0B]"
        )}
        style={{
          // Logo palette: warm gold glow over deep black, like the SwaadExpress mark
          background: [
            'radial-gradient(90% 28% at 50% 0%, rgba(212,175,55,0.30) 0%, rgba(140,105,20,0.12) 45%, transparent 75%)',
            'radial-gradient(70% 30% at 100% 100%, rgba(184,144,42,0.22) 0%, transparent 70%)',
            'linear-gradient(180deg, #2A2010 0%, #1A150B 22%, #0F0D08 50%, #0B0B0B 72%, #17130B 100%)',
          ].join(', '),
          boxShadow: 'inset -1px 0 0 rgba(212,175,55,0.28), 8px 0 30px -12px rgba(0,0,0,0.6)',
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Header with Logo and Brand */}
        <div
          className="relative shrink-0 px-3 py-3 animate-[fadeIn_0.4s_ease-out] after:absolute after:bottom-0 after:left-4 after:right-4 after:h-px after:bg-gradient-to-r after:from-transparent after:via-[#D4AF37]/60 after:to-transparent"
        >
          <div className="flex items-center justify-between mb-3">
            {!isVisuallyCollapsed && (
              <div className="flex items-center gap-2 animate-[slideIn_0.3s_ease-out]">
                <div className="w-56 h-16 flex items-center justify-start">
                  {/* Transparent gold wordmark blends into the gradient; uploaded logo is the fallback */}
                  <img
                    src="/brand/swaadexpress-wordmark.png"
                    alt={companyName || "SwaadExpress"}
                    className="max-w-full max-h-14 object-contain drop-shadow-[0_4px_18px_rgba(212,175,55,0.30)]"
                    onError={(e) => {
                      if (logoUrl && e.currentTarget.src !== logoUrl) e.currentTarget.src = logoUrl
                      else e.currentTarget.style.display = 'none'
                    }}
                  />
                </div>
              </div>
            )}
            {isVisuallyCollapsed && (
              <div className="w-full flex items-center justify-center">
                <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center shadow-lg shadow-black/20 ring-1 ring-white/10">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={companyName || "Company"}
                      className="w-10 h-10 object-contain"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : (
                    <span className="text-sm font-bold text-white">{(companyName || 'T').charAt(0).toUpperCase()}</span>
                  )}
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                onClick={toggleCollapse}
                className="hidden lg:inline-flex text-neutral-300 hover:text-white transition-all duration-200 hover:scale-110 p-1.5 rounded-lg hover:bg-white/5"
                title={isVisuallyCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isVisuallyCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={onClose}
                className="lg:hidden text-neutral-300 hover:text-white transition-all duration-200 hover:scale-110"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Panel Label */}
          {!isVisuallyCollapsed && (
            <div className="mb-3 animate-[slideIn_0.4s_ease-out_0.1s_both]">
              <h2 className="text-xs font-semibold text-[#D4AF37]/80 uppercase tracking-[0.25em] text-left">
                Admin Panel
              </h2>
            </div>
          )}

          <ServiceToggle
            side={side}
            foodPath={firstFoodPath}
            groceryPath={canUseGrocery ? firstGroceryPath(adminUser) : ""}
            collapsed={isVisuallyCollapsed}
            badge={Object.values(groceryCounts).reduce((sum, n) => sum + (n || 0), 0)}
            onPick={() => setSearchQuery("")}
          />

          {/* Search Bar */}
          {!isVisuallyCollapsed && (
            <div className="relative animate-[slideIn_0.4s_ease-out_0.2s_both]">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 w-4 h-4 z-10 transition-colors duration-200" />
              <Input
                type="text"
                placeholder="Search Menu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoComplete="off"
                spellCheck="false"
                autoCorrect="off"
                autoCapitalize="off"
                className={cn(
                  "w-full pl-9 py-2.5 bg-white/[0.03] border border-[#D4AF37]/20 rounded-lg text-base font-bold text-white placeholder:text-neutral-300 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-white/40 transition-all duration-200 text-left",
                  searchQuery ? "pr-9" : "pr-3"
                )}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-400 hover:text-white transition-all duration-200 hover:scale-110 z-10"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <nav className="admin-sidebar-scroll flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 py-3 space-y-2">
          {filteredMenuData.length === 0 && searchQuery.trim() ? (
            <div className="px-3 py-12 text-left animate-[fadeIn_0.4s_ease-out]">
              <p className="text-neutral-300 text-sm font-medium text-left">No menu items found</p>
              <p className="text-neutral-500 text-sm mt-2 text-left">Try a different search term</p>
            </div>
          ) : (
            filteredMenuData.map((item, index) => {
              if (item.type === "link") {
                return renderMenuItem(item, index)
              }

              if (item.type === "section") {
                return (
                  <div
                    key={item.label || index}
                    className={cn(
                      index > 0 ? "mt-4 pt-4 border-t border-[#D4AF37]/10" : "",
                      "animate-[fadeIn_0.4s_ease-out]"
                    )}
                    style={{ animationDelay: `${index * 0.1}s` }}
                  >
                    <div className="px-3 py-2 mb-2 flex items-center justify-between">
                      <span className="text-[#B8902A] font-semibold text-[11px] uppercase tracking-[0.22em] text-left">
                        {item.label}
                      </span>
                      {item.items.some(subItem => {
                        const count = getBadgeCount(subItem.label, subItem.path);
                        if (count > 0) return true;
                        if (subItem.type === "expandable" && subItem.subItems) {
                          return subItem.subItems.some(si => getBadgeCount(si.label, si.path) > 0);
                        }
                        return false;
                      }) && (
                          <span className="w-2 h-2 bg-orange-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(249,115,22,0.5)]" />
                        )}
                    </div>
                    <div className="space-y-1">
                      {item.items.map((subItem, subIndex) => renderMenuItem(subItem, `${index}-${subIndex}`, true))}
                    </div>
                  </div>
                )
              }

              return null
            })
          )}
        </nav>
      </div>
    </>
  )
}





