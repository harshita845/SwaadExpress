// Config plugin for the order-alert module. Usage in app.config.js:
//   ["./modules/order-alert/app.plugin.js", { scheme: "swaadexpress-restaurant", sound: "restaurant_order_ring" }]
// - registers OrderAlertMessagingService as THE FCM service and removes expo-notifications' own one
//   (ours extends it and forwards every other message to it unchanged)
// - registers the ringing foreground service (type shortService)
// - adds the permissions it needs and the meta-data the native code reads (deep-link scheme, ringtone)
const { withAndroidManifest, AndroidConfig } = require("@expo/config-plugins");

const EXPO_FCM_SERVICE = "expo.modules.notifications.service.ExpoFirebaseMessagingService";
const OUR_FCM_SERVICE = "expo.modules.orderalert.OrderAlertMessagingService";
const RING_SERVICE = "expo.modules.orderalert.OrderAlertService";
const PERMISSIONS = [
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.WAKE_LOCK",
  "android.permission.VIBRATE",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
];

function upsertService(app, service) {
  app.service = (app.service || []).filter((s) => s.$["android:name"] !== service.$["android:name"]);
  app.service.push(service);
}

function upsertMeta(app, name, value) {
  app["meta-data"] = (app["meta-data"] || []).filter((m) => m.$["android:name"] !== name);
  app["meta-data"].push({ $: { "android:name": name, "android:value": String(value) } });
}

module.exports = function withOrderAlert(config, { scheme, sound } = {}) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$["xmlns:tools"] = manifest.$["xmlns:tools"] || "http://schemas.android.com/tools";

    manifest["uses-permission"] = manifest["uses-permission"] || [];
    for (const name of PERMISSIONS) {
      // drop any tools:node="remove" entry (blockedPermissions) for a permission we need
      manifest["uses-permission"] = manifest["uses-permission"].filter((p) => p.$["android:name"] !== name);
      manifest["uses-permission"].push({ $: { "android:name": name } });
    }

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    upsertService(app, { $: { "android:name": EXPO_FCM_SERVICE, "tools:node": "remove" } });
    upsertService(app, {
      // tools:ignore: lint can't follow ExpoFirebaseMessagingService (prebuilt expo-notifications AAR) up to
      // android.app.Service and reports a false "must extend Service" that fails release builds.
      $: { "android:name": OUR_FCM_SERVICE, "android:exported": "false", "tools:ignore": "Instantiatable" },
      "intent-filter": [{ $: { "android:priority": "1" }, action: [{ $: { "android:name": "com.google.firebase.MESSAGING_EVENT" } }] }],
    });
    upsertService(app, {
      $: { "android:name": RING_SERVICE, "android:exported": "false", "android:foregroundServiceType": "shortService" },
    });
    if (scheme) upsertMeta(app, "expo.modules.orderalert.SCHEME", scheme);
    if (sound) upsertMeta(app, "expo.modules.orderalert.SOUND", sound);
    return cfg;
  });
};
