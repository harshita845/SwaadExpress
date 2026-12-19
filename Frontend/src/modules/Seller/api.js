import { sellerClient } from "@/services/api/axios.js"
import { makeApi } from "../Grocery/shared/api"

export const sellerApi = makeApi(sellerClient, "/grocery/seller")
export const counterApi = makeApi(sellerClient, "/grocery/seller/pos")

export const BASE = "/seller"
/** Fired when something changed on the server, so open pages load again. */
export const SELLER_EVENT = "sellerDataChanged"
export const refresh = () => window.dispatchEvent(new Event(SELLER_EVENT))
