// Port of Frontend/src/services/publicConfig.js: the web reads the Google Maps key at runtime from
// the backend's GET /public-config (managed in Admin > Environment), so address search and
// geocoding work without a key baked into the build. A key in mobile-restaurant/.env
// (EXPO_PUBLIC_GOOGLE_MAPS_API_KEY) still wins; it is also the one the native map SDK needs at
// build time (app.config.js androidGoogleMapsApiKey).
import { getPublicConfig } from "../api/content";
import { GOOGLE_MAPS_API_KEY as ENV_GOOGLE_MAPS_API_KEY } from "../config";
import { store } from "../storage";

const STORAGE_KEY = "settings/public-config";

const normalize = (data) => ({
  googleMapsApiKey: typeof data?.googleMapsApiKey === "string" ? data.googleMapsApiKey.trim() : "",
});

let current = normalize(null);
let loadPromise = null;

/** Loads the config once per launch (a failed load is retried on the next call). */
export function loadPublicConfig() {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const cached = await store.get(STORAGE_KEY);
      if (cached && !current.googleMapsApiKey) current = normalize(cached);
    } catch {
      // no cache yet
    }
    try {
      current = normalize(await getPublicConfig());
      store.set(STORAGE_KEY, current);
    } catch {
      loadPromise = null;
    }
    return current;
  })();
  return loadPromise;
}

/** The Maps key for Google web-service calls (Places, Geocoding); "" when none is configured. */
export async function getGoogleMapsApiKey() {
  if (ENV_GOOGLE_MAPS_API_KEY) return ENV_GOOGLE_MAPS_API_KEY;
  if (!current.googleMapsApiKey) await loadPublicConfig();
  return current.googleMapsApiKey;
}
