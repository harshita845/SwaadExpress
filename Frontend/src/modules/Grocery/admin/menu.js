/** The grocery half of the admin menu, and which half an address belongs to. */

export const GROCERY_ADMIN = "/admin/quick-commerce"
const link = (label, path, icon, permission) => ({ type: "link", label, path: path.startsWith("/admin") ? path : `${GROCERY_ADMIN}${path}`, icon, permissions: [].concat(permission) })

export const grocerySidebarMenu = [
  link("Dashboard", "", "LayoutDashboard", "Grocery Dashboard"),
  {
    type: "section", label: "ORDER MANAGEMENT", items: [
      link("Orders", "/orders", "FileText", "Grocery Orders"),
      link("Returns", "/returns", "Receipt", "Grocery Orders"),
    ],
  },
  {
    type: "section", label: "CATALOG", items: [
      link("Products", "/products", "Package", "Grocery Catalog"),
      link("Categories", "/categories", "FolderTree", "Grocery Catalog"),
      link("Brands", "/brands", "Award", "Grocery Catalog"),
    ],
  },
  {
    type: "section", label: "SELLER MANAGEMENT", items: [
      link("Sellers", "/sellers", "Building2", "Grocery Sellers"),
      link("Seller Payouts", "/payouts", "Wallet", "Grocery Payouts"),
    ],
  },
  {
    type: "section", label: "MARKETING", items: [
      link("Home Page", "/home-page", "Image", "Grocery Marketing"),
      link("Coupons", "/coupons", "Gift", "Grocery Marketing"),
      link("Campaigns", "/campaigns", "Megaphone", "Grocery Marketing"),
    ],
  },
  {
    type: "section", label: "HELP & SUPPORT", items: [
      link("Reviews", "/reviews", "CheckCircle2", "Grocery Support"),
      link("Support Tickets", "/tickets", "MessageSquare", "Grocery Support"),
    ],
  },
  // Riders are the food riders and are managed only on the Food side. Customers are shared too.
  {
    type: "section", label: "COMMON WITH FOOD", items: [
      link("Customers", "/admin/food/customers", "Users", "Customers"),
    ],
  },
  {
    type: "section", label: "REPORTS & SETTINGS", items: [
      link("Sales Report", "/reports", "IndianRupee", "Grocery Reports"),
      link("Grocery Settings", "/settings", "Settings", "Grocery Settings"),
    ],
  },
]

const links = grocerySidebarMenu.flatMap((item) => item.items || [item])
/** Address to permission, for the route guard. The common pages keep their food rule. */
export const groceryPathPermissions = links.filter((l) => l.path.startsWith(GROCERY_ADMIN)).map(({ path, permissions }) => ({ path, permissions }))
/** The switches shown on the sub-admin form. */
export const GROCERY_PERMISSIONS = [...new Set(groceryPathPermissions.flatMap((l) => l.permissions))]

const commonPaths = links.filter((l) => !l.path.startsWith(GROCERY_ADMIN)).map((l) => l.path)
const inside = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`)
const SIDE_KEY = "admin_side"

/** "grocery" or "food". The common pages keep the side the admin came from. */
export function adminSide(pathname) {
  const own = inside(pathname, GROCERY_ADMIN) ? "grocery" : "food"
  try {
    if (own === "food" && commonPaths.some((path) => inside(pathname, path))) return sessionStorage.getItem(SIDE_KEY) || own
    sessionStorage.setItem(SIDE_KEY, own)
  } catch { /* private mode: the address alone decides */ }
  return own
}

/** Menu numbers from /grocery/admin/waiting, by address. */
export const groceryBadges = (waiting = {}) => ({
  [`${GROCERY_ADMIN}/orders`]: waiting.unassigned,
  [`${GROCERY_ADMIN}/returns`]: waiting.returns,
  [`${GROCERY_ADMIN}/products`]: waiting.products,
  [`${GROCERY_ADMIN}/sellers`]: waiting.sellers,
  [`${GROCERY_ADMIN}/payouts`]: waiting.withdrawals,
  [`${GROCERY_ADMIN}/reviews`]: waiting.reviews,
  [`${GROCERY_ADMIN}/tickets`]: waiting.tickets,
})

/** Sent on the window when something changed in grocery, so open lists reload. */
export const GROCERY_EVENT = "grocery_admin_update"

/** A sub-admin sees an item when one of its permissions was given to them. Everyone else sees all. */
export const mayOpen = (admin, item) =>
  admin?.role !== "SUB_ADMIN" || (item.permissions || [item.label]).some((p) => (admin.accessibleModules || []).includes(p))
export const mayUseGrocery = (admin) => admin?.role !== "SUB_ADMIN" || GROCERY_PERMISSIONS.some((p) => (admin.accessibleModules || []).includes(p))
export const firstGroceryPath = (admin) => links.find((l) => l.path.startsWith(GROCERY_ADMIN) && mayOpen(admin, l))?.path
/** The signed-in admin, as the login page saved them. */
export const savedAdmin = () => {
  try { return JSON.parse(localStorage.getItem("admin_user") || "null") } catch { return null }
}
