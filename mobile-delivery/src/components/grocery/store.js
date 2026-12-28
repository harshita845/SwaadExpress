// Grocery offers and accepted grocery jobs (web Frontend/src/modules/Grocery/delivery/store.js).
// Food orders stay in DeliveryContext. A small module store read through useSyncExternalStore.
import { useSyncExternalStore } from "react";
import { cancelNativeOrderAlert } from "../../../modules/order-alert";
import { groceryApi } from "../../api/grocery";

export const jobKey = (job) => `${job.kind}:${job.orderId}`;
export const isReturn = (job) => job?.kind === "return";

const cash = (v) => (Number.isFinite(Number(v)) ? String(Math.round(Number(v) * 100) / 100) : "");
/** Fields of the native ringing card, as the backend's dispatch alertFields(). */
export const alertFieldsOf = (job) => ({
  orderMongoId: String(job.orderId),
  alertKind: isReturn(job) ? "grocery_return" : "grocery_offer",
  amount: cash(job.earning),
  displayOrderId: String(job.orderNumber || ""),
  dropKm: Number.isFinite(Number(job.distanceKm)) ? Number(job.distanceKm).toFixed(1) : "",
  collectCash: job.collectCash > 0 ? "1" : "0",
  orderAmount: job.collectCash > 0 ? cash(job.collectCash) : "",
  pickupName: String(job.pickup?.name || ""),
  pickupAddress: String(job.pickup?.address || "").slice(0, 160),
  dropAddress: String(job.drop?.address || "").slice(0, 160),
});

let state = {
  offers: [],
  active: [],
  capacity: null,
  openKey: "",
  finished: null,
  enabled: false,
  route: { leg: "", polyline: "", road: null }, // the route on the rider's map, sent on to the customer's (trip.js legKey)
};
const listeners = new Set();

function set(next) {
  state = { ...state, ...(typeof next === "function" ? next(state) : next) };
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useGroceryJobs(select = (s) => s) {
  return select(useSyncExternalStore(subscribe, () => state));
}

let loading = null;
export const groceryJobs = {
  get: () => state,
  /** Offers made to this rider and their accepted jobs. Failures wait for the next refresh. */
  load() {
    if (loading) return loading;
    // Offers need the rider online; accepted jobs load either way.
    loading = Promise.allSettled([groceryApi.available(), groceryApi.active()])
      .then(([available, active]) => {
        const next = {};
        if (available.status === "fulfilled") {
          next.offers = available.value?.items || [];
          next.capacity = available.value?.capacity || null;
        } else if (
          available.reason?.status >= 400 &&
          available.reason?.status < 500
        )
          next.offers = [];
        if (active.status === "fulfilled")
          next.active = active.value?.items || [];
        set(next);
      })
      .finally(() => {
        loading = null;
      });
    return loading;
  },
  async loadSettings() {
    try {
      const s = await groceryApi.settings();
      set({ enabled: Boolean(s?.isEnabled) });
    } catch {
      // Grocery stays hidden until the settings load.
    }
  },
  clear: () =>
    set({
      offers: [],
      active: [],
      capacity: null,
      openKey: "",
      finished: null,
    }),
  open: (job) => set({ openKey: job ? jobKey(job) : "" }),
  closeFinished: () => set({ finished: null }),
  setRoute: (leg, polyline, road) => set({ route: { leg, polyline, road } }),
  async accept(job) {
    // Answered: stop a ring the push started while the app was closed.
    cancelNativeOrderAlert(String(job.orderId));
    try {
      const accepted = await groceryApi.act(job.kind, job.orderId, "accept");
      set((s) => ({
        offers: s.offers.filter((o) => jobKey(o) !== jobKey(job)),
        active: [
          ...s.active.filter((a) => jobKey(a) !== jobKey(job)),
          accepted,
        ],
        openKey: jobKey(job),
      }));
    } finally {
      groceryJobs.load();
    }
  },
  async pass(job) {
    cancelNativeOrderAlert(String(job.orderId));
    set((s) => ({ offers: s.offers.filter((o) => jobKey(o) !== jobKey(job)) }));
    await groceryApi.act(job.kind, job.orderId, "pass").catch(() => {});
    groceryJobs.load();
  },
  /** One step of a job: reached-pickup, picked-up, reached-drop or complete. */
  async step(job, action, body) {
    const next = await groceryApi.act(job.kind, job.orderId, action, body);
    if (action === "complete") {
      set((s) => ({
        active: s.active.filter((a) => jobKey(a) !== jobKey(job)),
        openKey: "",
        finished: next || job,
      }));
      groceryJobs.load();
    } else {
      set((s) => ({
        active: s.active.map((a) => (jobKey(a) === jobKey(job) ? next : a)),
      }));
    }
  },
};

const plain = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const paise = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const money = (value) => {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return `${amount < 0 ? "-" : ""}₹${(Number.isInteger(amount) ? plain : paise).format(Math.abs(amount))}`;
};
