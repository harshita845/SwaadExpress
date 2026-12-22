import { useState } from "react"
import { Link } from "react-router-dom"
import { Clock, LayoutGrid, MapPinOff, Store, Truck } from "lucide-react"
import { cn } from "@food/utils/utils"
import { useQuery } from "../../shared/hooks"
import { money } from "../../shared/format"
import { publicApi } from "../api"
import Section from "../sections"
import { useStore } from "../store"
import { Button, Empty, GridSkeleton, Loaded, Skeleton } from "../ui"

function DeliveryNotes({ settings }) {
  const notes = [
    [Clock, settings?.etaLabel && `Delivery in ${settings.etaLabel}`],
    [Truck, settings?.freeDeliveryAbove > 0 && `Free delivery above ${money(settings.freeDeliveryAbove)}`],
  ].filter(([, text]) => text)
  if (!notes.length) return null
  return (
    <ul className="flex flex-wrap gap-2 text-xs sm:text-sm font-extrabold text-[#8C6914] dark:text-[#F3D27A]">
      {notes.map(([Icon, text]) => <li key={text} className="flex items-center gap-1.5 sm:gap-2 rounded-full bg-white px-3 py-1.5 sm:px-4 sm:py-2 shadow-sm ring-1 ring-[#E6D39B] dark:bg-[#151310] dark:ring-[#2A2418]"><Icon className="h-3.5 w-3.5 sm:h-4.5 sm:w-4.5" strokeWidth={2.6} />{text}</li>)}
    </ul>
  )
}

export default function HomePage() {
  const { place, settings, activeStore } = useStore()
  const [headerId, setHeaderId] = useState("")
  // Asked again every minute and when the customer comes back, so a change by the admin shows by itself.
  const query = useQuery(
    () => publicApi.get("/home", { ...place, headerId, sellerId: activeStore?.sellerId }),
    [place, headerId, activeStore?.sellerId],
    { every: 60000, event: "focus", cacheKey: `grocery:home:${place?.lat ?? ""},${place?.lng ?? ""},${headerId},${activeStore?.sellerId || ""}` },
  )

  return (
    <div className="space-y-5 sm:space-y-7 pt-3 sm:pt-4">
      <Loaded query={query} skeleton={<><Skeleton className="h-11" /><Skeleton className="h-44" /><GridSkeleton /></>}>
        {({ serviceable, headers, sections }) => (serviceable ? (
          <>
            <DeliveryNotes settings={settings} />
            {headers.length > 1 && (
              <div role="tablist" aria-label="Departments" className="!mt-4 -mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide">
                {[{ _id: "", name: "All" }, ...headers].map((h) => (
                  <button key={h._id} role="tab" type="button" aria-selected={headerId === h._id} onClick={() => setHeaderId(h._id)} className={cn("shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-[13px] font-bold", headerId === h._id ? "border-transparent bg-gold-gradient text-[#17130B]" : "border-[#ECE5D3] bg-white text-gray-600 dark:border-[#2A2418] dark:bg-[#151310] dark:text-gray-300")}>{h.name}</button>
                ))}
              </div>
            )}
            <div className={cn("space-y-5 sm:space-y-7", query.loading && "opacity-50")}>
              {sections.map((s) => <Section key={`${headerId}${s._id}`} section={s} reload={query.reload} />)}
              {!sections.length && <Empty icon={LayoutGrid} title="Look through the categories" text="Everything shops near you sell is there."><Button as={Link} to="/grocery/categories">See categories</Button></Empty>}
            </div>
          </>
        ) : (
          <Empty icon={place ? MapPinOff : Store} title={place ? "No grocery shops here yet" : "No grocery shops are open right now"} text={place ? "No open shop delivers to this place right now. Try another address, or check again later." : "Please check again a little later."}>
            <Button as={Link} to="/grocery/address">Change address</Button>
            <Button as={Link} to="/food/user" tone="line">Order food</Button>
          </Empty>
        ))}
      </Loaded>
    </div>
  )
}
