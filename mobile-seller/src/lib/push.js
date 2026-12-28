// Native FCM push, in place of the web's registerWebPushForCurrentModule. The token goes to the same
// route as the web's, POST /grocery/seller/push-token, with platform "mobile"; nativeAlert tells the
// backend this phone rings natively, so new orders reach it as ringing alerts while it is closed.
// The permission is asked when the panel first opens after login, as the web asks on that page.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { sellerApi } from "../api/seller";
import { KEYS, store } from "../storage";
import { isOrderAlertSupported } from "../../modules/order-alert";

export const CHANNEL_ID = "default";
let channel = null;
let warned = false;

/**
 * Inside the app the new-order window rings, so the push for a new order is shown without its own
 * sound, and not at all where the native alert already shows its card.
 */
export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification?.request?.content?.data || {};
      if (data.type === "grocery_new_order") {
        if (data.alert === "ring" && isOrderAlertSupported()) return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
        return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
      }
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
    },
  });
}

/** The backend sends pushes on channel "default"; it rings with the order sound. */
function ensureChannel() {
  if (Platform.OS !== "android") return Promise.resolve();
  if (!channel) {
    channel = Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Orders and updates",
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.MAX,
      sound: "seller_order_ring.wav",
      vibrationPattern: [0, 200, 100, 200, 100, 300],
      enableVibrate: true,
      // eslint-disable-next-line import/namespace
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    }).catch((err) => {
      channel = null;
      throw err;
    });
  }
  return channel;
}

const deviceId = (token) => `swaadexpress:seller:${Platform.OS}:${String(token).slice(-16)}`;
const save = (token) => sellerApi.post("/push-token", { token, platform: "mobile", deviceId: deviceId(token), nativeAlert: isOrderAlertSupported() });

/** Asks permission, gets the token and saves it for this shop. Resolves to the token or "". */
export async function registerPush() {
  try {
    await ensureChannel();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== "granted") return "";
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (!token) return "";
    await store.set(KEYS.pushToken, token);
    await save(token);
    return token;
  } catch (err) {
    // No google-services.json in this build, or no Play services: the app works without push.
    if (!warned) {
      warned = true;
      console.warn("[push] not available:", err?.message || String(err));
    }
    return "";
  }
}

export function onTokenChange() {
  const sub = Notifications.addPushTokenListener(async ({ data: token }) => {
    if (!token) return;
    await store.set(KEYS.pushToken, token);
    save(token).catch(() => {});
  });
  return () => sub.remove();
}

/** Log out: this phone no longer gets the shop's messages. Fails without a connection, or they would keep coming. */
export async function unregisterPush() {
  const token = await store.get(KEYS.pushToken);
  if (!token) return;
  await sellerApi.del("/push-token", { token, platform: "mobile", deviceId: deviceId(token) }).catch((err) => {
    if (err.isNetworkError) throw err;
  });
  await store.remove(KEYS.pushToken);
}

/** The app route for a tapped message: the backend's link "/seller/orders/<id>" opens that order. */
export function targetOf(data = {}) {
  const link = String(data.link || "");
  if (link.startsWith("/seller")) return link.slice("/seller".length) || "/";
  if (data.orderId && /order/.test(String(data.type || ""))) return `/orders/${data.orderId}`;
  if (data.type === "grocery_ticket") return "/help";
  if (data.type === "grocery_withdrawal") return "/earnings";
  return "/notifications";
}

/** Opens what a tapped message is about, including the one that started the app. */
export function onNotificationTap(open) {
  let last = "";
  const handle = (response) => {
    const request = response?.notification?.request;
    if (!request || request.identifier === last) return;
    last = request.identifier;
    Notifications.clearLastNotificationResponse(); // or it would open again after the next login
    open(targetOf(request.content?.data || request.trigger?.remoteMessage?.data || {}));
  };
  handle(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
