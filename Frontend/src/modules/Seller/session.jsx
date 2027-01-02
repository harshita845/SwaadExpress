import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import io from "socket.io-client"
import { toast } from "sonner"
import { clearModuleAuth, getModuleRefreshToken, getModuleToken, isModuleAuthenticated, setAuthData } from "@food/utils/auth"
import { resolveSocketOrigin } from "@food/utils/socketOrigin"
import { registerWebPushForCurrentModule } from "@food/utils/firebaseMessaging"
import { BASE, refresh, sellerApi } from "./api"

const SessionContext = createContext(null)
export const useSession = () => useContext(SessionContext)

const OUT = { status: "out", seller: null, role: "", permissions: [], staff: null }
const OWNER = "SELLER"
/** Live messages shown as a toast. New orders have their own window. */
const MESSAGES = ["grocery_order_update", "grocery_product", "grocery_ticket", "grocery_account", "grocery_withdrawal"]

/** Who is signed in, what they may do, and the live connection to the shop. */
export function SessionProvider({ children }) {
  const [session, setSession] = useState(() => (isModuleAuthenticated("seller") ? { ...OUT, status: "loading" } : OUT))
  const [problem, setProblem] = useState("")
  const pushToken = useRef("")
  const { status } = session
  const signedIn = status === "in"

  const reload = useCallback(async () => {
    setProblem("")
    try {
      setSession({ ...await sellerApi.get("/me"), status: "in" })
    } catch (err) {
      // A lost connection is no reason to sign anybody out; a refused token is.
      if (err.response?.status === 401) { clearModuleAuth("seller"); setSession(OUT) }
      else setProblem(err.message)
    }
  }, [])
  useEffect(() => { if (status === "loading") reload() }, [status, reload])

  /** Takes the answer of login, registration and password change. */
  const signIn = useCallback((data) => {
    setAuthData("seller", data.accessToken, { _id: data.seller._id, name: data.staff?.name || data.seller.ownerName, role: data.role }, data.refreshToken)
    setSession({ status: "in", seller: data.seller, role: data.role, permissions: data.permissions, staff: data.staff })
  }, [])
  const signOut = useCallback(async () => {
    try {
      if (pushToken.current) await sellerApi.del("/push-token", { token: pushToken.current, platform: "web" })
    } catch (err) {
      if (!err.response) { toast.error("Connect to the internet to log out"); return } // messages would keep coming here
    }
    await sellerApi.post("/auth/logout", { refreshToken: getModuleRefreshToken("seller") }).catch(() => {})
    clearModuleAuth("seller")
    setSession(OUT)
  }, [])
  /** The account was deleted: its login and push entry are already gone on the server. */
  const endSession = useCallback(() => { pushToken.current = null; clearModuleAuth("seller"); setSession(OUT) }, [])
  const setSeller = useCallback((seller) => setSession((s) => ({ ...s, seller })), [])

  useEffect(() => {
    const ended = (event) => {
      if (event.detail?.module !== "seller") return
      setSession((s) => { if (s.status !== "out") toast.error("Please log in again"); return OUT })
    }
    window.addEventListener("authRefreshFailed", ended)
    return () => window.removeEventListener("authRefreshFailed", ended)
  }, [])

  useEffect(() => {
    if (!signedIn) return undefined
    registerWebPushForCurrentModule(BASE).then((token) => { if (typeof token === "string") pushToken.current = token }).catch(() => {})
    const origin = resolveSocketOrigin()
    if (!origin) return undefined
    // Read again on every connection: the token may have been renewed in the meantime.
    const socket = io(origin, { auth: (give) => give({ token: `Bearer ${getModuleToken("seller")}` }), transports: ["websocket", "polling"], reconnectionDelayMax: 5000 })
    socket.on("connect", refresh) // also catches up after a lost connection
    socket.on("grocery_new_order", refresh)
    for (const event of MESSAGES) {
      socket.on(event, ({ title, body } = {}) => {
        if (title) toast.info(title, { description: body })
        refresh()
        if (event === "grocery_account") reload()
      })
    }
    return () => socket.disconnect()
  }, [signedIn, reload])

  const value = useMemo(() => {
    const can = (permission) => session.permissions.includes(permission)
    return { ...session, problem, isOwner: session.role === OWNER, isApproved: session.seller?.status === "approved", can, signIn, signOut, endSession, setSeller, reload }
  }, [session, problem, signIn, signOut, endSession, setSeller, reload])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

