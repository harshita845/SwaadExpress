// The buttons of the ringing card (modules/order-alert) open <app>://order-alert?action=... On Android:
// - The card often starts an app that the phone had stopped in the background. React Native then drops the
//   link ("onNewIntent while context is not ready") and the router would open the home page, so the order
//   would have to be accepted a second time in the app. expo-linking still has that link.
// - After a start by the card, Android gives the same link again whenever it restarts the stopped app, also
//   from its icon. It counts once, or the old button would be pressed again.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearInitialURL, getLinkingURL } from "expo-linking";

const USED_LINK = "order_alert_used_link";

export async function redirectSystemPath({ path, initial }) {
  if (!initial) return path;
  try {
    const link = getLinkingURL();
    clearInitialURL();
    if (!link?.includes("://order-alert")) return path;
    if (link !== path) return link; // the dropped one
    if ((await AsyncStorage.getItem(USED_LINK)) === link) return "/";
    await AsyncStorage.setItem(USED_LINK, link);
    return link;
  } catch {
    return path;
  }
}
