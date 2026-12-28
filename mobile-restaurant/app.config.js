const fs = require("fs");
const path = require("path");

const ANDROID_PACKAGE = "in.swaadexpres.restaurant";

// Push (FCM) needs a google-services.json that registers ANDROID_PACKAGE. The file is used only when
// it does: a file for other packages would fail the Gradle build, so without it the app builds
// with in-app (socket) order alerts only.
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
    name: "SwaadExpress Restaurant",
    owner: "harshita412",
    slug: "swaadexpress-restaurant",
    scheme: "swaadexpress-restaurant",
    version: "1.0.9",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    android: {
      package: ANDROID_PACKAGE,
      versionCode: 12,
      adaptiveIcon: {
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        backgroundColor: "#0B0B0B",
      },
      googleServicesFile,
      permissions: [
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.CAMERA",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.VIBRATE",
      ],
      blockedPermissions: ["android.permission.RECORD_AUDIO"],
    },
    plugins: [
      [
        "expo-build-properties",
        {
          android: {
            // The SDK 58 template turns R8 on for release builds. R8 strips Room's generated
            // WorkDatabase_Impl (WorkManager, used by Firebase/expo-notifications) and the app
            // crashes at launch; Razorpay and other reflection-based SDKs need keep rules too.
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
        {
          image: "./assets/splash-native.png",
          imageWidth: 288,
          resizeMode: "contain",
          backgroundColor: "#141212",
        },
      ],
      [
        "react-native-maps",
        { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY },
      ],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "SwaadExpress Restaurant uses your location to set your outlet on the map.",
        },
      ],
      [
        "expo-image-picker",
        { photosPermission: "Allow SwaadExpress Restaurant to choose photos for your menu and documents.", cameraPermission: "Allow SwaadExpress Restaurant to take photos of your menu and documents." },
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/notification-icon.png",
          color: "#8C6914",
          defaultChannel: "default",
          sounds: ["./assets/sounds/restaurant_order_ring.wav"],
        },
      ],
      // Ringing new-order alerts while the app is closed (modules/order-alert).
      ["./modules/order-alert/app.plugin.js", { scheme: "swaadexpress-restaurant", sound: "restaurant_order_ring" }],
      "@react-native-community/datetimepicker",
      ["expo-audio", { microphonePermission: false, enableBackgroundPlayback: false }],
      "expo-video",
    ],
    extra: {
      eas: { projectId: "508e3641-8fd9-4656-8633-2647331bd16d" },
    },
    experiments: {
      typedRoutes: false,
    },
  },
};
