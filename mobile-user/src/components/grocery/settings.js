// Public grocery settings, asked once per app run; the last answer is used until it arrives.
// Food screens read this too: while grocery is switched off they show nothing of it.
import { useEffect, useState } from "react";
import { groceryPublic } from "../../api/grocery";
import { store } from "../../storage";

const KEY = "grocery_settings";
let known = null;
let request = null;
const listeners = new Set();

const saved = store.get(KEY).then((value) => {
  if (value && !known) {
    known = value;
    listeners.forEach((fn) => fn(known));
  }
});

export function loadGrocerySettings() {
  request ??= groceryPublic
    .get("/settings")
    .then((settings) => {
      known = settings;
      store.set(KEY, settings);
      listeners.forEach((fn) => fn(known));
      return settings;
    })
    .catch(async () => {
      request = null;
      await saved;
      return known;
    });
  return request;
}

export function useGrocerySettings() {
  const [settings, setSettings] = useState(known);
  useEffect(() => {
    let alive = true;
    listeners.add(setSettings);
    loadGrocerySettings().then((value) => {
      if (alive) setSettings(value);
    });
    return () => {
      alive = false;
      listeners.delete(setSettings);
    };
  }, []);
  return settings;
}
