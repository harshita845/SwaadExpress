/** The unfinished bill. It is kept on the device, so a reload or another page does not lose it. */
export const TILL_KEY = (shopId) => `grocery_till_${shopId}`
export const newBill = (changes) => ({ clientId: crypto.randomUUID(), lines: [], customer: null, customerName: "", customerPhone: "", billDiscount: "", note: "", exchange: null, ...changes })
export function readDraft(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved?.lines)) return { ...newBill(), ...saved }
  } catch { /* unreadable: start a new bill */ }
  return newBill()
}
export const saveDraft = (key, draft) => localStorage.setItem(key, JSON.stringify(draft))
