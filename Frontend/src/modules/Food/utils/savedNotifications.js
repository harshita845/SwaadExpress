const KEY = "food_user_notifications";

// Older versions put two invented messages into this list ("Your order #12345 has been confirmed and is being
// prepared", "Get 50% off"). Real ones have ids like "order-1766900000000".
const INVENTED_IDS = new Set(["1", "2"]);

/** The order messages this browser has kept for the bell. */
export function readSavedNotifications() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved.filter((item) => item && !INVENTED_IDS.has(item.id)) : [];
  } catch {
    return [];
  }
}
