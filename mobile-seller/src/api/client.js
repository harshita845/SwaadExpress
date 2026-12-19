// The one HTTP client, like the web's sellerClient (Frontend/src/services/api/axios.js,
// createModuleClient("seller")): Bearer seller_accessToken, one refresh at a time on a 401 through
// /food/auth/refresh-token, and one error message format for the backend's {message} and {error}.
import axios, { create as createAxios } from "axios";
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from "../config";
import { KEYS, secure } from "../storage";

let accessToken = null;
let refreshToken = null;
let sessionEnded = null;

export async function loadTokens() {
  accessToken = await secure.get(KEYS.accessToken);
  refreshToken = await secure.get(KEYS.refreshToken);
  return { accessToken, refreshToken };
}

export async function setTokens(next) {
  if ("accessToken" in next) {
    accessToken = next.accessToken || null;
    await secure.set(KEYS.accessToken, accessToken);
  }
  if ("refreshToken" in next) {
    refreshToken = next.refreshToken || null;
    await secure.set(KEYS.refreshToken, refreshToken);
  }
}

export async function clearTokens() {
  accessToken = null;
  refreshToken = null;
  await secure.remove(KEYS.accessToken);
  await secure.remove(KEYS.refreshToken);
}

export const getAccessToken = () => accessToken;
export const getRefreshToken = () => refreshToken;

/** The session registers here: a refused refresh signs the seller out (web "authRefreshFailed"). */
export function onSessionEnded(handler) {
  sessionEnded = handler;
}

export class ApiError extends Error {
  constructor(message, { status, data, isNetworkError } = {}) {
    super(message);
    this.status = status;
    this.data = data;
    this.isNetworkError = Boolean(isNetworkError);
    // The web pages read err.response?.status (for example "not found" when scanning a code).
    this.response = status ? { status, data } : undefined;
  }
}

function toApiError(err) {
  if (err instanceof ApiError) return err;
  const res = err?.response;
  if (!res) {
    const timedOut = err?.code === "ECONNABORTED";
    return new ApiError(timedOut ? "Request timed out. Please try again." : "Unable to connect. Please check your internet connection.", { isNetworkError: true });
  }
  const body = res.data || {};
  const message =
    (typeof body.message === "string" && body.message) ||
    (typeof body.error === "string" && body.error) ||
    (res.status === 429 ? "Too many requests. Please try again later." : res.status >= 500 ? "Something went wrong. Please try again." : "Request failed");
  return new ApiError(message, { status: res.status, data: body });
}

const http = createAxios({ baseURL: API_BASE_URL, timeout: REQUEST_TIMEOUT_MS, headers: { "Content-Type": "application/json" } });

http.interceptors.request.use((config) => {
  if (typeof FormData !== "undefined" && config.data instanceof FormData) delete config.headers["Content-Type"];
  if (accessToken && !config.headers.Authorization) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing = null;
function refreshAccessToken() {
  if (!refreshToken) return Promise.reject(new ApiError("Session expired", { status: 401 }));
  if (!refreshing) {
    refreshing = axios
      .post(`${API_BASE_URL}/food/auth/refresh-token`, { refreshToken }, { timeout: 10000 })
      .then(async (res) => {
        const data = res.data?.data || res.data || {};
        if (!data.accessToken) throw new ApiError("Session expired", { status: 401 });
        await setTokens({ accessToken: data.accessToken, ...(data.refreshToken ? { refreshToken: data.refreshToken } : {}) });
        return data.accessToken;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

http.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err?.config;
    const status = err?.response?.status;
    if (status === 401 && original && !original._retry && !original.skipAuthRefresh && refreshToken) {
      original._retry = true;
      let token;
      try {
        token = await refreshAccessToken();
      } catch (refreshError) {
        // A lost connection is no reason to sign anybody out; a refused token is.
        if (refreshError?.response || refreshError?.status === 401) {
          await clearTokens();
          sessionEnded?.();
          throw new ApiError("Please log in again", { status: 401 });
        }
        throw toApiError(refreshError);
      }
      original.headers.Authorization = `Bearer ${token}`;
      return http(original).catch((e) => {
        throw toApiError(e);
      });
    }
    throw toApiError(err);
  },
);

export default http;
