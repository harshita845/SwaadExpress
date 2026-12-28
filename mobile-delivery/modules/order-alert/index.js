// SwaadExpress ringing order alerts (Android native module, see android/ and app.plugin.js).
// Every call is a safe no-op when the native module is missing (web, iOS, Expo Go, old builds).
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

const Native = Platform.OS === "android" ? requireOptionalNativeModule("OrderAlert") : null;

function call(name, fallback, ...args) {
  try {
    return Native && typeof Native[name] === "function" ? Native[name](...args) : fallback;
  } catch {
    return fallback;
  }
}

/** True when this build rings natively for new orders (sent to the backend as nativeAlert). */
export const isOrderAlertSupported = () => Boolean(call("isSupported", false));
export const canDrawOverlays = () => Boolean(call("canDrawOverlays", true));
export const isIgnoringBatteryOptimizations = () => Boolean(call("isIgnoringBatteryOptimizations", true));
export const deviceManufacturer = () => String(call("manufacturer", "") || "");
export const openOverlaySettings = () => call("openOverlaySettings", false);
export const openBatterySettings = () => call("openBatterySettings", false);
export const openAutostartSettings = () => call("openAutostartSettings", false);
export const openNotificationSettings = () => call("openNotificationSettings", false);
/**
 * Ring natively (alarm stream, looping) + post the order notification for an order the app learned
 * about itself (socket / poll). `data` uses the FCM alert field names; values are sent as strings.
 */
export const startNativeOrderAlert = (data = {}) => {
  const strings = {};
  Object.entries(data || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null) strings[k] = String(v);
  });
  return Boolean(call("start", false, strings));
};
/** Stop the native ring, card and notification (accept / reject / mute / dismiss in the app). */
export const stopNativeOrderAlerts = () => call("stopAll", undefined);
export const cancelNativeOrderAlert = (orderId) => call("cancel", undefined, String(orderId || ""));
/** Order ids whose native alert is ringing now. */
export const nativeOrderAlertIds = () => call("activeOrderIds", []);

/** Phones whose makers stop closed apps from receiving pushes unless "Autostart" is allowed. */
export const needsAutostart = () =>
  ["xiaomi", "redmi", "poco", "oppo", "realme", "vivo", "iqoo", "huawei", "honor", "oneplus", "letv", "asus"].includes(
    deviceManufacturer(),
  );
