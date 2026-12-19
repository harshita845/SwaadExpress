// The new-order ring. The web loops restaurant-order-ring.wav while an order waits (NewOrders.jsx).
// Builds with the native order-alert module ring on the alarm stream (heard at media volume 0) and
// show the "NEW GROCERY ORDER" card with Mute / View / Accept; the same ring is used when the app is
// closed. Without the module, expo-audio loops the same sound.
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { Vibration } from "react-native";
import { isOrderAlertSupported, startNativeOrderAlert, stopNativeOrderAlerts } from "../../modules/order-alert";

const RING = require("../../assets/sounds/seller_order_ring.wav");
const VIBRATION = [0, 200, 100, 200, 100, 300];

let player = null;
let modeSet = null;
let ringing = "";

function ensureMode() {
  if (!modeSet) {
    modeSet = setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers", shouldPlayInBackground: false, allowsRecording: false }).catch(() => {
      modeSet = null;
    });
  }
  return modeSet;
}

/** The backend's sellerAlertFields, from an order of GET /orders. */
function alertFields(order) {
  const summary = (order.items || []).map((i) => `${i.quantity} x ${[i.name, i.variantName].filter(Boolean).join(", ")}`).join(", ");
  const seconds = order.acceptBy ? Math.round((new Date(order.acceptBy).getTime() - Date.now()) / 1000) : 180;
  return {
    orderMongoId: order._id,
    alertKind: "grocery_seller_order",
    ringSeconds: Math.min(180, Math.max(10, seconds)),
    amount: order.subtotal ?? "",
    displayOrderId: order.orderNumber || "",
    itemCount: (order.items || []).length,
    itemsSummary: summary.length > 140 ? `${summary.slice(0, 137)}...` : summary,
    customerName: order.customer?.name || "",
    paymentMethod: order.paymentMethod || "",
  };
}

/** Rings for this order until stopRing(). A second call for the same order does nothing. */
export async function startRing(order) {
  if (ringing === order._id) return;
  stopRing();
  ringing = order._id;
  if (isOrderAlertSupported() && startNativeOrderAlert(alertFields(order))) return;
  Vibration.vibrate(VIBRATION, true);
  try {
    await ensureMode();
    if (ringing !== order._id) return;
    player = player || createAudioPlayer(RING);
    player.loop = true;
    player.volume = 1;
    await player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // A failed sound must never stop the order window.
  }
}

export function stopRing() {
  if (!ringing) return;
  ringing = "";
  if (isOrderAlertSupported()) stopNativeOrderAlerts();
  Vibration.cancel();
  try {
    player?.pause();
  } catch {
    // ignore
  }
}

export function releaseRing() {
  stopRing();
  try {
    player?.remove();
  } catch {
    // ignore
  }
  player = null;
}
