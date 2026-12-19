// The web's makeApi (Grocery/shared/api.js): calls return the data itself; a failed call throws an
// Error whose message can be shown.
import http from "./client";
import { UPLOAD_TIMEOUT_MS } from "../config";

export function makeApi(base) {
  const send = (method) => async (path, body, config = {}) => {
    const { data } = await http.request({ method, url: `${base}${path}`, data: body, ...config });
    return data.data;
  };
  return {
    post: send("post"),
    put: send("put"),
    patch: send("patch"),
    del: send("delete"),
    get: async (path, params) => {
      const clean = Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined));
      const { data } = await http.get(`${base}${path}`, { params: clean });
      return data.data;
    },
  };
}

export const sellerApi = makeApi("/grocery/seller");
export const counterApi = makeApi("/grocery/seller/pos");

const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", gif: "image/gif", pdf: "application/pdf" };

/** A picker asset as a multipart file part. */
function asFile(asset) {
  const fromUri = asset.uri.split("?")[0].split("/").pop() || "";
  const name = asset.fileName || asset.name || fromUri || `upload-${Date.now()}.jpg`;
  const ext = (name.split(".").pop() || "").toLowerCase();
  const type = asset.mimeType && asset.mimeType.includes("/") ? asset.mimeType : TYPES[ext] || "image/jpeg";
  return { uri: asset.uri, name, type };
}

/** Uploads one picture or document (POST /uploads/image or /uploads/file) and returns its address. */
export async function uploadFile(asset, folder = "grocery") {
  const file = asFile(asset);
  const form = new FormData();
  form.append("file", file);
  if (folder) form.append("folder", folder);
  try {
    const { data } = await http.post(file.type.startsWith("image/") ? "/uploads/image" : "/uploads/file", form, { timeout: UPLOAD_TIMEOUT_MS });
    const url = data?.data?.url;
    if (!url) throw new Error("The file could not be uploaded");
    return url;
  } catch (err) {
    throw new Error(err.message || "The file could not be uploaded", { cause: err });
  }
}

/** Support phone from Admin > Business Settings (web useSupportContact), with the same fallback. */
const FALLBACK_PHONE = "7357190567";
let supportPhone = null;
export async function loadSupportPhone() {
  if (supportPhone) return supportPhone;
  try {
    const { data } = await http.get("/food/admin/business-settings/public", { skipAuthRefresh: true });
    const s = data?.data || {};
    supportPhone = s.supportPhone || (typeof s.phone === "object" ? s.phone?.number : s.phone) || FALLBACK_PHONE;
  } catch {
    return FALLBACK_PHONE;
  }
  return supportPhone;
}
/** "7357190567" -> "tel:+917357190567"; other formats are dialled as given. */
export const telHref = (phone) => {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  return /^\d{10}$/.test(digits) ? `tel:+91${digits}` : `tel:${digits}`;
};
export { FALLBACK_PHONE };
