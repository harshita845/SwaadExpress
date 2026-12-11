/**
 * Google Maps compatibility layer.
 *
 * Google keys created after March 2025 cannot use the legacy Directions / Places services
 * (google.maps.DirectionsService, places.Autocomplete, places.AutocompleteService,
 * places.PlacesService): they answer REQUEST_DENIED. The pages here were written against those
 * classes, so this module swaps them for same-shaped classes built on the current APIs
 * (google.maps.routes.Route.computeRoutes, places.AutocompleteSuggestion, places.Place).
 * Each one falls back to the original legacy class when the new API is unavailable, so the
 * site works with old and new keys alike.
 *
 * Call installMapsCompat() (idempotent) once the Maps script is loaded, or construct through
 * mapsClass("places.Autocomplete"), which installs first. It also installs itself on a timer.
 */

const INSTALLED = "__swaadMapsCompat";
const PLACE_FIELDS = ["id", "displayName", "formattedAddress", "location", "viewport", "addressComponents", "types"];

const g = () => (typeof window !== "undefined" ? window.google : undefined);

// ---------------------------------------------------------------- results in legacy shapes

function toLegacyPlace(place) {
  if (!place) return null;
  const maps = g().maps;
  const loc = place.location;
  const location = loc ? new maps.LatLng(typeof loc.lat === "function" ? loc.lat() : loc.lat, typeof loc.lng === "function" ? loc.lng() : loc.lng) : null;
  const components = (place.addressComponents || []).map((c) => ({
    long_name: c.longText ?? c.long_name ?? "",
    short_name: c.shortText ?? c.short_name ?? "",
    types: c.types || [],
  }));
  return {
    place_id: place.id,
    name: place.displayName || place.formattedAddress || "",
    formatted_address: place.formattedAddress || "",
    address_components: components,
    types: place.types || [],
    geometry: location ? { location, viewport: place.viewport || undefined } : undefined,
  };
}

function toLegacyPrediction(s) {
  const p = s?.placePrediction;
  if (!p) return null;
  return {
    description: p.text?.text || "",
    place_id: p.placeId,
    types: p.types || [],
    terms: [],
    matched_substrings: [],
    structured_formatting: {
      main_text: p.mainText?.text || p.text?.text || "",
      secondary_text: p.secondaryText?.text || "",
      main_text_matched_substrings: [],
    },
    __prediction: p,
  };
}

function formatKm(meters) {
  const m = Number(meters) || 0;
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.round(s / 60);
  if (mins < 60) return `${Math.max(1, mins)} min${mins === 1 ? "" : "s"}`;
  const h = Math.floor(mins / 60);
  const rest = mins % 60;
  return `${h} hour${h === 1 ? "" : "s"}${rest ? ` ${rest} min${rest === 1 ? "" : "s"}` : ""}`;
}

/** Google's encoded polyline format (same as Directions overview_polyline). */
function encodePolyline(points) {
  let out = "";
  let prevLat = 0;
  let prevLng = 0;
  const enc = (v) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = "";
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return s + String.fromCharCode(n + 63);
  };
  for (const p of points) {
    const lat = Math.round(p.lat() * 1e5);
    const lng = Math.round(p.lng() * 1e5);
    out += enc(lat - prevLat) + enc(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return out;
}

function latLngOf(v) {
  const maps = g().maps;
  if (!v) return null;
  if (v instanceof maps.LatLng) return v;
  const lat = typeof v.lat === "function" ? v.lat() : v.lat;
  const lng = typeof v.lng === "function" ? v.lng() : v.lng;
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? new maps.LatLng(Number(lat), Number(lng)) : null;
}

function routeToDirectionsResult(route, request) {
  const maps = g().maps;
  const path = (route.path || []).map(latLngOf).filter(Boolean);
  const bounds = new maps.LatLngBounds();
  path.forEach((p) => bounds.extend(p));
  const meters = route.distanceMeters ?? 0;
  const seconds = route.durationMillis != null ? route.durationMillis / 1000 : 0;
  const leg = {
    distance: { text: formatKm(meters), value: meters },
    duration: { text: formatDuration(seconds), value: Math.round(seconds) },
    start_location: path[0] || latLngOf(request.origin),
    end_location: path[path.length - 1] || latLngOf(request.destination),
    steps: [],
  };
  return {
    request,
    geocoded_waypoints: [],
    routes: [
      {
        bounds,
        legs: [leg],
        overview_path: path,
        overview_polyline: encodePolyline(path),
        summary: "",
        warnings: [],
        waypoint_order: [],
        copyrights: "Map data ©Google",
      },
    ],
  };
}

// ---------------------------------------------------------------- the replacement classes

function buildClasses(legacy) {
  const maps = g().maps;
  const places = maps.places;

  class DirectionsService {
    route(request, callback) {
      const run = async () => {
        try {
          const { Route } = await maps.importLibrary("routes");
          if (!Route?.computeRoutes) throw new Error("Route.computeRoutes unavailable");
          const mode = String(request.travelMode || "DRIVING").toUpperCase();
          const { routes } = await Route.computeRoutes({
            origin: request.origin,
            destination: request.destination,
            travelMode: ["DRIVING", "WALKING", "BICYCLING", "TRANSIT", "TWO_WHEELER"].includes(mode) ? mode : "DRIVING",
            fields: ["path", "distanceMeters", "durationMillis"],
          });
          if (!routes?.length) return { result: null, status: "ZERO_RESULTS" };
          return { result: routeToDirectionsResult(routes[0], request), status: "OK" };
        } catch (err) {
          if (!legacy.DirectionsService) return { result: null, status: "REQUEST_DENIED" };
          return new Promise((resolve) => {
            new legacy.DirectionsService().route(request, (result, status) => resolve({ result, status }));
          });
        }
      };
      return run().then(({ result, status }) => {
        if (typeof callback === "function") {
          callback(result, status);
          return result;
        }
        if (status !== "OK") throw Object.assign(new Error(`DIRECTIONS_ROUTE: ${status}`), { code: status });
        return result;
      });
    }
  }

  async function fetchSuggestions(input, { country, sessionToken, bounds } = {}) {
    const request = { input };
    if (sessionToken) request.sessionToken = sessionToken;
    const regions = [].concat(country || []).filter(Boolean).map((c) => String(c).toLowerCase());
    if (regions.length) request.includedRegionCodes = regions;
    if (bounds) request.locationBias = bounds;
    const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
    return (suggestions || []).map(toLegacyPrediction).filter(Boolean);
  }

  async function fetchPlace(placeId, prediction) {
    const place = prediction?.toPlace ? prediction.toPlace() : new places.Place({ id: placeId });
    await place.fetchFields({ fields: PLACE_FIELDS });
    return toLegacyPlace(place);
  }

  class AutocompleteService {
    getPlacePredictions(request = {}, callback) {
      const country = request.componentRestrictions?.country;
      const run = async () => {
        try {
          const predictions = await fetchSuggestions(request.input || "", { country, bounds: request.bounds || request.locationBias });
          return { predictions, status: predictions.length ? "OK" : "ZERO_RESULTS" };
        } catch {
          if (!legacy.AutocompleteService) return { predictions: [], status: "REQUEST_DENIED" };
          return new Promise((resolve) =>
            new legacy.AutocompleteService().getPlacePredictions(request, (predictions, status) =>
              resolve({ predictions: predictions || [], status }),
            ),
          );
        }
      };
      return run().then(({ predictions, status }) => {
        if (typeof callback === "function") callback(status === "OK" ? predictions : null, status);
        return { predictions };
      });
    }
  }

  class PlacesService {
    constructor(attrContainer) {
      this._attr = attrContainer;
    }

    getDetails(request = {}, callback) {
      const run = async () => {
        try {
          const place = await fetchPlace(request.placeId);
          return { place, status: place ? "OK" : "NOT_FOUND" };
        } catch {
          if (!legacy.PlacesService) return { place: null, status: "REQUEST_DENIED" };
          return new Promise((resolve) =>
            new legacy.PlacesService(this._attr || document.createElement("div")).getDetails(request, (place, status) =>
              resolve({ place, status }),
            ),
          );
        }
      };
      return run().then(({ place, status }) => {
        if (typeof callback === "function") callback(place, status);
        return place;
      });
    }
  }

  /** places.Autocomplete look-alike: a suggestion list under the input, then "place_changed". */
  class Autocomplete extends maps.MVCObject {
    constructor(input, options = {}) {
      super();
      this._input = input;
      this._options = { ...options };
      this._place = null;
      this._items = [];
      this._active = -1;
      this._timer = null;
      this._seq = 0;
      this._token = places.AutocompleteSessionToken ? new places.AutocompleteSessionToken() : undefined;
      this._list = document.createElement("div");
      this._list.className = "pac-container pac-logo swaad-pac";
      Object.assign(this._list.style, {
        position: "fixed",
        zIndex: "100000",
        background: "#fff",
        borderRadius: "10px",
        boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
        overflow: "hidden",
        display: "none",
        fontFamily: "inherit",
      });
      document.body.appendChild(this._list);
      this._onInput = () => this._schedule();
      this._onKey = (e) => this._key(e);
      this._onBlur = () => setTimeout(() => this._hide(), 180);
      this._onFocus = () => {
        if (this._items.length) this._show();
      };
      input.addEventListener("input", this._onInput);
      input.addEventListener("keydown", this._onKey);
      input.addEventListener("blur", this._onBlur);
      input.addEventListener("focus", this._onFocus);
      input.setAttribute("autocomplete", "off");
    }

    getPlace() {
      return this._place;
    }

    setOptions(options = {}) {
      Object.assign(this._options, options);
    }

    setComponentRestrictions(restrictions) {
      this._options.componentRestrictions = restrictions;
    }

    setBounds(bounds) {
      this._options.bounds = bounds;
    }

    getBounds() {
      return this._options.bounds;
    }

    setFields(fields) {
      this._options.fields = fields;
    }

    setTypes(types) {
      this._options.types = types;
    }

    _schedule() {
      clearTimeout(this._timer);
      const text = this._input.value.trim();
      if (text.length < 2) {
        this._items = [];
        this._hide();
        return;
      }
      this._timer = setTimeout(() => this._search(text), 220);
    }

    async _search(text) {
      const seq = ++this._seq;
      let items = [];
      try {
        items = await fetchSuggestions(text, {
          country: this._options.componentRestrictions?.country,
          sessionToken: this._token,
          bounds: this._options.bounds,
        });
      } catch {
        if (legacy.AutocompleteService) {
          items = await new Promise((resolve) =>
            new legacy.AutocompleteService().getPlacePredictions(
              { input: text, componentRestrictions: this._options.componentRestrictions },
              (p) => resolve(p || []),
            ),
          );
        }
      }
      if (seq !== this._seq) return;
      this._items = items.slice(0, 6);
      this._active = -1;
      this._render();
    }

    _render() {
      const list = this._list;
      list.innerHTML = "";
      if (!this._items.length) return this._hide();
      this._items.forEach((item, i) => {
        const row = document.createElement("div");
        row.className = "pac-item";
        Object.assign(row.style, {
          padding: "10px 14px",
          cursor: "pointer",
          fontSize: "14px",
          lineHeight: "1.35",
          borderTop: i ? "1px solid #f1ece0" : "none",
          background: i === this._active ? "#FAF8F3" : "#fff",
        });
        const main = document.createElement("div");
        main.textContent = item.structured_formatting?.main_text || item.description;
        main.style.fontWeight = "600";
        main.style.color = "#111827";
        const sub = document.createElement("div");
        sub.textContent = item.structured_formatting?.secondary_text || "";
        sub.style.color = "#6B7280";
        sub.style.fontSize = "12px";
        row.appendChild(main);
        row.appendChild(sub);
        row.addEventListener("mousedown", (e) => {
          e.preventDefault();
          this._choose(i);
        });
        list.appendChild(row);
      });
      this._show();
    }

    _show() {
      const r = this._input.getBoundingClientRect();
      Object.assign(this._list.style, {
        left: `${r.left}px`,
        top: `${r.bottom + 4}px`,
        width: `${Math.max(r.width, 240)}px`,
        display: "block",
      });
    }

    _hide() {
      this._list.style.display = "none";
    }

    _key(e) {
      if (this._list.style.display === "none" || !this._items.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = this._items.length;
        this._active = (this._active + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
        this._render();
      } else if (e.key === "Enter") {
        e.preventDefault();
        this._choose(this._active >= 0 ? this._active : 0);
      } else if (e.key === "Escape") {
        this._hide();
      }
    }

    async _choose(index) {
      const item = this._items[index];
      if (!item) return;
      this._hide();
      let place = null;
      try {
        place = await fetchPlace(item.place_id, item.__prediction);
      } catch {
        if (legacy.PlacesService) {
          place = await new Promise((resolve) =>
            new legacy.PlacesService(document.createElement("div")).getDetails(
              { placeId: item.place_id, fields: ["geometry", "formatted_address", "address_components", "name", "place_id"] },
              (p) => resolve(p || null),
            ),
          );
        }
      }
      if (!place) place = { name: item.description, formatted_address: item.description, place_id: item.place_id };
      this._place = place;
      this._input.value = place.formatted_address || item.description;
      // A new session for the next search (billing: one session per selection).
      this._token = places.AutocompleteSessionToken ? new places.AutocompleteSessionToken() : undefined;
      maps.event.trigger(this, "place_changed");
    }
  }

  return { DirectionsService, AutocompleteService, PlacesService, Autocomplete };
}

// ---------------------------------------------------------------- install

/** Replace the legacy classes on window.google.maps (once per namespace). Safe to call anytime. */
export function installMapsCompat() {
  const maps = g()?.maps;
  if (!maps?.MVCObject) return false;
  const state = (maps[INSTALLED] = maps[INSTALLED] || { core: false, places: false, legacy: {} });
  const legacy = state.legacy;
  if (!state.core && maps.LatLng) {
    legacy.DirectionsService = maps.DirectionsService;
    state.core = true;
    try {
      maps.DirectionsService = buildClasses(legacy).DirectionsService;
    } catch {
      // keep the original
    }
  }
  if (!state.places && maps.places?.AutocompleteSuggestion) {
    legacy.Autocomplete = maps.places.Autocomplete;
    legacy.AutocompleteService = maps.places.AutocompleteService;
    legacy.PlacesService = maps.places.PlacesService;
    state.places = true;
    try {
      const classes = buildClasses(legacy);
      maps.places.Autocomplete = classes.Autocomplete;
      maps.places.AutocompleteService = classes.AutocompleteService;
      maps.places.PlacesService = classes.PlacesService;
    } catch {
      // keep the originals
    }
  }
  return true;
}

/** e.g. new (mapsClass("places.Autocomplete"))(input, options) */
export function mapsClass(path) {
  installMapsCompat();
  return String(path)
    .split(".")
    .reduce((obj, key) => (obj ? obj[key] : undefined), g()?.maps);
}

// Self-install shortly after the Maps script (any loader) has run.
if (typeof window !== "undefined") {
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    const maps = window.google?.maps;
    if (maps) installMapsCompat();
    const st = maps?.[INSTALLED];
    if ((st?.core && st?.places) || tries > 2400) clearInterval(timer);
  }, 250);
}
