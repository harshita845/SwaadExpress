// Seller/index.jsx's <Allowed>: a page a staff member may not use goes back to Home, instead of
// showing refused requests. Pages that need an approved shop do the same before approval.
import { Redirect } from "expo-router";
import { allowedMenu, MENU } from "../menu";
import { useSession } from "../session";

export default function Allowed({ to, any, children }) {
  const session = useSession();
  if (!session.isApproved) return <Redirect href="/" />;
  const entry = MENU.find((m) => m.to === to);
  const ok = any ? session.isOwner || any.some(session.can) : allowedMenu(session).includes(entry);
  return ok ? children : <Redirect href="/" />;
}
