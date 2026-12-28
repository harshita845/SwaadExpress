// Google Play, "Prominent disclosure and consent": the rider agrees to the location text inside the app
// before Android asks and before any location is used (components/feed/LocationConsentDialog.js).
// Forgotten on logout, so the next rider on this phone is asked too.
import { KEYS, store } from "../storage";

export const hasLocationConsent = async () => Boolean((await store.get(KEYS.locationConsent, null))?.agreedAt);

export const saveLocationConsent = () => store.set(KEYS.locationConsent, { agreedAt: new Date().toISOString() });
