// Port of DeliveryV2/components/map/LiveMap.jsx on react-native-maps (PROVIDER_GOOGLE):
//   - light custom style, no default UI; zoom comes from the parent (+/- FABs);
//   - on a trip it keeps the rider, the next stop and the road between them in the part of the map that is
//     not covered (`edges`), checked every 12 s; without a trip it follows the rider;
//   - DRIVING route rider -> target (restaurant while picking up, customer after pickup) through the
//     Directions REST API, refetched after 5 s (<500 m) / 20 s (<2 km) / 60 s, or after 10 s when the
//     request failed or the rider is >100 m off the road; the encoded polyline, with its length and driving
//     time, goes to the parent (pushed to the customer);
//   - `trip` {activeOrder, tripStatus} draws a grocery job in place of the food order (grocery/trip.js);
//   - travelled part grey dashed (#9ca3af), remaining part blue (#A67C1A, 8 px);
//   - rider marker MapRider.png 72x72 rotated by heading (GPS, else the route direction);
//   - restaurant / customer markers 44x44 from their images (bundled icons replace the flaticon PNGs);
//   - public service zones as #22c55e polygons at 3 % fill.
// Not ported: the web's 45° tilt/heading (no effect on its raster map) and the unused baseline
// restaurant -> customer DirectionsService request (its result was never drawn).
import { Store, UserRound } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import MapView, { Marker, Polygon, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { getPublicZones } from "../../api/zones";
import { GOOGLE_MAPS_API_KEY } from "../../config";
import { useDelivery } from "../../context/DeliveryContext";
import { calculateHeading, placeOnRoad } from "../../lib/delivery/geo";
import { TRIP_STATUS } from "../../lib/delivery/orders";
import { brand, tw } from "../../theme/tokens";
import { resolveMediaUrl } from "../ui/AppImage";
import Text from "../ui/Text";
import { cameraFor, distanceM, fetchDrivingRoute, parsePoint } from "./mapUtils";

const RIDER_IMAGE = require("../../../assets/images/MapRider.png");

const MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#f5f5f5" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#616161" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f5f5f5" }] },
  { featureType: "administrative.land_parcel", elementType: "labels.text.fill", stylers: [{ color: "#bdbdbd" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#eeeeee" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#c9c9c9" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#9e9e9e" }] },
];

const FIT_EVERY_MS = 12000;
const OFF_ROUTE_M = 100;
const RETRY_MS = 10000;
const STILL_M = 20;
const MIN_VIEW_DEGREES = 0.0012; // about 130 m: any closer and no street is visible
const MIN_ROOM = 60;
const EDGES = { top: 44, right: 0, bottom: 0, left: 0 };
// The marker pictures the web shows for a stop without a photo.
const RESTAURANT_PICTURE = "https://cdn-icons-png.flaticon.com/512/3170/3170733.png";
const CUSTOMER_PICTURE = "https://cdn-icons-png.flaticon.com/512/1275/1275302.png";
const toLatLng = (p) => ({ latitude: p.lat, longitude: p.lng });

// The route in use outlives the map, which is built again with every job screen: Google is not asked twice.
let lastRoute = { key: "", route: null, at: 0 };
const knownRoute = (key) => (lastRoute.key === key ? lastRoute : { key, route: null, at: 0 });

function closestIndex(path, point) {
  let min = Infinity;
  let idx = 0;
  for (let i = 0; i < path.length; i += 1) {
    const d = distanceM(point, path[i]);
    if (d < min) {
      min = d;
      idx = i;
    }
  }
  return { idx, min };
}

function ImageMarker({ coordinate, uri, Fallback }) {
  const [failed, setFailed] = useState(false);
  const [settled, setSettled] = useState(!uri);
  const [frozen, setFrozen] = useState(false);
  // The map draws a marker from a snapshot: taken too early, the circle stays empty.
  useEffect(() => {
    if (!settled) return undefined;
    const t = setTimeout(() => setFrozen(true), 400);
    return () => clearTimeout(t);
  }, [settled]);
  const showImage = uri && !failed;
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={!frozen} zIndex={15}>
      <View style={styles.pin}>
        {showImage ? (
          <Image
            source={{ uri }}
            style={styles.pinImage}
            resizeMode="cover"
            fadeDuration={0}
            onLoad={() => setSettled(true)}
            onError={() => {
              setFailed(true);
              setSettled(true);
            }}
          />
        ) : (
          <View style={styles.pinFallback}>
            <Fallback size={24} color={tw.gray900} />
          </View>
        )}
      </View>
    </Marker>
  );
}

function RiderMarker({ location }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <Marker
      coordinate={toLatLng(location)}
      anchor={{ x: 0.5, y: 0.5 }}
      rotation={location.heading || 0}
      flat
      tracksViewChanges={!loaded}
      zIndex={20}
    >
      <Image source={RIDER_IMAGE} style={styles.rider} resizeMode="contain" onLoad={() => setLoaded(true)} />
    </Marker>
  );
}

function Message({ title, body }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.message]}>
      <Text style={styles.messageTitle}>{title}</Text>
      <Text style={styles.messageBody}>{body}</Text>
    </View>
  );
}

/**
 * mapRef: a ref that receives {centerOnRider()} for the recentre FAB.
 * onMapClick(lat, lng), onPolylineReceived(encoded, {key, path, metres, seconds}), zoom (8..22).
 * trip: {activeOrder, tripStatus} to draw in place of the food order.
 * edges: how much of the map is covered at each side (header, open trip card); a trip is shown in the rest.
 */
export default function LiveMap(props) {
  if (!GOOGLE_MAPS_API_KEY) {
    return <Message title="Map is not configured" body="Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in the app environment." />;
  }
  return <LiveMapView {...props} />;
}

function LiveMapView({ mapRef, trip, edges = EDGES, onMapClick, onPolylineReceived, zoom = 14 }) {
  const { riderLocation, ...food } = useDelivery();
  const { activeOrder, tripStatus } = trip || food;
  const viewRef = useRef(null);
  const [zones, setZones] = useState([]);
  const lastFitRef = useRef(0);
  const polylineCb = useRef(onPolylineReceived);
  useEffect(() => {
    polylineCb.current = onPolylineReceived;
  });

  // The route belongs to one part of one trip.
  const routeKey = `${tripStatus}:${activeOrder?._id || ""}`;
  const [found, setFound] = useState(() => knownRoute(routeKey)); // {key, route: {path, polyline, metres, seconds, from}, at}
  if (found.key !== routeKey) setFound(knownRoute(routeKey));
  const route = found.key === routeKey ? found.route : null;
  const routeKeyRef = useRef(routeKey);
  useEffect(() => {
    routeKeyRef.current = routeKey;
  }, [routeKey]);

  const restaurantPoint = useMemo(
    () =>
      parsePoint(activeOrder?.restaurantLocation) || parsePoint(activeOrder?.restaurantId) || parsePoint(activeOrder?.restaurant),
    [activeOrder?.restaurantLocation, activeOrder?.restaurantId, activeOrder?.restaurant],
  );
  const customerPoint = useMemo(
    () =>
      parsePoint(activeOrder?.customerLocation) ||
      parsePoint(activeOrder?.deliveryAddress) ||
      parsePoint(activeOrder?.customer_address) ||
      parsePoint(activeOrder?.user),
    [activeOrder?.customerLocation, activeOrder?.deliveryAddress, activeOrder?.customer_address, activeOrder?.user],
  );

  const targetLocation = useMemo(() => {
    if (!activeOrder) return null;
    if (tripStatus === TRIP_STATUS.PICKING_UP || tripStatus === TRIP_STATUS.REACHED_PICKUP) return restaurantPoint;
    if (tripStatus === TRIP_STATUS.PICKED_UP || tripStatus === TRIP_STATUS.REACHED_DROP) return customerPoint;
    return null;
  }, [activeOrder, tripStatus, restaurantPoint, customerPoint]);

  // Rider position; heading from GPS, else from the route segment nearest to the rider.
  const rider = useMemo(() => {
    if (!riderLocation) return null;
    const lat = parseFloat(riderLocation.lat ?? riderLocation.latitude);
    const lng = parseFloat(riderLocation.lng ?? riderLocation.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    let heading = parseFloat(riderLocation.heading || 0) || 0;
    const path = route?.path;
    if (!heading && path?.length > 1) {
      const { idx } = closestIndex(path, { lat, lng });
      const next = path[idx < path.length - 1 ? idx + 1 : idx];
      const prev = path[idx < path.length - 1 ? idx : Math.max(0, idx - 1)];
      if (prev && next && (prev.lat !== next.lat || prev.lng !== next.lng)) {
        heading = calculateHeading(prev.lat, prev.lng, next.lat, next.lng);
      }
    }
    return { lat, lng, heading };
  }, [riderLocation, route]);

  const center = rider || targetLocation;

  // Public zones once.
  useEffect(() => {
    let alive = true;
    getPublicZones()
      .then((res) => {
        const raw = res?.data?.zones;
        if (!alive || !res?.success || !Array.isArray(raw)) return;
        setZones(
          raw
            .map((zone) => ({
              id: String(zone._id || zone.id || zone.name),
              paths: (Array.isArray(zone.coordinates) ? zone.coordinates : [])
                .map((c) => ({ latitude: Number(c.latitude), longitude: Number(c.longitude) }))
                .filter((c) => Number.isFinite(c.latitude) && Number.isFinite(c.longitude)),
            }))
            .filter((z) => z.paths.length >= 3),
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // The route goes to the parent, which shows its distance and time and sends it to the customer's map.
  useEffect(() => {
    if (route?.polyline) {
      polylineCb.current?.(route.polyline, {
        key: routeKeyRef.current,
        path: route.path,
        metres: route.metres,
        seconds: route.seconds,
      });
    }
  }, [route]);

  // Directions refresh throttle (web shouldUpdateRoute), one request at a time. The road from the same
  // place is the same: a rider who waits at a stop needs no new one.
  const requestRef = useRef({ key: "", at: 0 });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!rider || !targetLocation || (route && distanceM(rider, route.from) < STILL_M)) return;
    const now = Date.now();
    const place = route && placeOnRoad(route.path, rider); // a route of one point has no road to leave
    const left = distanceM(rider, targetLocation);
    const wait = !route || place?.off > OFF_ROUTE_M ? RETRY_MS : left > 2000 ? 60000 : left > 500 ? 20000 : 5000;
    if (now - found.at < wait) return;
    const pending = requestRef.current;
    if (pending.key === routeKey && now - pending.at < RETRY_MS) return;
    requestRef.current = { key: routeKey, at: now };
    fetchDrivingRoute(rider, targetLocation).then((result) => {
      if (requestRef.current.key === routeKey) requestRef.current = { key: "", at: 0 };
      if (routeKeyRef.current !== routeKey) return; // the trip has moved on
      // After a failure the old route stays, and the next request waits.
      lastRoute = { key: routeKey, route: result ? { ...result, from: { lat: rider.lat, lng: rider.lng } } : route, at: Date.now() };
      lastFitRef.current = 0;
      setFound(lastRoute);
    });
  }, [rider, targetLocation, route, found.at, routeKey, retry]);
  // No route yet: asked again after a while, also when the rider stands still.
  const isMissing = Boolean(targetLocation) && !route;
  useEffect(() => {
    if (!isMissing) return undefined;
    const timer = setInterval(() => setRetry((n) => n + 1), RETRY_MS);
    return () => clearInterval(timer);
  }, [isMissing]);

  // On a trip: the rider, the next stop and the road between them, in the part of the map that is not
  // covered. Without one the map follows the rider at the usual zoom.
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [isReady, setIsReady] = useState(false); // the native map ignores every camera call before that
  const isFramedRef = useRef(false);
  const { top, right, bottom, left } = edges;
  useEffect(() => {
    lastFitRef.current = 0;
  }, [routeKey, width, height, top, right, bottom, left]);
  useEffect(() => {
    const map = viewRef.current;
    if (!map || !height || !isReady) return;
    if (!targetLocation) {
      if (rider) map.animateCamera({ center: toLatLng(rider), ...(isFramedRef.current ? { zoom } : {}) }, { duration: 500 });
      isFramedRef.current = false;
      return;
    }
    const now = Date.now();
    if (now - lastFitRef.current < FIT_EVERY_MS) return;

    const room = height - top - bottom;
    const margin = Math.min(36, Math.max(12, room / 6)); // for the rider's and the stop's picture
    const under = Math.max(0, MIN_ROOM - room); // low screens: a part goes under the card
    const covered = {
      top: top + margin,
      right: right + 36,
      bottom: Math.max(0, bottom - under) + margin,
      left: left + 36,
    };
    lastFitRef.current = now;
    isFramedRef.current = true;

    const points = [targetLocation, rider, ...(route?.path || [])].filter(Boolean);
    const [lats, lngs] = [points.map((point) => point.lat), points.map((point) => point.lng)];
    const [lat, lng] = [lats, lngs].map((all) => (Math.min(...all) + Math.max(...all)) / 2);
    const corners = [-1, 1].map((side) => ({
      lat: lat + (side * MIN_VIEW_DEGREES) / 2,
      lng: lng + (side * MIN_VIEW_DEGREES) / 2,
    }));
    map.animateCamera(cameraFor([...points, ...corners], { width, height }, covered), { duration: 500 });
  }, [rider, targetLocation, route, zoom, width, height, isReady, top, right, bottom, left]);

  // Zoom from the parent's +/- buttons.
  useEffect(() => {
    viewRef.current?.animateCamera({ zoom }, { duration: 250 });
  }, [zoom]);

  // Recentre FAB (web handleCenterMap -> panTo).
  useEffect(() => {
    if (!mapRef) return undefined;
    mapRef.current = {
      centerOnRider: () => {
        if (rider) viewRef.current?.animateCamera({ center: toLatLng(rider) }, { duration: 400 });
      },
    };
    return () => {
      mapRef.current = null;
    };
  }, [mapRef, rider]);

  const { remainingPath, traveledPath } = useMemo(() => {
    const full = route?.path;
    if (!rider || !Array.isArray(full) || !full.length) return { remainingPath: [], traveledPath: [] };
    const { idx } = closestIndex(full, rider);
    let start = idx;
    if (idx < full.length - 1) {
      const toCurrent = distanceM(rider, full[idx]);
      const toNext = distanceM(rider, full[idx + 1]);
      const segment = distanceM(full[idx], full[idx + 1]);
      if (toNext < segment && toNext < toCurrent) start = idx + 1;
    }
    const point = { lat: rider.lat, lng: rider.lng };
    return {
      traveledPath: [...full.slice(0, start), point].map(toLatLng),
      remainingPath: [point, ...full.slice(start)].map(toLatLng),
    };
  }, [route, rider]);

  // A grocery job has no photo of its shop: the shop icon below.
  const restaurantImage = resolveMediaUrl(
    activeOrder?.restaurantImage ||
      activeOrder?.restaurant?.logo ||
      activeOrder?.restaurant?.profileImage ||
      (trip ? "" : RESTAURANT_PICTURE),
  );
  const customerImage = resolveMediaUrl(
    activeOrder?.customerImage || activeOrder?.user?.logo || activeOrder?.user?.profileImage || CUSTOMER_PICTURE,
  );

  // The camera is set once, from the first known centre; later moves are imperative.
  const [initialCamera, setInitialCamera] = useState(null);
  if (!initialCamera && center) setInitialCamera({ center: toLatLng(center), zoom, heading: 0, pitch: 0 });

  if (!center || !initialCamera) {
    return (
      <Message title="Current location unavailable" body="Enable precise location to view your delivery zone." />
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <MapView
        ref={viewRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        customMapStyle={MAP_STYLE}
        initialCamera={initialCamera}
        onMapReady={() => setIsReady(true)}
        toolbarEnabled={false}
        showsCompass={false}
        showsMyLocationButton={false}
        showsIndoors={false}
        pitchEnabled={false}
        rotateEnabled
        onPress={(e) => {
          const c = e.nativeEvent?.coordinate;
          onMapClick?.(c?.latitude, c?.longitude);
        }}
      >
        {zones.map((zone) => (
          <Polygon
            key={zone.id}
            coordinates={zone.paths}
            fillColor="rgba(34,197,94,0.03)"
            strokeColor="rgba(34,197,94,0.1)"
            strokeWidth={1}
            zIndex={1}
          />
        ))}
        {traveledPath.length > 1 ? (
          <Polyline
            coordinates={traveledPath}
            strokeColor={brand.routeGrey}
            strokeWidth={4}
            lineDashPattern={[4, 6]}
            zIndex={10}
          />
        ) : null}
        {remainingPath.length > 1 ? (
          <Polyline coordinates={remainingPath} strokeColor="rgba(166,124,26,0.9)" strokeWidth={8} zIndex={12} />
        ) : null}
        {restaurantPoint ? (
          <ImageMarker
            key={`r-${restaurantImage || "none"}`}
            coordinate={toLatLng(restaurantPoint)}
            uri={restaurantImage}
            Fallback={Store}
          />
        ) : null}
        {customerPoint ? (
          <ImageMarker
            key={`c-${customerImage || "none"}`}
            coordinate={toLatLng(customerPoint)}
            uri={customerImage}
            Fallback={UserRound}
          />
        ) : null}
        {rider ? <RiderMarker location={rider} /> : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  rider: { width: 72, height: 72 },
  pin: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pinImage: { width: 44, height: 44 },
  pinFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: tw.gray200,
  },
  message: { alignItems: "center", justifyContent: "center", backgroundColor: tw.gray50, paddingHorizontal: 32 },
  messageTitle: { fontWeight: "900", color: tw.gray900, textAlign: "center" },
  messageBody: { marginTop: 8, fontSize: 14, fontWeight: "500", color: tw.gray500, textAlign: "center" },
});
