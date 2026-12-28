// The rider's new-offer alert, the same as in the native app (mobile-delivery/src/lib/ring.js): the sound
// loops and the phone buzzes until the offer is answered, for at most the offer's 60 s window.
// Keys: "food:<order id>" and "grocery:<job key>", so one offer's end never silences another's ring.
import alertSound from '@food/assets/audio/alert.mp3';

export const OFFER_WINDOW_MS = 60000;
const BUZZ = [200, 100, 200, 100, 300];
const BUZZ_EVERY_MS = 2100;

let audio = null;
let current = null; // { key, buzzTimer, endTimer }
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());
/** For useSyncExternalStore: calls back when a ring starts or ends. */
export const subscribeRing = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const player = () => {
  if (!audio) {
    audio = new Audio(alertSound);
    audio.loop = true;
    audio.volume = 0.9;
  }
  return audio;
};
// Rejected on a page nobody has tapped yet: it buzzes only, and prepareRing() starts the sound.
const play = () => player().play().catch(() => {});

/** One buzz without sound, for example when the food is ready. */
export const buzz = () => navigator.vibrate?.(BUZZ);

/** Call from the first tap: browsers let a page play sound only after one. */
export const prepareRing = () => {
  if (current) play();
  else player().load();
};

/** Rings for this offer from now on; one that rings already only gets its new end time. */
export function startRing(key, maxMs = OFFER_WINDOW_MS) {
  if (maxMs <= 0) return;
  if (current?.key !== key) {
    stopRing();
    current = { key, buzzTimer: setInterval(buzz, BUZZ_EVERY_MS) };
    buzz();
    player().currentTime = 0;
    play();
    tell();
  }
  clearTimeout(current.endTimer);
  current.endTimer = setTimeout(() => stopRing(key), Math.min(maxMs, OFFER_WINDOW_MS));
}

export const isRinging = (key = '') => Boolean(current?.key.startsWith(key));

/** Stops the ring whose key starts with this: one offer, every "food:" offer, or (no key) any. */
export function stopRing(key = '') {
  if (!isRinging(key)) return;
  clearInterval(current.buzzTimer);
  clearTimeout(current.endTimer);
  current = null;
  navigator.vibrate?.(0);
  audio?.pause();
  tell();
}
