import { createContext, useContext } from "react"

/**
 * What every counter page needs: { api, base, shop, can }. The seller panel and the admin give
 * their own, so the pages do not know who opened them.
 */
export const PosContext = createContext(null)
export const usePos = () => useContext(PosContext)

export const MODES = { cash: "Cash", upi: "UPI", card: "Card", credit: "Credit" }
export const modeOptions = Object.entries(MODES).filter(([key]) => key !== "credit")
export const sizeName = (item) => [item.name, item.variantName].filter(Boolean).join(", ")
