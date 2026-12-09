// Map provider for every MapView: Google Maps on Android, where the app's Maps key is set
// (app.config.js androidGoogleMapsApiKey). iPhone uses Apple Maps: Expo Go has no Google Maps for
// iOS and no iOS key is configured, so the Google provider would draw nothing there.
import { Platform } from "react-native";
import { PROVIDER_GOOGLE } from "react-native-maps";

export const MAP_PROVIDER = Platform.OS === "android" ? PROVIDER_GOOGLE : undefined;
