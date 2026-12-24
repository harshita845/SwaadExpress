import { Suspense, lazy, useEffect } from "react"
import { Navigate, Route, Routes, useLocation } from "react-router-dom"
import { Button, Card, Empty, Spinner } from "../Grocery/shared/ui"
import Layout from "./Layout"
import { SessionProvider, useSession } from "./session"
import { BASE } from "./api"
import { MENU, allowedMenu } from "./menu"

const Login = lazy(() => import("./pages/Login"))
const Register = lazy(() => import("./pages/Register"))
const ResetPassword = lazy(() => import("./pages/ResetPassword"))
const LegalPage = lazy(() => import("./pages/LegalPage"))
const Home = lazy(() => import("./pages/Home"))
const Orders = lazy(() => import("./pages/Orders"))
const OrderDetail = lazy(() => import("./pages/OrderDetail"))
const Products = lazy(() => import("./pages/Products"))
const ProductEdit = lazy(() => import("./pages/ProductEdit"))
const Stock = lazy(() => import("./pages/Stock"))
const Reviews = lazy(() => import("./pages/Reviews"))
const Earnings = lazy(() => import("./pages/Earnings"))
const Campaigns = lazy(() => import("./pages/Campaigns"))
const Staff = lazy(() => import("./pages/Staff"))
const Shop = lazy(() => import("./pages/Shop"))
const Notifications = lazy(() => import("./pages/Notifications"))
const Help = lazy(() => import("./pages/Help"))
const Counter = lazy(() => import("./pages/Counter"))

/** The seller panel is always light, whatever the customer site uses. */
function useLightPage() {
  useEffect(() => {
    const root = document.documentElement
    const had = ["dark", "user-app"].filter((c) => root.classList.contains(c))
    root.classList.remove(...had)
    const title = document.title
    document.title = "SwaadExpress Seller"
    return () => { root.classList.add(...had); document.title = title }
  }, [])
}

/** A page a staff member may not use goes back to Home, instead of showing refused requests. */
function Allowed({ to, any, children }) {
  const session = useSession()
  const entry = MENU.find((m) => m.to === to)
  const ok = any ? session.isOwner || any.some(session.can) : allowedMenu(session).includes(entry)
  return ok ? children : <Navigate to={BASE} replace />
}

function Panel() {
  const session = useSession()
  const { pathname } = useLocation()
  if (session.status === "loading") {
    if (!session.problem) return <Spinner />
    return <div className="mx-auto max-w-md p-6"><Card><Empty title="The panel could not be loaded"><p className="mb-3">{session.problem}</p><Button variant="outline" onClick={session.reload}>Try again</Button></Empty></Card></div>
  }
  const signedOut = session.status === "out"
  const page = (element) => (signedOut ? <Navigate to={`${BASE}/login`} replace state={{ from: pathname }} /> : element)
  const open = (element) => (signedOut ? element : <Navigate to={BASE} replace />)
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="login" element={open(<Login />)} />
        <Route path="register" element={open(<Register />)} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="terms" element={<LegalPage key="terms" kind="terms" />} />
        <Route path="privacy" element={<LegalPage key="privacy" kind="privacy" />} />
        <Route element={page(<Layout />)}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="help/*" element={<Help />} />
          {session.isApproved && (
            <>
              <Route path="orders" element={<Allowed to="orders"><Orders key="orders" /></Allowed>} />
              <Route path="returns" element={<Allowed to="returns"><Orders key="returns" returns /></Allowed>} />
              <Route path="orders/:id" element={<Allowed to="orders"><OrderDetail /></Allowed>} />
              <Route path="products" element={<Allowed to="products"><Products /></Allowed>} />
              <Route path="products/new" element={<Allowed any={["products"]}><ProductEdit /></Allowed>} />
              <Route path="products/:id/edit" element={<Allowed any={["products"]}><ProductEdit /></Allowed>} />
              <Route path="stock" element={<Allowed to="stock"><Stock /></Allowed>} />
              <Route path="reviews" element={<Allowed to="reviews"><Reviews /></Allowed>} />
              <Route path="earnings" element={<Allowed to="earnings"><Earnings /></Allowed>} />
              <Route path="campaigns" element={<Allowed to="campaigns"><Campaigns /></Allowed>} />
              <Route path="staff" element={<Allowed to="staff"><Staff /></Allowed>} />
              <Route path="counter/*" element={<Allowed to="counter"><Counter /></Allowed>} />
            </>
          )}
          <Route path="*" element={<Navigate to={BASE} replace />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export default function SellerApp() {
  useLightPage()
  return <SessionProvider><Panel /></SessionProvider>
}
