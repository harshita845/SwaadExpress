// UI state that DeliveryHomeV2 keeps across its tabs (one component instance on web, so the state
// survives tab switches): the minimised order panel, the verification flow ("VERIFY & COMPLETE" or
// "Mark as Delivered" = bypassOtp) and the notification sheet. A tiny external store so the Feed
// screen, the shell overlays and the Orders tab share it. Also the heights of the feed's header, the
// trip card and the grocery bar, which cover a part of its map.
import { useCallback, useEffect, useSyncExternalStore } from "react";

let state = {
  isModalMinimized: false,
  showVerification: false,
  bypassOtp: false,
  headerHeight: 0,
  cardHeight: 0,
  bannerHeight: 0,
};
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getShellState() {
  return state;
}

export function setShellState(patch) {
  const next = typeof patch === "function" ? patch(state) : patch;
  const merged = { ...state, ...next };
  if (Object.keys(merged).every((k) => merged[k] === state[k])) return;
  state = merged;
  emit();
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Read the shell UI state (re-renders on change). */
export function useShellState() {
  return useSyncExternalStore(subscribe, getShellState, getShellState);
}

export const setModalMinimized = (value) => setShellState({ isModalMinimized: Boolean(value) });

/** web: setBypassOtp(bypass); setShowVerification(true) */
export function openVerification({ bypassOtp = false } = {}) {
  setShellState({ showVerification: true, bypassOtp: Boolean(bypassOtp), isModalMinimized: false });
}

export function closeVerification() {
  setShellState({ showVerification: false, bypassOtp: false });
}

/** onLayout of a part that covers the map ("headerHeight", "cardHeight", "bannerHeight"): 0 again once it is gone. */
export function useCoverHeight(name) {
  useEffect(() => () => setShellState({ [name]: 0 }), [name]);
  return useCallback((e) => setShellState({ [name]: Math.round(e.nativeEvent.layout.height) }), [name]);
}
