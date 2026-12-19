import { Link } from "react-router-dom"
import { ShoppingBasket, UtensilsCrossed } from "lucide-react"
import { useGrocerySettings } from "./api"

const LABELS = { always: "", wide: "hidden xl:inline", narrow: "lg:sr-only" }

/**
 * The Food | Grocery switch. Food pages show nothing at all while grocery is switched off in the
 * admin settings, so the food app then looks exactly as it did before.
 */
export default function ServiceSwitch({ side, foodPath = "/food/user", groceryPath = "/grocery", labels = "always", className = "" }) {
  const settings = useGrocerySettings()
  if (side === "food" && !settings?.isEnabled) return null
  const options = [["food", "Food", foodPath, UtensilsCrossed], ["grocery", "Grocery", groceryPath, ShoppingBasket]]
  return (
    <nav aria-label="Food or grocery" className={`flex rounded-full border border-[#D4AF37]/40 bg-[#0B0B0B]/80 p-1 backdrop-blur-md ${className}`}>
      {options.map(([key, label, path, Icon]) => (
        <Link
          key={key} to={path} title={label} aria-label={label} aria-current={side === key ? "true" : undefined}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold transition-colors ${side === key
            ? "bg-gold-gradient text-[#17130B]" : "text-neutral-200 hover:text-[#F3D27A]"}`}
        >
          <Icon className="h-4 w-4" strokeWidth={2.3} />
          <span className={LABELS[labels]}>{label}</span>
        </Link>
      ))}
    </nav>
  )
}
