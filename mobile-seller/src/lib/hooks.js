// Grocery/shared/hooks.js for the app. The behaviour is the same; "the tab is visible" becomes
// "the app is in front and this screen is the one shown", and URL filters become route params.
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard } from "react-native";
import { toast } from "../ui/Toast";
import { on } from "./events";

/**
 * Loads data and keeps it fresh. `load` runs again when `deps` change, every `every` ms while the
 * screen is shown, when `event` fires, and when the screen is shown again. Answers that arrive out
 * of order are dropped.
 */
export function useQuery(load, deps = [], { every = 0, event = "" } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const latest = useRef(0);
  const loader = useRef(load);
  const focused = useIsFocused();
  const shown = useRef(focused);
  useEffect(() => {
    loader.current = load;
  });

  const run = useCallback(async (quiet = false) => {
    const turn = ++latest.current;
    if (!quiet) setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const data = await loader.current();
      if (turn === latest.current) setState({ data, loading: false, error: "" });
    } catch (err) {
      // A failed background refresh keeps what is on screen.
      if (turn === latest.current) setState((s) => (quiet && s.data ? { ...s, loading: false } : { ...s, loading: false, error: err.message }));
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what the request depends on
  useEffect(() => { run(); }, deps);
  useEffect(() => () => { latest.current += 1; }, []);
  // Coming back to this screen: the web would have opened the page again.
  useEffect(() => {
    if (focused && !shown.current) run(true);
    shown.current = focused;
  }, [focused, run]);
  const pause = typeof every === "function" ? every(state.data) : every; // a function decides by what is on screen
  useEffect(() => {
    const refresh = () => {
      if (AppState.currentState === "active" && shown.current) run(true);
    };
    const timer = pause && focused ? setInterval(refresh, pause) : null;
    const offEvent = event ? on(event, refresh) : null;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    return () => {
      if (timer) clearInterval(timer);
      offEvent?.();
      sub.remove();
    };
  }, [pause, event, run, focused]);

  return { ...state, reload: () => run(true), setData: (data) => setState({ data, loading: false, error: "" }) };
}

/** Filters kept in the route, so Back returns to the same list. Changing one goes to page 1. */
export function useFilters(defaults = {}) {
  const params = useLocalSearchParams();
  const current = Object.fromEntries(Object.entries(params).filter(([key, value]) => key !== "id" && typeof value === "string"));
  const filters = { page: "1", ...defaults, ...current };
  const setFilters = (changes) => {
    const next = { ...current, ...("page" in changes ? {} : { page: "" }), ...changes };
    const kept = Object.fromEntries(
      Object.entries(next).filter(([key, value]) => {
        if (value === null || value === undefined) return false;
        // An emptied filter is only worth keeping when the default is not empty.
        return value === "" ? key !== "page" && Boolean(defaults[key]) : String(value) !== String(defaults[key] ?? "");
      }).map(([key, value]) => [key, String(value)]),
    );
    const update = {};
    for (const key of new Set([...Object.keys(current), ...Object.keys(next)])) update[key] = kept[key];
    router.setParams(update);
  };
  return [filters, setFilters];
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
      toast.error(err.message || "Something went wrong");
      return false;
    } finally {
      running.current = false;
      setBusy("");
    }
  };
  return { busy, run };
}

/** Form state: values, a setter per field, and whether anything was changed. */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const set = (field, value) => {
    setDirty(true);
    setValues((v) => ({ ...v, [field]: value }));
  };
  const reset = useCallback((next) => {
    setDirty(false);
    setValues(next);
  }, []);
  const bind = (field) => ({ value: values[field] ?? "", onChange: (value) => set(field, value) });
  return { values, set, bind, reset, dirty };
}

/** A ticking clock while `on` (the new-order countdown). */
export function useNow(on) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    const tick = () => setNow(Date.now());
    tick(); // the clock stood still until now
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

/** True while the keyboard covers the bottom of the screen. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}
