// A grocery job as a trip (web Frontend/src/modules/Grocery/delivery/trip.js): the next step, the map to
// it, and the distance and minutes left.
import { calculateDistance, calculateETA, roadLeft } from "../../lib/delivery/geo";
import { TRIP_STATUS } from "../../lib/delivery/orders";
import { isReturn, jobKey } from "./store";

const SPEED = 8; // metres a second, as DeliveryContext assumes for food

/** What the rider does next, and the server call for it. */
export function nextStep(job) {
  if (isReturn(job)) {
    if (job.status === "picked_up") return { side: "drop", label: "Handed to the shop", action: "complete" };
    return job.reachedPickupAt
      ? { side: "pickup", label: "Items collected", action: "picked-up", needsOtp: true }
      : { side: "pickup", label: "Reached the customer", action: "reached-pickup" };
  }
  if (job.status === "out_for_delivery") {
    return job.reachedDropAt
      ? { side: "drop", label: "Order delivered", action: "complete", needsOtp: true, cash: Number(job.collectCash) || 0 }
      : { side: "drop", label: "Reached the customer", action: "reached-drop" };
  }
  if (!job.reachedPickupAt) return { side: "pickup", label: "Reached the shop", action: "reached-pickup" };
  return {
    side: "pickup",
    label: "Order picked up",
    action: "picked-up",
    waitFor: job.status === "accepted" ? "The shop is still packing this order." : "",
  };
}

/** The part of the job being driven now: its route belongs to this only. */
export const legKey = (job) => `${jobKey(job)}:${nextStep(job).side}`;
/** A return starts at the customer and ends at the shop. */
export const goesToShop = (job) => (nextStep(job).side === "pickup") !== isReturn(job);

/** The job in the shape LiveMap draws: {activeOrder, tripStatus} of a food order. */
export function tripOf(job) {
  const [shop, customer] = isReturn(job) ? [job.drop, job.pickup] : [job.pickup, job.drop];
  return {
    activeOrder: { _id: jobKey(job), restaurantLocation: shop, customerLocation: customer },
    tripStatus: goesToShop(job) ? TRIP_STATUS.PICKING_UP : TRIP_STATUS.PICKED_UP,
  };
}

/** Metres and minutes from the rider to the next stop: by the route on the map, until it is there in a straight line. */
export function progressOf(job, rider, route) {
  const left = route?.leg === legKey(job) ? roadLeft(route.road, rider) : null;
  if (left) return left;
  const stop = job[nextStep(job).side];
  const metres = calculateDistance(rider?.lat, rider?.lng, stop?.lat, stop?.lng);
  return { metres, eta: metres === Infinity ? null : calculateETA(metres, SPEED) };
}
