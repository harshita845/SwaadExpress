/**
 * Loads the parts of the opened page side by side, before the first drawing. The routers ask for them one after the
 * other (module, frame, page), and every step would show a loading screen of its own. Afterwards the pages people
 * usually open next are fetched while the browser has nothing else to do, so they open at once.
 */
import { DEFAULT_HERO_IMAGE } from '@/shared/utils/media'

const foodApp = () => import('../modules/Food/routes')
const groceryApp = () => import('../modules/Grocery/user')
// The photo at the top comes together with the page. Asked for by the page itself, it would wait behind all the
// other pictures on a slow connection.
const homePage = () => {
  Object.assign(new Image(), { fetchPriority: 'high', src: DEFAULT_HERO_IMAGE })
  return import('@food/pages/user/Home')
}

// First match wins. `pages`: which page belongs to which address, the most visited ones first.
const AREAS = [
  {
    is: /^\/(user|restaurant|delivery)\/auth(\/|$)/,
    frame: [() => import('../modules/auth/routes')],
    pages: [[/\/login/, () => import('../modules/auth/pages/Login')]],
  },
  {
    is: /^\/(food\/)?restaurant(\/|$)/,
    frame: [foodApp, () => import('@food/components/restaurant/RestaurantRouter')],
    pages: [
      [/\/restaurant\/?$/, () => import('@food/pages/restaurant/OrdersMain')],
      [/\/login/, () => import('@food/pages/restaurant/auth/Login')],
      [/\/otp/, () => import('@food/pages/restaurant/auth/OTP')],
      [/\/inventory/, () => import('@food/pages/restaurant/Inventory')],
      [/\/explore/, () => import('@food/pages/restaurant/ExploreMore')],
      [/\/feedback/, () => import('@food/pages/restaurant/Feedback')],
      [/\/orders\/all/, () => import('@food/pages/restaurant/AllOrdersPage')],
      [/\/orders\/[^/]+/, () => import('@food/pages/restaurant/OrderDetails')],
      [/\/hub-finance/, () => import('@food/pages/restaurant/HubFinance')],
      [/\/notifications/, () => import('@food/pages/restaurant/Notifications')],
      [/\/hub-menu\/item/, () => import('@food/pages/restaurant/ItemDetailsPage')],
      [/\/outlet-timings/, () => import('@food/pages/restaurant/OutletTimings')],
      [/\/outlet-info/, () => import('@food/pages/restaurant/OutletInfo')],
    ],
  },
  {
    is: /^\/(food\/)?delivery(\/|$)/,
    frame: [foodApp, () => import('../modules/DeliveryV2')],
    pages: [
      [/\/login/, () => import('../modules/DeliveryV2/pages/auth/SignIn')],
      [/\/otp/, () => import('../modules/DeliveryV2/pages/auth/OTP')],
    ],
  },
  {
    is: /^\/seller\/(?!landingpage)|^\/seller$/,
    frame: [() => import('../modules/Seller')],
    pages: [
      [/^\/seller\/?$/, () => import('../modules/Seller/pages/Home')],
      [/\/login/, () => import('../modules/Seller/pages/Login')],
      [/\/orders\/[^/]+/, () => import('../modules/Seller/pages/OrderDetail')],
      [/\/(orders|returns)/, () => import('../modules/Seller/pages/Orders')],
      [/\/products\/(new|[^/]+\/edit)/, () => import('../modules/Seller/pages/ProductEdit')],
      [/\/products/, () => import('../modules/Seller/pages/Products')],
      [/\/stock/, () => import('../modules/Seller/pages/Stock')],
      [/\/earnings/, () => import('../modules/Seller/pages/Earnings')],
      [/\/shop/, () => import('../modules/Seller/pages/Shop')],
      [/\/notifications/, () => import('../modules/Seller/pages/Notifications')],
    ],
  },
  {
    is: /^\/admin(\/|$)/,
    frame: [() => import('../modules/Food/components/admin/AdminRouter')],
    pages: [
      [/\/admin\/?$/, () => import('@food/pages/admin/AdminHome')],
      [/\/login/, () => import('@food/pages/admin/auth/AdminLogin')],
    ],
  },
  {
    // The grocery pages fetch each other's parts themselves (Grocery/user/index.jsx).
    is: /^\/(food\/)?grocery(\/|$)/,
    frame: [foodApp, groceryApp],
    pages: [
      [/\/cart/, () => import('../modules/Grocery/user/pages/Cart')],
      [/\/product\//, () => import('../modules/Grocery/user/pages/Product')],
      [/\/products/, () => import('../modules/Grocery/user/pages/Products')],
      [/\/orders\/[^/]+/, () => import('../modules/Grocery/user/pages/Order')],
      [/\/orders/, () => import('../modules/Grocery/user/pages/Orders')],
      [/\/categories/, () => import('../modules/Grocery/user/pages/Categories')],
      [/\/search/, () => import('../modules/Grocery/user/pages/Search')],
    ],
  },
  { is: /^\/$/, frame: [() => import('./MasterLandingPage')], pages: [] },
  { is: /\/landingpage/, frame: [() => import('./PartnerLandingPage')], pages: [] },
  { is: /^\/delete-account/, frame: [() => import('./DeleteAccountPage')], pages: [] },
  {
    is: /./,
    frame: [foodApp, () => import('@food/components/user/UserRouter')],
    pages: [
      [/^\/(food|food\/user|user)\/?$/, homePage],
      [/\/restaurants\/[^/]+/, () => import('@food/pages/user/restaurants/RestaurantDetails')],
      [/\/cart\/?$/, () => import('@food/pages/user/cart/Cart')],
      [/\/orders\/?$/, () => import('@food/pages/user/orders/Orders')],
      [/\/orders\/[^/]+\/?$/, () => import('@food/pages/user/orders/OrderTracking')],
      [/\/search/, () => import('@food/pages/user/search/ProfessionalSearch')],
      [/\/category\//, () => import('@food/pages/user/CategoryPage')],
      [/\/profile\/?$/, () => import('@food/pages/user/profile/Profile')],
      [/\/under-250/, () => import('@food/pages/user/Under250')],
      [/\/grocery/, groceryApp],
      [/\/address-selector/, () => import('@food/pages/user/cart/AddressSelectorPage')],
      [/\/orders\/[^/]+\/details/, () => import('@food/pages/user/orders/UserOrderDetails')],
      [/\/categories/, () => import('@food/pages/user/Categories')],
      [/\/notifications/, () => import('@food/pages/user/Notifications')],
      [/\/dining\/?$/, () => import('@food/pages/user/Dining')],
    ],
  },
]

let inBackground = 0
/** True while pages are fetched ahead: a file that fails then is no reason to restart the page. */
export const isLoadingAhead = () => inBackground > 0

const openedPath = () => {
  const { hash, pathname } = window.location
  return (hash.startsWith('#/') ? hash.slice(1) : pathname).split('?')[0]
}
const areaOf = (path) => AREAS.find((area) => area.is.test(path))
const pageOf = (area, path) => area.pages.find(([is]) => is.test(path))
// A part that cannot be loaded here is asked for again by the page itself, with its own message.
const quietly = (load) => load().catch(() => null)

/** Resolves when everything the opened page is made of has arrived. Never rejects. */
export function loadOpenedPage() {
  const path = openedPath()
  const area = areaOf(path)
  const page = pageOf(area, path)
  return Promise.all([...area.frame, ...(page ? [page[1]] : [])].map(quietly))
}

/** Fetches the other pages of this area, one by one, in idle moments. Not on slow or metered connections. */
export function loadLikelyPages() {
  const { saveData, effectiveType = '' } = navigator.connection || {}
  if (saveData || effectiveType.includes('2g')) return
  const path = openedPath()
  const area = areaOf(path)
  const waiting = area.pages.filter((page) => page !== pageOf(area, path)).map(([, load]) => load)
  const whenIdle = window.requestIdleCallback
    ? (run) => window.requestIdleCallback(run, { timeout: 4000 })
    : (run) => setTimeout(run, 200)
  const next = () => {
    const load = navigator.onLine === false ? null : waiting.shift()
    if (!load) return
    whenIdle(() => {
      inBackground += 1
      quietly(load).finally(() => {
        inBackground -= 1
        next()
      })
    })
  }
  setTimeout(next, 1200)
}
