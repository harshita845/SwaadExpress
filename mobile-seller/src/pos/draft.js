// Grocery/pos/draft.js. The unfinished bill is kept on the phone (AsyncStorage instead of
// localStorage), so closing the app or another screen does not lose it.
import { uuid } from "../lib/uuid";
import { store } from "../storage";

export const TILL_KEY = (shopId) => `grocery_till_${shopId}`;
export const newBill = (changes) => ({ clientId: uuid(), lines: [], customer: null, customerName: "", customerPhone: "", billDiscount: "", note: "", exchange: null, ...changes });
export async function readDraft(key) {
  const saved = await store.get(key);
  if (Array.isArray(saved?.lines)) return { ...newBill(), ...saved };
  return newBill();
}
export const saveDraft = (key, draft) => store.set(key, draft);
