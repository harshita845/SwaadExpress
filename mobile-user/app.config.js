const fs = require("fs");
const path = require("path");

const ANDROID_PACKAGE = "in.swaadexpres.user";

// Push needs a google-services.json that has an Android client for ANDROID_PACKAGE. A file made
// for another package fails the Gradle build, so it is only used when it matches; until then
// the app builds and runs without FCM push.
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
    name: "SwaadExpress",
    slug: "swaadexpress-user",
    owner: "harshita412",
    scheme: "swaadexpress",
    version: "1.0.15",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    android: {
      package: ANDROID_PACKAGE,
      versionCode: 16,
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
        "android.permission.RECORD_AUDIO",
      ],
      blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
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
          backgroundColor: "#090909",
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
            "SwaadExpress uses your location to show restaurants and deliver to your address.",
        },
      ],
      [
        "expo-image-picker",
        { photosPermission: "Allow SwaadExpress to choose a profile photo.", cameraPermission: "Allow SwaadExpress to take a profile photo." },
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/notification-icon.png",
          color: "#8C6914",
          defaultChannel: "default",
          sounds: ["./assets/sounds/order_alert.mp3"],
        },
      ],
      [
        "expo-speech-recognition",
        { microphonePermission: "Allow SwaadExpress to use the microphone for voice search." },
      ],
      "@react-native-community/datetimepicker",
      ["expo-audio", { microphonePermission: false, enableBackgroundPlayback: false }],
      "expo-video",
    ],
    experiments: {
      typedRoutes: false,
    },
    extra: {
      eas: {
        projectId: "906e8f03-a2fb-445c-9590-ce6a8c3c0d7f",
      },
    },
  },
};
