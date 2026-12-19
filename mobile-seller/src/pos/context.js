// Grocery/pos/context.js: what every counter page needs, { api, base, shop, can }.
import { createContext, useContext } from "react";

export const PosContext = createContext(null);
export const usePos = () => useContext(PosContext);

export const MODES = { cash: "Cash", upi: "UPI", card: "Card", credit: "Credit" };
export const modeOptions = Object.entries(MODES).filter(([key]) => key !== "credit");
export const sizeName = (item) => [item.name, item.variantName].filter(Boolean).join(", ");
