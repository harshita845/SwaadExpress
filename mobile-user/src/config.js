// Public client configuration, read from mobile-user/.env (EXPO_PUBLIC_*).
// Only client-side values belong here; backend secrets never ship in the app.
import Constants from "expo-constants";

function required(name, value) {
  if (!value) {
    throw new Error(`${name} is not set. Add it to mobile-user/.env`);
  }
  return value.replace(/\/+$/, "");
}

// In development the backend usually runs on the same computer as the Expo dev server, and that
// computer's Wi-Fi address changes with the network: an address saved in .env then makes every
// request time out (and the zone lookup reports "coming soon in your city"). So when .env points
// at a local-network address and the app was loaded from one, use the dev server's current
// address instead. Release builds, and .env URLs on the internet, are used as written.
const PRIVATE_HOST = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

function devServerHost() {
  if (!__DEV__) return null;
  const hostUri = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || "";
  const host = hostUri.split(":")[0];
  return PRIVATE_HOST.test(host) ? host : null;
}

function withDevServerHost(url) {
  const devHost = devServerHost();
  if (!devHost) return url;
  return url.replace(/^(https?:\/\/)([^/:]+)/i, (match, scheme, host) =>
    PRIVATE_HOST.test(host) || host === "localhost" ? `${scheme}${devHost}` : match,
  );
}

export const API_BASE_URL = withDevServerHost(
  required("EXPO_PUBLIC_API_BASE_URL", process.env.EXPO_PUBLIC_API_BASE_URL),
);

export const SOCKET_URL = withDevServerHost(required("EXPO_PUBLIC_SOCKET_URL", process.env.EXPO_PUBLIC_SOCKET_URL));

export const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "";

// Host that serves relative upload paths such as "/uploads/x.jpg".
export const ASSET_ORIGIN = API_BASE_URL.replace(/\/api(\/v\d+)?$/i, "");

export const REQUEST_TIMEOUT_MS = 30000;
export const UPLOAD_TIMEOUT_MS = 300000;
