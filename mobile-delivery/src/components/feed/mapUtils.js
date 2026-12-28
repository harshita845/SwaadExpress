// LiveMap helpers: the web's DirectionsService (Directions REST API), polyline decoding and the
// google.maps.geometry distance it used; plus the Google Maps links the trip cards open.
import { Linking } from "react-native";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import { getHaversineDistance, parseLatLng } from "../../lib/delivery/geo";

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

export const distanceM = (a, b) => getHaversineDistance(a.lat, a.lng, b.lat, b.lng);

// Google's map of the world: 0..1 from north to south.
const mercatorY = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const latitudeOf = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * The camera that shows all points in the part of the map that is not covered. The map's own
 * fitToCoordinates closes the app when the map has no size at that moment (hidden behind a job).
 */
export function cameraFor(points, size, covered) {
  const xs = points.map((point) => point.lng / 360);
  const ys = points.map((point) => mercatorY(point.lat));
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Width of the whole world on this map: 256 at zoom 0, twice as much with every level.
  const world = Math.min(
    Math.max(20, size.width - covered.left - covered.right) / (east - west),
    Math.max(20, size.height - covered.top - covered.bottom) / (south - north),
  );
  return {
    center: {
      latitude: latitudeOf((north + south) / 2 - (covered.top - covered.bottom) / 2 / world),
      longitude: ((west + east) / 2 - (covered.left - covered.right) / 2 / world) * 360,
    },
    zoom: Math.log2(world / 256),
  };
}

// Routes API (computeRoutes): keys created after March 2025 have no legacy Directions API.
// Resolves {encoded, metres, seconds} or null.
async function computeRouteViaRoutesApi(origin, destination, key) {
  try {
    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "routes.polyline.encodedPolyline,routes.duration,routes.distanceMeters",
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
    const encoded = route?.polyline?.encodedPolyline;
    if (!encoded) return null;
    const seconds = Number(String(route.duration || "0s").replace(/s$/, "")) || 0;
    return { encoded, metres: Number(route.distanceMeters) || 0, seconds };
  } catch {
    return null;
  }
}

/**
 * DRIVING route (DirectionsService; Routes API first, legacy Directions REST API as fallback). Resolves
 * {path:[{lat,lng}], polyline:"<encoded>", metres, seconds} or null (failure counts as "fetched" for the
 * throttle, as on web).
 */
export async function fetchDrivingRoute(origin, destination) {
  if (!GOOGLE_MAPS_API_KEY || !origin || !destination) return null;
  const routed = await computeRouteViaRoutesApi(origin, destination, GOOGLE_MAPS_API_KEY);
  if (routed) {
    const path = decodePolyline(routed.encoded);
    if (path.length) return { path, polyline: routed.encoded, metres: routed.metres, seconds: routed.seconds };
  }
  const url =
    "https://maps.googleapis.com/maps/api/directions/json" +
    `?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}` +
    `&mode=driving&key=${GOOGLE_MAPS_API_KEY}`;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json?.status !== "OK") return null;
    const encoded = json.routes?.[0]?.overview_polyline?.points || "";
    const path = decodePolyline(encoded);
    const leg = json.routes?.[0]?.legs?.[0];
    return path.length
      ? { path, polyline: encoded, metres: leg?.distance?.value || 0, seconds: leg?.duration?.value || 0 }
      : null;
  } catch {
    return null;
  }
}

// LiveMap parsePoint: GeoJSON coordinates / {lat,lng} / {latitude,longitude}, also under .location.
export function parsePoint(raw) {
  if (!raw) return null;
  const nested = raw.location && typeof raw.location === "object" ? raw.location : null;
  const c = nested || raw;
  const coords = Array.isArray(c?.coordinates)
    ? c.coordinates
    : Array.isArray(c?.location?.coordinates)
      ? c.location.coordinates
      : null;
  if (coords?.length >= 2) {
    const lng = parseFloat(coords[0]);
    const lat = parseFloat(coords[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  const lat = parseFloat(c?.lat ?? c?.latitude ?? c?.location?.lat ?? c?.location?.latitude);
  const lng = parseFloat(c?.lng ?? c?.longitude ?? c?.location?.lng ?? c?.location?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

const open = (url) => Linking.openURL(url).catch(() => {});

export function openUrl(url) {
  if (url) open(url);
}

export function callPhone(number) {
  if (number) open(`tel:${number}`);
}

// PickupActionModal openRestaurantInMaps
export function openRestaurantInMaps(order, address) {
  const coords =
    parseLatLng(order?.restaurantLocation) ||
    parseLatLng(order?.restaurantId?.location) ||
    parseLatLng(order?.restaurant_location);
  if (coords) {
    open(`https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}&travelmode=driving`);
    return;
  }
  open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "")}`);
}

// DeliveryHomeV2 openCustomerDropInMaps
export function openCustomerDropInMaps(order) {
  if (!order) return;
  const customer =
    parseLatLng(order.customerLocation) ||
    parseLatLng(order.customer_location) ||
    parseLatLng(order.deliveryAddress?.location) ||
    parseLatLng(order.deliveryAddress);
  const restaurant =
    parseLatLng(order.restaurantLocation) ||
    parseLatLng(order.restaurant_location) ||
    parseLatLng(order.restaurantId?.location) ||
    parseLatLng(order.restaurantId);
  if (customer && restaurant) {
    open(
      `https://www.google.com/maps/dir/?api=1&origin=${restaurant.lat},${restaurant.lng}&destination=${customer.lat},${customer.lng}&travelmode=driving`,
    );
    return;
  }
  if (customer) {
    open(`https://www.google.com/maps/dir/?api=1&destination=${customer.lat},${customer.lng}&travelmode=driving`);
    return;
  }
  const a = order.deliveryAddress || {};
  const address =
    order.customerAddress ||
    a.street ||
    [a.street, a.additionalDetails, a.city, a.state].filter(Boolean).join(", ") ||
    "Customer Location";
  open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);
}
