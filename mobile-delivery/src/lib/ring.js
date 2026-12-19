// New-offer alert (user decision B): ring + vibrate for the offer's 60 s window.
// The web's in-app sound is commented out (it only vibrated [200,100,200,100,300] every 4.5 s for up to
// 120 s); the app instead LOOPS assets/sounds/delivery_alert.mp3 continuously and repeats the vibration
// pattern until stopRing() — DeliveryContext stops it on accept / pass / claimed-by-other / cancelled /
// timeout (60 s auto-pass) / going offline / logout. ALERT_MAX_MS is a hard safety stop.
// Audio mode: playsInSilentMode so Android does not suppress playback in silent/vibrate ringer mode; it
// plays on the MEDIA stream, so media volume 0 still mutes it (the vibration still runs).
// shouldPlayInBackground is false: when the app is backgrounded the FCM new_order notification (channel
// "default", sound delivery_alert.mp3) is the alert; background JS audio would need the expo-audio
// background-playback plugin (not configured).
//
// Builds with the native order-alert module ring natively instead, in the app too: alarm stream
// (heard even at media volume 0), looping until accept / pass / taken / the offer window ends, plus the
// "NEW FOOD DELIVERY" notification with Reject / Accept — the same alert as when the app is closed.
// Older builds keep the expo-audio loop below.
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { Vibration } from "react-native";
import { isOrderAlertSupported, startNativeOrderAlert, stopNativeOrderAlerts } from "../../modules/order-alert";
import { getHaversineDistance } from "./delivery/geo";
import { getCustomerDisplayInfo, getOrderPaymentInfo, getRestaurantDisplayInfo } from "./delivery/orderLocation";
import { getOrderDisplayId, getOrderMongoId } from "./delivery/orders";

export const OFFER_WINDOW_MS = 60000;
export const ALERT_MAX_MS = OFFER_WINDOW_MS;
// Vibration.vibrate(pattern, true) repeats from index 0: wait 0, buzz 200, 100, 200, 100, 300, pause 1200.
const VIBRATION_PATTERN = [0, 200, 100, 200, 100, 300, 1200];

const RING_SOURCE = require("../../assets/sounds/delivery_alert.mp3");

let player = null;
let modeSet = null;
let stopTimer = null;
let ringingKey = null;
let ringing = false;
const listeners = new Set();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn(ringing, ringingKey);
    } catch {
      // ignore listener errors
    }
  });
}

function ensureMode() {
  if (!modeSet) {
    modeSet = setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: "duckOthers",
      shouldPlayInBackground: false,
      allowsRecording: false,
    }).catch(() => {
      modeSet = null;
    });
  }
  return modeSet;
}

function getPlayer() {
  if (!player) {
    player = createAudioPlayer(RING_SOURCE);
    player.volume = 1;
    player.loop = true;
  }
  return player;
}

// Preload the player and audio mode (optional; call once at app start).
export function prepareRing() {
  ensureMode();
  try {
    getPlayer();
  } catch {
    // created lazily on first ring instead
  }
}

const toMoney = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "";
};

// Offer -> native alert fields, as the backend's buildDeliveryAlertFields.
export function deliveryAlertFieldsOf(order = {}, seconds = OFFER_WINDOW_MS / 1000) {
  const restaurant = getRestaurantDisplayInfo(order) || {};
  const customer = getCustomerDisplayInfo(order) || {};
  const payment = getOrderPaymentInfo(order) || {};
  let dropKm = Number(order.dropDistanceKm ?? order.deliveryDistanceKm);
  if (!Number.isFinite(dropKm) && restaurant.coords && customer.coords) {
    dropKm =
      getHaversineDistance(restaurant.coords.lat, restaurant.coords.lng, customer.coords.lat, customer.coords.lng) / 1000;
  }
  const earning = Number(order.riderEarning) || Number(order.earnings) || Number(order.deliveryFee) || 0;
  const known = (text, placeholder) => (text && text !== placeholder ? String(text) : "");
  return {
    orderMongoId: String(getOrderMongoId(order) || order._id || ""),
    alertKind: "delivery_offer",
    ringSeconds: String(Math.max(10, Math.round(seconds))),
    amount: toMoney(earning),
    displayOrderId: String(getOrderDisplayId(order) || ""),
    dropKm: Number.isFinite(dropKm) ? (Math.round(dropKm * 10) / 10).toFixed(1) : "",
    collectCash: payment.isCod ? "1" : "0",
    pickupName: known(restaurant.name, "Restaurant"),
    pickupAddress: known(restaurant.address, "Address not available").slice(0, 160),
    dropAddress: known(customer.address, "Location not available").slice(0, 160),
  };
}

const nativeRingAvailable = () => isOrderAlertSupported();

/**
 * Start (or restart) ringing for an offer key. Restarting with a new key resets the window, like the
 * web's startAlertLoop for each new alert. Same key while ringing = no-op. maxMs defaults to the
 * offer's remaining window (pass the time left on its countdown).
 */
// `alert` (grocery offers): ready-made native alert fields instead of a food `order`.
export async function startRing(key = null, { maxMs = ALERT_MAX_MS, order = null, alert = null } = {}) {
  if (ringing && key !== null && key === ringingKey) return;
  clearTimeout(stopTimer);
  ringingKey = key;
  ringing = true;
  const windowMs = Math.max(1000, Math.min(maxMs, ALERT_MAX_MS));
  if (nativeRingAvailable() && (order || alert)) {
    const fields = alert
      ? { ...alert, ringSeconds: String(Math.max(10, Math.round(windowMs / 1000))) }
      : deliveryAlertFieldsOf(order, windowMs / 1000);
    if (!fields.orderMongoId) fields.orderMongoId = String(key || "");
    if (fields.orderMongoId && startNativeOrderAlert(fields)) {
      // The native service rings; this timer only keeps isRinging() / subscribers in step.
      stopTimer = setTimeout(stopRing, windowMs);
      notify();
      return;
    }
  }
  Vibration.vibrate(VIBRATION_PATTERN, true);
  stopTimer = setTimeout(stopRing, Math.max(1000, Math.min(maxMs, ALERT_MAX_MS)));
  notify();
  try {
    await ensureMode();
    if (!ringing) return; // stopped while the audio mode was being set
    const p = getPlayer();
    p.loop = true;
    p.volume = 1;
    await p.seekTo(0).catch(() => {});
    if (ringing) p.play();
  } catch {
    // Audio failures must never break the offer flow; vibration still runs.
  }
}

// One short alert (web playNotificationSound for order_ready): vibrate once, no loop.
export function pulseAlert() {
  Vibration.vibrate([0, 200, 100, 200, 100, 300]);
}

export function stopRing() {
  const was = ringing;
  clearTimeout(stopTimer);
  stopTimer = null;
  ringing = false;
  ringingKey = null;
  if (nativeRingAvailable()) stopNativeOrderAlerts();
  Vibration.cancel();
  if (player) {
    try {
      player.pause();
      player.seekTo(0).catch(() => {});
    } catch {
      // ignore
    }
  }
  if (was) notify();
}

export function isRinging() {
  return ringing;
}

export function getRingingKey() {
  return ringingKey;
}

// listener(isRinging, key). Returns an unsubscribe.
export function subscribeRing(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Release the native player (logout).
export function releaseRing() {
  stopRing();
  if (player) {
    try {
      player.remove();
    } catch {
      // ignore
    }
    player = null;
  }
}
