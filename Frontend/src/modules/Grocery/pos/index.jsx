import { useMemo } from "react"
import { NavLink, Navigate, Route, Routes } from "react-router-dom"
import { cn } from "@food/utils/utils"
import { Empty } from "../shared/ui"
import { PosContext } from "./context"
import Till from "./Till"
import { BillDetail, Bills } from "./Bills"
import { Parties, PartyDetail } from "./Parties"
import { PurchaseEdit, Purchases } from "./Purchases"
import StockCount from "./StockCount"
import Reports from "./Reports"
import CounterSettings from "./CounterSettings"

/** path, name, and the staff permissions of which one is enough. The same rules as on the server. */
const PAGES = [
  ["till", "Till", ["pos"]],
  ["bills", "Bills", ["pos", "reports"]],
  ["customers", "Customers", ["parties", "pos"]],
  ["suppliers", "Suppliers", ["parties", "pos"]],
  ["purchases", "Purchases", ["stock"]],
  ["stock-count", "Stock count", ["stock"]],
  ["reports", "Reports", ["reports", "stock", "pos"]],
  ["settings", "Settings", ["pos"]],
]

/** The shop counter. `api` answers the counter routes of one shop; `can(permission)` hides what staff may not use. */
export default function Counter({ api, base, shop, can }) {
  const value = useMemo(() => ({ api, base, shop, can }), [api, base, shop, can])
  const open = PAGES.filter(([, , permissions]) => permissions.some(can))
  const route = (key, path, element) => (open.some(([name]) => name === key) ? <Route path={path} element={element} /> : null)
  if (!open.length) return <Empty title="You do not have access to the counter" />
  return (
    <PosContext.Provider value={value}>
      <nav aria-label="Counter" className="flex gap-1 overflow-x-auto scrollbar-hide border-b border-border bg-white px-3 lg:px-6">
        {open.map(([path, name]) => (
          <NavLink key={path} to={`${base}/${path}`} className={({ isActive }) => cn("whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold", isActive ? "border-gold-600 text-gold-800" : "border-transparent text-slate-600 hover:text-gold-700")}>{name}</NavLink>
        ))}
      </nav>
      <Routes>
        {route("till", "till", <Till />)}
        {route("bills", "bills", <Bills />)}
        {route("bills", "bills/:id", <BillDetail />)}
        {route("customers", "customers", <Parties key="customer" kind="customer" />)}
        {route("customers", "customers/:id", <PartyDetail kind="customer" />)}
        {route("suppliers", "suppliers", <Parties key="supplier" kind="supplier" />)}
        {route("suppliers", "suppliers/:id", <PartyDetail kind="supplier" />)}
        {route("purchases", "purchases", <Purchases />)}
        {route("purchases", "purchases/:id", <PurchaseEdit />)}
        {route("stock-count", "stock-count", <StockCount />)}
        {route("reports", "reports", <Reports />)}
        {route("settings", "settings", <CounterSettings />)}
        <Route path="*" element={<Navigate to={`${base}/${open[0][0]}`} replace />} />
      </Routes>
    </PosContext.Provider>
  )
}
