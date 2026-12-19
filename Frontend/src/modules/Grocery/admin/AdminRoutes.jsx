import { lazy } from "react"
import { Navigate, Route, Routes } from "react-router-dom"
import { GROCERY_ADMIN } from "./menu"

const Dashboard = lazy(() => import("./pages/Dashboard"))
const Orders = lazy(() => import("./pages/Orders"))
const OrderDetail = lazy(() => import("./pages/OrderDetail"))
const Products = lazy(() => import("./pages/Products"))
const ProductEdit = lazy(() => import("./pages/ProductEdit"))
const SellerCounter = lazy(() => import("./pages/SellerCounter"))
const Categories = lazy(() => import("./pages/Categories"))
const Brands = lazy(() => import("./pages/Brands"))
const Sellers = lazy(() => import("./pages/Sellers"))
const SellerDetail = lazy(() => import("./pages/SellerDetail"))
const SellerForm = lazy(() => import("./pages/SellerForm"))
const Payouts = lazy(() => import("./pages/Payouts"))
const HomePage = lazy(() => import("./pages/HomePage"))
const Coupons = lazy(() => import("./pages/Coupons"))
const Campaigns = lazy(() => import("./pages/Campaigns"))
const Reviews = lazy(() => import("./pages/Reviews"))
const Tickets = lazy(() => import("./pages/Tickets"))
const TicketDetail = lazy(() => import("./pages/TicketDetail"))
const Reports = lazy(() => import("./pages/Reports"))
const Settings = lazy(() => import("./pages/Settings"))

export default function AdminRoutes() {
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="orders" element={<Orders key="orders" />} />
      <Route path="returns" element={<Orders key="returns" returns />} />
      <Route path="orders/:id" element={<OrderDetail />} />
      <Route path="products" element={<Products />} />
      <Route path="products/new" element={<ProductEdit />} />
      <Route path="products/:id/edit" element={<ProductEdit />} />
      <Route path="categories" element={<Categories />} />
      <Route path="brands" element={<Brands />} />
      <Route path="sellers" element={<Sellers />} />
      <Route path="sellers/new" element={<SellerForm />} />
      <Route path="sellers/:id" element={<SellerDetail />} />
      <Route path="sellers/:id/edit" element={<SellerForm />} />
      <Route path="sellers/:id/counter/*" element={<SellerCounter />} />
      <Route path="payouts" element={<Payouts />} />
      <Route path="home-page" element={<HomePage />} />
      <Route path="coupons" element={<Coupons />} />
      <Route path="campaigns" element={<Campaigns />} />
      <Route path="reviews" element={<Reviews />} />
      <Route path="tickets" element={<Tickets />} />
      <Route path="tickets/:id" element={<TicketDetail />} />
      <Route path="reports" element={<Reports />} />
      <Route path="settings" element={<Settings />} />
      <Route path="*" element={<Navigate to={GROCERY_ADMIN} replace />} />
    </Routes>
  )
}
