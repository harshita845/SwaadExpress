import { useEffect, useState } from "react"
import { userClient } from "@/services/api/axios.js"
import { makeApi } from "../shared/api"

export const publicApi = makeApi(userClient, "/grocery")
export const userApi = makeApi(userClient, "/grocery/user")

const KEY = "grocery_settings"
let request = null
let known = null
try { known = JSON.parse(localStorage.getItem(KEY)) } catch { /* nothing saved yet */ }

/** Public grocery settings, asked once per visit. The last answer is used until then. */
export function loadSettings() {
  request ??= publicApi.get("/settings").then((settings) => {
    known = settings
    try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* private window */ }
    return settings
  }).catch(() => { request = null; return known })
  return request
}

export function useGrocerySettings() {
  const [settings, setSettings] = useState(known)
  useEffect(() => {
    let alive = true
    loadSettings().then((value) => { if (alive) setSettings(value) })
    return () => { alive = false }
  }, [])
  return settings
}
