import { cn } from "@food/utils/utils"
import { money } from "../shared/format"

/** The bill of a cart or an order. `totals` uses the server's own field names. */
export function Bill({ totals, paidLabel = "To pay" }) {
  const rows = [
    ["Items", totals.subtotal, totals.mrpTotal > totals.subtotal && totals.mrpTotal],
    ["Coupon", -totals.couponDiscount],
    ["Delivery", totals.deliveryFee, false, true],
    ["Handling", totals.handlingFee],
    ["Platform fee", totals.platformFee],
    ["Rider tip", totals.tip],
    ["Paid from wallet", -totals.walletPaid],
  ].filter(([, value, , always]) => always || value)
  return (
    <dl className="space-y-2.5 text-[15px]">
      {rows.map(([label, value, was]) => (
        <div key={label} className="flex justify-between gap-4 text-gray-600 dark:text-gray-300">
          <dt>{label}</dt>
          <dd className={cn(value < 0 && "text-[#067647] dark:text-[#48c479]")}>{was && <span className="mr-1.5 text-sm text-gray-400 line-through">{money(was)}</span>}{label === "Delivery" && !value ? "Free" : money(value)}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-dashed border-[#DCCFAF] pt-2.5 text-lg font-extrabold dark:border-[#3A3120]"><dt>{paidLabel}</dt><dd>{money(totals.payable)}</dd></div>
    </dl>
  )
}
