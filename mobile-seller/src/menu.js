// Seller/menu.js. `to` is the app route ("/" is Home).
import { Bell, Boxes, Calculator, ClipboardList, HelpCircle, Home, Megaphone, Package, Star, Store, Undo2, Users, Wallet } from "lucide-react-native";

/**
 * Every page of the panel. `any`: staff need one of these permissions; `owner`: only the owner;
 * `early`: open while the shop waits for approval; `tab`: on the bottom bar.
 */
export const MENU = [
  { to: "", label: "Home", Icon: Home, early: true, tab: true },
  { to: "orders", label: "Orders", Icon: ClipboardList, any: ["orders"], badge: "orders", tab: true },
  { to: "returns", label: "Returns", Icon: Undo2, any: ["orders"], badge: "returns" },
  { to: "counter", label: "Counter", Icon: Calculator, any: ["pos", "parties", "stock", "reports"], tab: true },
  { to: "products", label: "Products", Icon: Package, any: ["products", "stock"], tab: true },
  { to: "stock", label: "Stock", Icon: Boxes, any: ["stock"] },
  { to: "reviews", label: "Reviews", Icon: Star, any: ["products"] },
  { to: "earnings", label: "Earnings", Icon: Wallet, any: ["finance"] },
  { to: "campaigns", label: "Campaigns", Icon: Megaphone, any: ["campaigns"] },
  { to: "staff", label: "Staff", Icon: Users, owner: true },
  { to: "shop", label: "Shop", Icon: Store, early: true },
  { to: "notifications", label: "Notifications", Icon: Bell, early: true },
  { to: "help", label: "Help", Icon: HelpCircle, early: true },
];

export const allowedMenu = ({ can, isOwner, isApproved }) =>
  MENU.filter((m) => (isApproved || m.early) && (!m.owner || isOwner) && (!m.any || m.any.some(can)));

export const link = (to) => `/${to}`;
