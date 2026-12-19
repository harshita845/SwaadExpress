// The web's localStorage, split: SecureStore for tokens, AsyncStorage for the rest.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

export const secure = {
  async get(key) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    if (value === null || value === undefined || value === "") {
      await SecureStore.deleteItemAsync(key).catch(() => {});
      return;
    }
    await SecureStore.setItemAsync(key, String(value));
  },
  async remove(key) {
    await SecureStore.deleteItemAsync(key).catch(() => {});
  },
};

/** JSON values. A failed read gives the fallback; a failed write is ignored (it is a cache). */
export const store = {
  async get(key, fallback = null) {
    try {
      const raw = await AsyncStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  async set(key, value) {
    try {
      if (value === undefined || value === null) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage full or unavailable
    }
  },
  async remove(key) {
    await AsyncStorage.removeItem(key).catch(() => {});
  },
};

/** The web's module auth keys (Food/utils/auth.js, module "seller"). */
export const KEYS = {
  accessToken: "seller_accessToken",
  refreshToken: "seller_refreshToken",
  pushToken: "seller_pushToken",
};
