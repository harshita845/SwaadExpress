// Seller/session.jsx: who is signed in, what they may do, and the live connection to the shop.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { io } from "socket.io-client";
import { clearTokens, getAccessToken, getRefreshToken, loadTokens, onSessionEnded, setTokens } from "./api/client";
import { sellerApi } from "./api/seller";
import { SOCKET_URL } from "./config";
import { refresh } from "./lib/events";
import { onTokenChange, registerPush, unregisterPush } from "./lib/push";
import { releaseRing } from "./lib/ring";
import { toast } from "./ui/Toast";

const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);

const OUT = { status: "out", seller: null, role: "", permissions: [], staff: null };
const OWNER = "SELLER";
/** Live messages shown as a toast. New orders have their own window. */
const MESSAGES = ["grocery_order_update", "grocery_product", "grocery_ticket", "grocery_account", "grocery_withdrawal"];

export function SessionProvider({ children }) {
  // "start": the saved tokens are still being read from the phone's secure storage.
  const [session, setSession] = useState({ ...OUT, status: "start" });
  const [problem, setProblem] = useState("");
  const { status } = session;
  const signedIn = status === "in";

  useEffect(() => {
    loadTokens().then(({ accessToken }) => setSession({ ...OUT, status: accessToken ? "loading" : "out" }));
  }, []);

  const reload = useCallback(async () => {
    setProblem("");
    try {
      setSession({ ...(await sellerApi.get("/me")), status: "in" });
    } catch (err) {
      // A lost connection is no reason to sign anybody out; a refused token is.
      if (err.response?.status === 401) {
        await clearTokens();
        setSession(OUT);
      } else setProblem(err.message);
    }
  }, []);
  useEffect(() => {
    // Loads the shop once the saved token is read; the web does the same on its first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (status === "loading") reload();
  }, [status, reload]);

  /** Takes the answer of login, registration and password change. */
  const signIn = useCallback(async (data) => {
    await setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setSession({ status: "in", seller: data.seller, role: data.role, permissions: data.permissions, staff: data.staff });
  }, []);
  const signOut = useCallback(async () => {
    try {
      await unregisterPush();
    } catch {
      toast.error("Connect to the internet to log out"); // orders would go on ringing on this phone
      return;
    }
    releaseRing();
    await sellerApi.post("/auth/logout", { refreshToken: getRefreshToken() }).catch(() => {});
    await clearTokens();
    setSession(OUT);
  }, []);
  /** The account was deleted: its login and push entry are already gone on the server. */
  const endSession = useCallback(async () => {
    releaseRing();
    await clearTokens();
    setSession(OUT);
  }, []);
  const setSeller = useCallback((seller) => setSession((s) => ({ ...s, seller })), []);

  useEffect(() => {
    onSessionEnded(() => {
      releaseRing();
      setSession((s) => {
        if (s.status !== "out") toast.error("Please log in again");
        return OUT;
      });
    });
    return () => onSessionEnded(null);
  }, []);

  useEffect(() => {
    if (!signedIn) return undefined;
    registerPush();
    const offToken = onTokenChange();
    // Read again on every connection: the token may have been renewed in the meantime.
    const socket = io(SOCKET_URL, { auth: (give) => give({ token: `Bearer ${getAccessToken()}` }), transports: ["websocket", "polling"], reconnectionDelayMax: 5000 });
    socket.on("connect", refresh); // also catches up after a lost connection
    socket.on("grocery_new_order", refresh);
    for (const event of MESSAGES) {
      socket.on(event, ({ title, body } = {}) => {
        if (title) toast.info(title, { description: body });
        refresh();
        if (event === "grocery_account") reload();
      });
    }
    // Back from the background: connect again at once instead of waiting for the next try.
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && !socket.connected) socket.connect();
    });
    return () => {
      sub.remove();
      offToken();
      socket.disconnect();
    };
  }, [signedIn, reload]);

  const value = useMemo(() => {
    const can = (permission) => session.permissions.includes(permission);
    return { ...session, problem, isOwner: session.role === OWNER, isApproved: session.seller?.status === "approved", can, signIn, signOut, endSession, setSeller, reload };
  }, [session, problem, signIn, signOut, endSession, setSeller, reload]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
