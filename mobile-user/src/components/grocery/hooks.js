// Data hooks shared by the grocery screens (web: Grocery/shared/hooks.js).
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { toast } from "../ui/Toast";

/** Order changes heard on the live connection; screens showing orders reload on them. */
const orderListeners = new Set();
export const onOrderEvent = (fn) => {
  orderListeners.add(fn);
  return () => orderListeners.delete(fn);
};
export const emitOrderEvent = (data) => orderListeners.forEach((fn) => fn(data));

const QUERY_CACHE = new Map();
const MAX_CACHE = 60;
const setCached = (key, data) => {
  if (!key) return;
  if (QUERY_CACHE.has(key)) QUERY_CACHE.delete(key);
  QUERY_CACHE.set(key, data);
  if (QUERY_CACHE.size > MAX_CACHE) QUERY_CACHE.delete(QUERY_CACHE.keys().next().value);
};

/**
 * Loads data and keeps it fresh. `load` runs again when `deps` change, every `every` ms (a number, or a
 * function that decides by what is on screen) while the app is in front, on order events when `orders` is set, and when a live screen comes back to the front.
 * Answers that arrive out of order are dropped.
 */
export function useQuery(load, deps = [], { every = 0, orders = false, cacheKey = "" } = {}) {
  const [state, setState] = useState(() => {
    const cached = cacheKey ? QUERY_CACHE.get(cacheKey) : undefined;
    return { data: cached ?? null, loading: cached === undefined, error: "" };
  });
  const latest = useRef(0);
  const loader = useRef(load);
  const keyRef = useRef(cacheKey);
  useEffect(() => {
    loader.current = load;
    keyRef.current = cacheKey;
  });

  const run = useCallback(async (quiet = false) => {
    const turn = ++latest.current;
    const activeKey = keyRef.current;
    if (!quiet) setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const data = await loader.current();
      if (turn === latest.current) {
        setCached(activeKey, data);
        setState({ data, loading: false, error: "" });
      }
    } catch (err) {
      // A failed background refresh keeps what is on screen.
      if (turn === latest.current) {
        setState((s) => (quiet && s.data ? { ...s, loading: false } : { ...s, loading: false, error: err.message || "Something went wrong" }));
      }
    }
  }, []);

  useEffect(() => {
    const cached = cacheKey ? QUERY_CACHE.get(cacheKey) : undefined;
    if (cached !== undefined) {
      setState({ data: cached, loading: false, error: "" });
      run(true);
    } else {
      run(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what the request depends on
  }, deps);
  useEffect(() => () => { latest.current += 1; }, []);
  const pause = typeof every === "function" ? every(state.data) : every;
  useEffect(() => {
    const refresh = () => {
      if (AppState.currentState === "active") run(true);
    };
    const timer = pause ? setInterval(refresh, pause) : null;
    const off = orders ? onOrderEvent(refresh) : null;
    const back = pause || orders ? AppState.addEventListener("change", refresh) : null;
    return () => {
      if (timer) clearInterval(timer);
      off?.();
      back?.remove();
    };
  }, [pause, orders, run]);

  const reload = useCallback(() => run(true), [run]);
  const setData = useCallback((data) => setState({ data, loading: false, error: "" }), []);
  return { ...state, reload, retry: () => run(false), setData };
}

/** Runs a save or a tap: one at a time, with a message for success and failure. */
export function useAction() {
  const [busy, setBusy] = useState("");
  const running = useRef(false);
  const run = async (work, { done, key = "busy" } = {}) => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(key);
    try {
      const result = await work();
      if (done) toast.success(done);
      return result ?? true;
    } catch (err) {
      toast.error(err?.message || "Something went wrong");
      return false;
    } finally {
      running.current = false;
      setBusy("");
    }
  };
  return { busy, run };
}
