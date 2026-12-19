// Grocery rider jobs (/grocery/delivery) and the public grocery settings. Same riders as food:
// the server offers a grocery job only to an online, approved rider below the shared capacity.
// Every call returns the body's `data`.
import { api } from "./client";

const enc = (id) => encodeURIComponent(String(id));
const data = (p) => p.then((body) => body?.data);
const job = (kind, id) => `/grocery/delivery/jobs/${enc(kind)}/${enc(id)}`;

export const groceryApi = {
  settings: () => data(api.get("/grocery/settings")),
  available: () => data(api.get("/grocery/delivery/jobs/available")),
  active: () => data(api.get("/grocery/delivery/jobs/active")),
  history: (params) =>
    data(api.get("/grocery/delivery/jobs/history", { params })),
  earnings: (params) => data(api.get("/grocery/delivery/earnings", { params })),
  get: (kind, id) => data(api.get(job(kind, id))),
  // action: accept | pass | reached-pickup | reached-drop | picked-up | complete
  act: (kind, id, action, body = {}) =>
    data(api.post(`${job(kind, id)}/${action}`, body)),
};

export default groceryApi;
