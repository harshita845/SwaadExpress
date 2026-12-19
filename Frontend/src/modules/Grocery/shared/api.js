import { adminClient } from "@/services/api/axios.js"
import { uploadAPI } from "@food/api"

/** Calls that return the data itself; a failed call throws an Error whose message can be shown. */
export function makeApi(client, base) {
  const send = (method) => async (path, body, config = {}) => {
    const { data } = await client.request({ method, url: `${base}${path}`, data: body, ...config })
    return data.data
  }
  return {
    post: send("post"),
    put: send("put"),
    patch: send("patch"),
    del: send("delete"),
    get: async (path, params) => {
      const clean = Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined))
      const { data } = await client.get(`${base}${path}`, { params: clean })
      return data.data
    },
  }
}

export const adminApi = makeApi(adminClient, "/grocery/admin")

/** Uploads one picture or document and returns its address. */
export async function uploadFile(file, folder = "grocery") {
  const isImage = file.type.startsWith("image/")
  try {
    const res = await (isImage ? uploadAPI.uploadMedia : uploadAPI.uploadFile)(file, { folder })
    const url = res?.data?.data?.url
    if (!url) throw new Error("The file could not be uploaded")
    return url
  } catch (err) {
    throw new Error(err.userMessage || err.message || "The file could not be uploaded", { cause: err })
  }
}
