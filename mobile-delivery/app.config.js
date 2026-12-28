const fs = require("fs");
const path = require("path");

const ANDROID_PACKAGE = "in.swaadexpres.delivery";

// Push needs a google-services.json that has an Android client for ANDROID_PACKAGE. A file made
// for another package fails the Gradle build, so it is only used when it matches; until then
// the app builds and runs without FCM push (same as mobile-user).
function matchingGoogleServicesFile() {
  const file = path.join(__dirname, "google-services.json");
  if (!fs.existsSync(file)) return undefined;
  try {
    const clients = JSON.parse(fs.readFileSync(file, "utf8")).client || [];
    const match = clients.some(
      (c) => c?.client_info?.android_client_info?.package_name === ANDROID_PACKAGE,
    );
    return match ? "./google-services.json" : undefined;
  } catch {
    return undefined;
  }
}

const googleServicesFile = matchingGoogleServicesFile();

module.exports = {
  expo: {
    name: "SwaadExpress Delivery",
    slug: "swaadexpress-delivery",
    owner: "harshita412",
    scheme: "swaadexpress-delivery",
    version: "1.0.9",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    android: {
      package: ANDROID_PACKAGE,
      versionCode: 10,
      adaptiveIcon: {
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundImage: "./assets/android-icon-background.png",
        backgroundColor: "#0B0B0B",
      },
      googleServicesFile,
      permissions: [
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_LOCATION",
        "android.permission.CAMERA",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.VIBRATE",
      ],
      // No background location: Google Play rejected the app over it. A shift runs in the foreground service that
      // starts when the rider goes online, and that works with "While using the app".
      blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.ACCESS_BACKGROUND_LOCATION"],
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
          backgroundColor: "#000000",
        },
      ],
      [
        "react-native-maps",
        { androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY },
      ],
      [
        "expo-location",
        {
          isAndroidBackgroundLocationEnabled: false,
          isAndroidForegroundServiceEnabled: true,
          androidForegroundServiceIcon: "./assets/notification-icon.png",
          locationWhenInUsePermission:
            "SwaadExpress Delivery uses your location to receive nearby orders and share live tracking while you are online.",
        },
      ],
      [
        "expo-image-picker",
        { photosPermission: "Allow SwaadExpress Delivery to choose photos for your documents.", cameraPermission: "Allow SwaadExpress Delivery to take your selfie and document photos." },
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/notification-icon.png",
          color: "#8C6914",
          defaultChannel: "default",
          sounds: ["./assets/sounds/delivery_alert.mp3"],
        },
      ],
      // Ringing new-order alerts while the app is closed (modules/order-alert).
      ["./modules/order-alert/app.plugin.js", { scheme: "swaadexpress-delivery", sound: "delivery_alert" }],
      "@react-native-community/datetimepicker",
      ["expo-audio", { microphonePermission: false, enableBackgroundPlayback: false }],
      "expo-video",
    ],
    experiments: {
      typedRoutes: false,
    },
    extra: {
      eas: {
        projectId: "a5205e1a-0b92-4e43-b0c2-6348b5c0c544",
      },
    },
  },
};
