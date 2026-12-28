const fs = require("fs");
const path = require("path");

// "SwaadExpress Seller", in.swaadexpres.seller (same family as the user, restaurant and delivery
// apps; the user changed it from com.swaadexpress.seller on 2026-12-18). There is no
// Flutter wrapper for the seller app; the web seller panel (/seller) is the specification.
const ANDROID_PACKAGE = "in.swaadexpres.seller";

// Push (FCM) needs a google-services.json that registers ANDROID_PACKAGE. It is used only when it
// does: a file made for another package fails the Gradle build. Without it the app builds and new
// orders ring through the live connection while the app is open.
function findGoogleServicesFile() {
  const file = path.join(__dirname, "google-services.json");
  if (!fs.existsSync(file)) return undefined;
  try {
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    const ok = (json.client || []).some((c) => c?.client_info?.android_client_info?.package_name === ANDROID_PACKAGE);
    return ok ? "./google-services.json" : undefined;
  } catch {
    return undefined;
  }
}
const googleServicesFile = findGoogleServicesFile();

module.exports = {
  expo: {
    name: "SwaadExpress Seller",
    owner: "harshita412",
    slug: "swaadexpress-seller",
    scheme: "swaadexpress-seller",
    version: "1.0.5",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    android: {
      package: ANDROID_PACKAGE,
      versionCode: 6,
      adaptiveIcon: {
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        backgroundColor: "#0B0B0B",
      },
      googleServicesFile,
      softwareKeyboardLayoutMode: "resize",
      permissions: ["android.permission.CAMERA", "android.permission.POST_NOTIFICATIONS", "android.permission.VIBRATE"],
      blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"],
    },
    plugins: [
      [
        "expo-build-properties",
        {
          android: {
            // R8 strips Room's generated WorkDatabase_Impl (WorkManager, used by Firebase /
            // expo-notifications) and the app crashes at launch; same as the other SwaadExpress apps.
            enableMinifyInReleaseBuilds: false,
            enableShrinkResourcesInReleaseBuilds: false,
          },
        },
      ],
      // Android 15+: labels must not lose their last word (see the file).
      "./plugins/withMeasuredTextWidth.js",
      "expo-router",
      "expo-status-bar",
      "expo-secure-store",
      "expo-font",
      "expo-image",
      "expo-sharing",
      [
        "expo-splash-screen",
        { image: "./assets/splash-native.png", imageWidth: 288, resizeMode: "contain", backgroundColor: "#000000" },
      ],
      ["react-native-maps", { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY }],
      [
        "expo-image-picker",
        {
          photosPermission: "Allow SwaadExpress Seller to choose pictures of your products, shop and documents.",
          cameraPermission: "Allow SwaadExpress Seller to take pictures of your products, shop and documents.",
          microphonePermission: false,
        },
      ],
      ["expo-camera", { cameraPermission: "Allow SwaadExpress Seller to scan product barcodes.", microphonePermission: false, recordAudioAndroid: false }],
      [
        "expo-notifications",
        { icon: "./assets/notification-icon.png", color: "#8C6914", defaultChannel: "default", sounds: ["./assets/sounds/seller_order_ring.wav"] },
      ],
      // Ringing new-order alerts while the app is closed (modules/order-alert).
      ["./modules/order-alert/app.plugin.js", { scheme: "swaadexpress-seller", sound: "seller_order_ring" }],
      "@react-native-community/datetimepicker",
      ["expo-audio", { microphonePermission: false, enableBackgroundPlayback: false }],
    ],
    experiments: { typedRoutes: false },
  },
};
