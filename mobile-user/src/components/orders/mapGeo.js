// Geometry for the tracking map. The web used google.maps.geometry (decodePath,
// computeDistanceBetween) and DirectionsService; these are small local equivalents.
import { getGoogleMapsApiKey } from "../../lib/publicConfig";

// Google encoded polyline -> [{lat, lng}]
export function decodePolyline(encoded) {
  const points = [];
  if (!encoded || typeof encoded !== "string") return points;
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let b;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

export function normEncodedPolyline(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.points || value.encodedPath || "";
}

// Spherical distance in meters (same radius as google.maps.geometry.spherical).
export function distanceMeters(a, b) {
  const R = 6378137;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Flat distance in meters: exact enough within one city, and quick. */
export const metresBetween = (a, b) =>
  Math.hypot((b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 111320;

/**
 * Where a point lies along a road: the stretch it is nearest to (corner `index` to the next one)
 * and how far off the road it is.
 */
export function nearestOnPath(path, point) {
  const best = { index: 0, metres: Infinity };
  if (!path?.length || !point) return best;
  const shrink = Math.cos((point.lat * Math.PI) / 180);
  for (let i = 0; i < path.length - 1; i += 1) {
    const ax = (path[i].lng - point.lng) * shrink;
    const ay = path[i].lat - point.lat;
    const dx = (path[i + 1].lng - path[i].lng) * shrink;
    const dy = path[i + 1].lat - path[i].lat;
    const length = dx * dx + dy * dy;
    const along = length ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
    const metres = Math.hypot(ax + along * dx, ay + along * dy) * 111320;
    if (metres < best.metres) {
      best.index = i;
      best.metres = metres;
    }
  }
  return best;
}

/** The length of a road from where the rider is on it to its end. */
export function metresLeft(path, rider) {
  let metres = 0;
  let from = rider;
  for (let i = nearestOnPath(path, rider).index + 1; i < path.length; i += 1) {
    metres += metresBetween(from, path[i]);
    from = path[i];
  }
  return metres;
}

/** The rider's number of minutes, or Google's "12 mins" / "1 hour 5 mins", as minutes. */
export function toMinutes(eta) {
  if (typeof eta === "number") return Number.isFinite(eta) ? Math.max(0, Math.round(eta)) : null;
  const text = String(eta || "");
  const hours = Number(text.match(/(\d+)\s*h/)?.[1] || 0);
  const minutes = Number(text.match(/(\d+)\s*m/)?.[1] ?? (hours ? 0 : text.match(/\d+/)?.[0]));
  return Number.isFinite(minutes) ? hours * 60 + minutes : null;
}

export function calcHeading(lat1, lon1, lat2, lon2) {
  const l1 = Number(lat1);
  const ln1 = Number(lon1);
  const l2 = Number(lat2);
  const ln2 = Number(lon2);
  if (![l1, ln1, l2, ln2].every(Number.isFinite)) return 0;
  const lat1Rad = (l1 * Math.PI) / 180;
  const lat2Rad = (l2 * Math.PI) / 180;
  const dLon = ((ln2 - ln1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function getHeadingFromRoutePath(path, point) {
  if (!path || path.length < 2 || !point) return null;
  const { index } = nearestOnPath(path, point);
  const [a, b] = [path[index], path[index + 1]];
  return calcHeading(a.lat, a.lng, b.lat, b.lng);
}

export function resolveRiderHeading(dataHeading, prevPos, newLat, newLng, routePath) {
  const rawHead = Number(dataHeading);
  let head = Number.isFinite(rawHead) && rawHead !== 0 ? rawHead : null;
  if (head === null && prevPos && Number.isFinite(prevPos.lat) && Number.isFinite(prevPos.lng)) {
    const dist = distanceMeters(prevPos, { lat: newLat, lng: newLng });
    if (dist > 1.5) {
      head = calcHeading(prevPos.lat, prevPos.lng, newLat, newLng);
    } else if (Number.isFinite(prevPos.heading) && prevPos.heading !== 0) {
      head = prevPos.heading;
    }
  }
  if ((head === null || head === 0) && routePath && routePath.length > 1) {
    const pathHead = getHeadingFromRoutePath(routePath, { lat: newLat, lng: newLng });
    if (Number.isFinite(pathHead)) head = pathHead;
  }
  return head ?? prevPos?.heading ?? 0;
}

// Routes API (computeRoutes): keys created after March 2025 have no legacy Directions API.
// Resolves {encoded, durationSeconds} or null.
async function computeRouteViaRoutesApi(origin, destination, key) {
  try {
    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "routes.polyline.encodedPolyline,routes.duration",
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: Number(origin.lat), longitude: Number(origin.lng) } } },
        destination: { location: { latLng: { latitude: Number(destination.lat), longitude: Number(destination.lng) } } },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE",
      }),
    });
    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route) return null;
    const encoded = route.polyline?.encodedPolyline || ""; // no line between two places at the same spot
    const durationSeconds = Number(String(route.duration || "0s").replace(/s$/, "")) || 0;
    return { encoded, durationSeconds };
  } catch {
    return null;
  }
}

function durationTextOf(seconds) {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"}`;
  const h = Math.floor(mins / 60);
  const rest = mins % 60;
  return `${h} hour${h === 1 ? "" : "s"}${rest ? ` ${rest} min${rest === 1 ? "" : "s"}` : ""}`;
}

/**
 * Driving route between two points (the web's DirectionsService, via the Routes API; legacy
 * Directions REST API as fallback).
 * Resolves to {path: [{lat, lng}], durationText} or null.
 */
export async function fetchDrivingRoute(origin, destination) {
  const key = getGoogleMapsApiKey();
  if (!key || !origin || !destination) return null;
  const routed = await computeRouteViaRoutesApi(origin, destination, key);
  if (routed) {
    return { path: decodePolyline(routed.encoded), durationText: durationTextOf(routed.durationSeconds) };
  }
  const url =
    "https://maps.googleapis.com/maps/api/directions/json" +
    `?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}` +
    `&mode=driving&key=${key}`;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json?.status !== "OK") return null;
    const route = json.routes?.[0];
    return {
      path: decodePolyline(route?.overview_polyline?.points),
      durationText: route?.legs?.[0]?.duration?.text || null,
    };
  } catch {
    return null;
  }
}
