import { Link } from "react-router-dom"
import { ShoppingBasket, UtensilsCrossed } from "lucide-react"
import { cn } from "@food/utils/utils"

/** The Food | Grocery switch at the top of the admin menu. */
export default function ServiceToggle({ side, foodPath, groceryPath, collapsed, badge, onPick }) {
  const options = [
    ["food", "Food", foodPath, UtensilsCrossed],
    ["grocery", "Grocery", groceryPath, ShoppingBasket],
  ].filter(([, , path]) => path)
  if (options.length < 2) return null
  return (
    <nav aria-label="Food or grocery" className={cn("mb-3 flex rounded-xl border border-[#D4AF37]/30 bg-black/40 p-1", collapsed && "flex-col")}>
      {options.map(([key, label, path, Icon]) => (
        <Link
          key={key} to={path} onClick={onPick} title={label} aria-current={side === key ? "true" : undefined}
          className={cn(
            "relative flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold",
            side === key ? "bg-gold-gradient text-[#17130B] shadow-[0_6px_18px_-8px_rgba(212,175,55,0.8)]" : "text-neutral-300 hover:text-[#F3D27A]",
          )}
        >
          <Icon className="w-4 h-4" />
          {!collapsed && label}
          {key === "grocery" && side !== key && badge > 0 && <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-[#D4AF37]" aria-label="Needs attention" />}
        </Link>
      ))}
    </nav>
  )
}
