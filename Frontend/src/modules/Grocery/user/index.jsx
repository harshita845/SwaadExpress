import { lazy, Suspense, useEffect } from "react"
import { Navigate, Route, Routes } from "react-router-dom"
import { LocationProvider } from "@food/context/LocationProvider"
import { ProfileProvider } from "@food/context/ProfileContext"
import ProtectedRoute from "@food/components/ProtectedRoute"
import Layout from "./Layout"
import { StoreProvider } from "./store"
import { Spinner } from "./ui"
import HomePage from "./pages/HomePage"

const page = (load) => lazy(load)
const Categories = page(() => import("./pages/Categories"))
const Products = page(() => import("./pages/Products"))
const Product = page(() => import("./pages/Product"))
const Search = page(() => import("./pages/Search"))
const Wishlist = page(() => import("./pages/Wishlist"))
const Cart = page(() => import("./pages/Cart"))
const CheckoutStatus = page(() => import("./pages/CheckoutStatus"))
const Orders = page(() => import("./pages/Orders"))
const Order = page(() => import("./pages/Order"))
const Help = page(() => import("./pages/Help"))
// Saved addresses are shared with food, so is the page that edits them.
const Address = page(() => import("@food/pages/user/cart/AddressSelectorPage"))

const open = (Page) => <Suspense fallback={<Spinner />}><Page /></Suspense>
const mine = (Page) => <ProtectedRoute requiredRole="user">{open(Page)}</ProtectedRoute>

const WARM_PAGES = [
  () => import("./pages/Cart"),
  () => import("./pages/Categories"),
  () => import("./pages/Products"),
  () => import("./pages/Product"),
  () => import("./pages/Search"),
]

/** The customer's grocery pages, at /grocery. */
export default function GroceryUserApp() {
  useEffect(() => {
    const warm = () => WARM_PAGES.forEach((load) => load().catch(() => {}))
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 1500 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(warm, 600)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <ProfileProvider>
      <LocationProvider>
        <StoreProvider>
          <Routes>
            <Route path="address" element={open(Address)} />
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="categories" element={open(Categories)} />
              <Route path="products" element={open(Products)} />
              <Route path="product/:id" element={open(Product)} />
              <Route path="search" element={open(Search)} />
              <Route path="wishlist" element={mine(Wishlist)} />
              <Route path="cart" element={mine(Cart)} />
              <Route path="checkout/:id" element={mine(CheckoutStatus)} />
              <Route path="orders" element={mine(Orders)} />
              <Route path="orders/:id" element={mine(Order)} />
              <Route path="help" element={mine(Help)} />
              <Route path="*" element={<Navigate to="/grocery" replace />} />
            </Route>
          </Routes>
        </StoreProvider>
      </LocationProvider>
    </ProfileProvider>
  )
}
