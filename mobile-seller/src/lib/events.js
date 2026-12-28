// The web fires window events; the app uses one small emitter with the same names.
const listeners = new Map();

export function on(name, fn) {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name).add(fn);
  return () => listeners.get(name)?.delete(fn);
}

export function emit(name, detail) {
  for (const fn of [...(listeners.get(name) || [])]) {
    try {
      fn(detail);
    } catch {
      // one bad listener must not stop the others
    }
  }
}

/** Fired when something changed on the server, so open pages load again (web SELLER_EVENT). */
export const SELLER_EVENT = "sellerDataChanged";
export const refresh = () => emit(SELLER_EVENT);

/** Orders answered on this phone: their new-order window closes at once, whatever an older list says. */
const answered = new Set();
export const isAnswered = (id) => answered.has(id);
export function setAnswered(id, yes) {
  if (yes) answered.add(id);
  else answered.delete(id);
  refresh();
}
/** The server says this order is not waiting for the shop any more. */
export const isGone = (err) => err?.status === 404 || err?.status === 409;
