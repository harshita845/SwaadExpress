// Port of Frontend/src/services/publicConfig.js: the Google Maps key comes from the backend's
// GET /public-config (managed in Admin > Environment Managements), as on the web. It is cached so
// later launches have it at once, and refreshed in the background. A key set in mobile-user/.env
// (EXPO_PUBLIC_GOOGLE_MAPS_API_KEY) still wins, as a local override.
import { useEffect, useState } from "react";
import { getPublicConfig } from "../api/content";
import { GOOGLE_MAPS_API_KEY as ENV_GOOGLE_MAPS_API_KEY } from "../config";
import { store } from "../storage";

const STORAGE_KEY = "settings/public-config-v2";

const normalize = (data) => ({
  googleMapsApiKey: typeof data?.googleMapsApiKey === "string" ? data.googleMapsApiKey.trim() : "",
});

let current = normalize(null);
let loadPromise = null;
const listeners = new Set();

function update(next) {
  current = next;
  listeners.forEach((listener) => listener());
}

/** Loads the config once (call again after a failure to retry). Started from the root layout. */
export function loadPublicConfig() {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const cached = await store.get(STORAGE_KEY);
      if (cached && !current.googleMapsApiKey) update(normalize(cached));
    } catch {
      // no cache yet
    }
    try {
      const next = normalize(await getPublicConfig());
      update(next);
      store.set(STORAGE_KEY, next);
    } catch {
      loadPromise = null;
    }
    return current;
  })();
  return loadPromise;
}

/** The Google Maps key for API calls (geocoding, directions); empty until the config loads. */
export function getGoogleMapsApiKey() {
  return ENV_GOOGLE_MAPS_API_KEY || current.googleMapsApiKey;
}

/** The Google Maps key, re-rendering when it arrives (the web shows "Loading map configuration..."). */
export function useGoogleMapsApiKey() {
  const [key, setKey] = useState(getGoogleMapsApiKey);
  useEffect(() => {
    const listener = () => setKey(getGoogleMapsApiKey());
    listeners.add(listener);
    listener();
    loadPublicConfig();
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return key;
}
