import { calculateDistance } from "@/modules/DeliveryV2/hooks/proximity.utils"
import { calculateETA, roadLeft } from "@/modules/DeliveryV2/utils/geo"
import { isReturn } from "./parts"
import { jobKey } from "./store"

const SPEED = 8 // metres a second, as the home page assumes for food
/** The store marker of the rider app (mobile-delivery LiveMap). */
const SHOP_ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" fill="none" stroke="#101828" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="22" cy="22" r="21.5" fill="#fff" stroke="#e5e7eb" stroke-width="1"/><g transform="translate(10 10)"><path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5"/><path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"/><path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05"/></g></svg>')}`

/** What the rider does next, and the server call for it. */
export function nextStep(job) {
  if (isReturn(job)) {
    if (job.status === "picked_up") return { side: "drop", label: "Handed to the shop", action: "complete" }
    return job.reachedPickupAt ? { side: "pickup", label: "Items collected", action: "picked-up", needsOtp: true } : { side: "pickup", label: "Reached the customer", action: "reached-pickup" }
  }
  if (job.status === "out_for_delivery") {
    return job.reachedDropAt ? { side: "drop", label: "Order delivered", action: "complete", needsOtp: true, cash: job.collectCash } : { side: "drop", label: "Reached the customer", action: "reached-drop" }
  }
  if (!job.reachedPickupAt) return { side: "pickup", label: "Reached the shop", action: "reached-pickup" }
  return { side: "pickup", label: "Order picked up", action: "picked-up", waitFor: job.status === "accepted" ? "The shop is still packing this order." : "" }
}

/** The part of the job being driven now: its route belongs to this only. */
export const legKey = (job) => `${jobKey(job)}:${nextStep(job).side}`
/** A return starts at the customer and ends at the shop. */
export const goesToShop = (job) => (nextStep(job).side === "pickup") !== isReturn(job)

/** The job in the shape the rider map draws: {activeOrder, tripStatus} of a food order. */
export function tripOf(job) {
  const [shop, customer] = isReturn(job) ? [job.drop, job.pickup] : [job.pickup, job.drop]
  return {
    activeOrder: { _id: jobKey(job), restaurantLocation: shop, customerLocation: customer, restaurantImage: SHOP_ICON },
    tripStatus: goesToShop(job) ? "PICKING_UP" : "PICKED_UP",
  }
}

/** Metres and minutes from the rider to the next stop: by the route on the map, until it is there in a straight line. */
export function progressOf(job, rider, route) {
  const left = route?.leg === legKey(job) && roadLeft(route.road, rider)
  if (left) return left
  const stop = job[nextStep(job).side]
  const metres = calculateDistance(rider?.lat, rider?.lng, stop.lat, stop.lng)
  return { metres, eta: metres === Infinity ? null : calculateETA(metres, SPEED) }
}
