import { create } from "zustand"
import { deliveryClient } from "@/services/api/axios.js"
import { useDeliveryStore } from "@/modules/DeliveryV2/store/useDeliveryStore"
import { makeApi } from "../shared/api"

export const jobsApi = makeApi(deliveryClient, "/grocery/delivery")
export const jobKey = (job) => `${job.kind}:${job.orderId}`
/** Window event that carries every grocery message from the rider's live connection. */
export const RIDER_EVENT = "grocery:rider"

/** Grocery offers and accepted grocery jobs. Food orders stay in the food delivery store. */
export const useGroceryJobs = create((set, get) => ({
  offers: [],
  active: [],
  openKey: "", // the job shown full screen
  finished: null, // the job just completed, for the "well done" message
  route: { leg: "", polyline: "", road: null }, // the route on the rider's map, sent on to the customer's (trip.js legKey)

  load: async () => {
    try {
      const [available, active] = await Promise.all([jobsApi.get("/jobs/available"), jobsApi.get("/jobs/active")])
      set({ offers: available.items, active: active.items })
      useDeliveryStore.getState().setOrderCapacity(available.capacity)
    } catch { /* the next refresh tries again */ }
  },
  open: (job) => set({ openKey: job ? jobKey(job) : "" }),
  closeFinished: () => set({ finished: null }),
  setRoute: (leg, polyline, road) => set({ route: { leg, polyline, road } }),

  accept: async (job) => {
    try {
      const accepted = await jobsApi.post(`/jobs/${job.kind}/${job.orderId}/accept`)
      set((s) => ({ offers: s.offers.filter((o) => jobKey(o) !== jobKey(job)), active: [...s.active, accepted], openKey: jobKey(job) }))
    } finally {
      get().load()
    }
  },
  pass: async (job) => {
    set((s) => ({ offers: s.offers.filter((o) => jobKey(o) !== jobKey(job)) }))
    await jobsApi.post(`/jobs/${job.kind}/${job.orderId}/pass`).catch(() => {})
    get().load()
  },
  /** One step of the job: reached-pickup, picked-up, reached-drop or complete. */
  step: async (job, action, body) => {
    const next = await jobsApi.post(`/jobs/${job.kind}/${job.orderId}/${action}`, body)
    if (action === "complete") {
      set((s) => ({ active: s.active.filter((a) => jobKey(a) !== jobKey(job)), openKey: "", finished: next }))
      get().load()
    } else set((s) => ({ active: s.active.map((a) => (jobKey(a) === jobKey(job) ? next : a)) }))
  },
}))
