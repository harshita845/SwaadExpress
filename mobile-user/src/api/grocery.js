// Grocery endpoints (Backend/src/modules/quickCommerce). Same calls as the web's
// Frontend/src/modules/Grocery/user/api.js: every call resolves to the `data` of the reply.
import { api } from "./client";
import { postMultipart, toUploadFile } from "./upload";

function makeApi(base) {
  const unwrap = (body) => body?.data;
  return {
    get: (path, params) => {
      const clean = Object.fromEntries(
        Object.entries(params || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined),
      );
      return api.get(`${base}${path}`, { params: clean }).then(unwrap);
    },
    post: (path, body) => api.post(`${base}${path}`, body).then(unwrap),
    put: (path, body) => api.put(`${base}${path}`, body).then(unwrap),
    del: (path) => api.delete(`${base}${path}`).then(unwrap),
  };
}

/** Browsing: no login needed. */
export const groceryPublic = makeApi("/grocery");
/** Cart, checkout, orders, wishlist, reviews and help: logged-in customer. */
export const groceryUser = makeApi("/grocery/user");

/** Uploads one photo (image-picker asset) and gives back its address. */
export async function uploadGroceryPhoto(asset) {
  const res = await postMultipart("/uploads/image", { file: toUploadFile(asset), folder: "grocery/customers" });
  const url = res?.data?.url;
  if (!url) throw new Error("The file could not be uploaded");
  return url;
}
