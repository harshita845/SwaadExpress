// Port of components/user/DeliveryTrackingMap.jsx: Google map with restaurant, customer and
// rider markers, the route split into traveled (dashed grey) and remaining (solid) parts,
// live rider location over the shared socket, and fit-to-bounds camera.
import { Navigation } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Platform, StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { MAP_PROVIDER } from "../../lib/maps";
import { useGoogleMapsApiKey } from "../../lib/publicConfig";
import useLatest from "../../hooks/useLatest";
import { subscribeToOrder } from "../../lib/socket";
import { useTheme } from "../../theme/ThemeContext";
import { shadow } from "../../theme/tokens";
import { resolveMediaUrl, Text } from "../ui";
import { CustomerPinIcon, RestaurantPinIcon } from "./MapIcons";
import {
  decodePolyline,
  fetchDrivingRoute,
  getHeadingFromRoutePath,
  metresBetween,
  metresLeft,
  nearestOnPath,
  normEncodedPolyline,
  resolveRiderHeading,
  toMinutes,
} from "./mapGeo";

const RIDER_IMAGE = require("../../../assets/images/MapRider.png");
const OFF_ROUTE_THRESHOLD_M = 120;
const LIVE_ROUTE_RECALC_MS = 15000;
// The rider is at a stop within the first distance, and has left it beyond the second.
const AT_STOP_M = 80;
const LEFT_STOP_M = 200;
// Room around the route: the pins stand above their point, the zoom buttons are on the right.
const MAP_PADDING = { top: 72, bottom: 28, left: 36, right: 60 };
const MIN_MAP_HEIGHT = MAP_PADDING.top + MAP_PADDING.bottom + 20; // the native map refuses to fit into less
const MIN_VIEW_DEGREES = 0.0012; // about 130 m around the next stop, so a close rider is not zoomed in on
const MAP_STYLE = [
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
];
const PIN_BOX = 128; // room for the 64px pulse ring scaled to 2x
const PIN_SIZE = 44;
const PIN_ANCHOR = { x: 0.5, y: (PIN_BOX / 2 + PIN_SIZE / 2) / PIN_BOX };

const toLatLng = (p) => ({ latitude: p.lat, longitude: p.lng });

function imageSource(value) {
  return typeof value === "string" && value.trim() ? resolveMediaUrl(value) : null;
}

// Google Maps (Android) draws custom pins as bitmaps: an animated pulse would be redrawn every
// frame, which makes the map stutter. There the ring is still; Apple Maps animates it natively.
const LIVE_PULSE = Platform.OS === "ios";

function PulseRing({ color }) {
  const [anim] = useState(() => new Animated.Value(LIVE_PULSE ? 0 : 0.3));
  useEffect(() => {
    if (!LIVE_PULSE) return undefined;
    const loop = Animated.loop(
      Animated.timing(anim, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pulse,
        {
          borderColor: color,
          opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
          transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }],
        },
      ]}
    />
  );
}

// Circular pin with an image (or the SVG pin), a pointer below and an optional pulse.
function PinMarker({ coordinate, borderColor, pulseColor, pulse, uri, Fallback }) {
  const [failed, setFailed] = useState(false);
  const [settled, setSettled] = useState(!uri);
  const [frozen, setFrozen] = useState(false);
  const livePulse = pulse && LIVE_PULSE;
  useEffect(() => {
    if (!settled || livePulse) return undefined;
    const t = setTimeout(() => setFrozen(true), 400);
    return () => clearTimeout(t);
  }, [settled, livePulse]);
  const showImage = uri && !failed;
  return (
    <Marker coordinate={coordinate} anchor={PIN_ANCHOR} tracksViewChanges={livePulse || !frozen}>
      <View style={styles.pinBox}>
        {pulse ? <PulseRing color={pulseColor} /> : null}
        <View style={[styles.pinCircle, { borderColor }]}>
          <View style={styles.pinInner}>
            {showImage ? (
              <Image
                source={{ uri }}
                style={styles.fill}
                resizeMode="contain"
                fadeDuration={0}
                onLoad={() => setSettled(true)}
                onError={() => {
                  setFailed(true);
                  setSettled(true);
                }}
              />
            ) : (
              <Fallback size={32} />
            )}
          </View>
        </View>
        <View style={[styles.pointer, { borderTopColor: borderColor }]} />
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
      tracksViewChanges={!loaded}
      zIndex={20}
    >
      <Image source={RIDER_IMAGE} style={styles.rider} resizeMode="contain" onLoad={() => setLoaded(true)} />
    </Marker>
  );
}

function EtaBadge({ label, minutes, color }) {
  const [blink] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.5, duration: 1000, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [blink]);
  return (
    <View pointerEvents="none" style={styles.etaWrap}>
      <View style={[styles.eta, { backgroundColor: color + "F2" }]}>
        <Text style={styles.etaLabel}>{label}</Text>
        <View style={styles.etaRow}>
          <Text style={styles.etaValue}>{minutes} min</Text>
          <View style={styles.etaIcons}>
            <Animated.View style={[styles.etaDot, { opacity: blink }]} />
            <Navigation size={12} color="#ffffff" style={{ transform: [{ rotate: "45deg" }] }} />
          </View>
        </View>
      </View>
    </View>
  );
}

export default function DeliveryTrackingMap({
  orderId,
  orderTrackingIds = [],
  restaurantCoords,
  customerCoords,
  order = null,
  onEtaUpdate = null,
  onRiderSeen = null,
}) {
  // Loaded from the backend's public config, as on the web.
  const mapsKey = useGoogleMapsApiKey();
  const { colors } = useTheme();
  const mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapHeight, setMapHeight] = useState(0);
  const [riderLocation, setRiderLocation] = useState(null);
  const [smoothLocation, setSmoothLocation] = useState(null);
  const interpRef = useRef({ lastPos: null, nextPos: null, startTime: 0, durationMs: 1500 });
  const frameRef = useRef(null);
  const lastUpdateAtRef = useRef(0);
  const lastSmoothSetRef = useRef(0);

  const trackingKey = useMemo(() => {
    const ids = [orderId, ...(Array.isArray(orderTrackingIds) ? orderTrackingIds : [])]
      .map((id) => String(id || "").trim())
      .filter(Boolean);
    return [...new Set(ids)].join("|");
  }, [orderId, orderTrackingIds]);

  // The last known position from the order itself, until the first live one arrives.
  const savedLocation = order?.deliveryState?.currentLocation;
  if (savedLocation && !riderLocation) {
    const { coordinates } = savedLocation;
    const lat = typeof savedLocation.lat === "number" ? savedLocation.lat : Array.isArray(coordinates) ? Number(coordinates[1]) : null;
    const lng = typeof savedLocation.lng === "number" ? savedLocation.lng : Array.isArray(coordinates) ? Number(coordinates[0]) : null;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const heading = resolveRiderHeading(savedLocation.bearing || savedLocation.heading, null, lat, lng, null);
      setRiderLocation({ lat, lng, heading });
    }
  }

  // Same points, same objects: the screen builds new ones on every render.
  const shopLat = Number(restaurantCoords?.lat);
  const shopLng = Number(restaurantCoords?.lng);
  const homeLat = Number(customerCoords?.lat);
  const homeLng = Number(customerCoords?.lng);
  const shop = useMemo(() => ({ lat: shopLat, lng: shopLng }), [shopLat, shopLng]);
  const home = useMemo(() => ({ lat: homeLat, lng: homeLng }), [homeLat, homeLng]);
  const hasStops = [shopLat, shopLng, homeLat, homeLng].every(Number.isFinite);

  const tripStatus = order?.status || order?.orderStatus || "pending";
  const isOrderPickedUp = ["picked_up", "out_for_delivery", "delivered"].includes(String(tripStatus).toLowerCase());

  // A rider waiting at the shop has no road left to it: the one that matters next is the road home.
  const [isRiderAtShop, setIsRiderAtShop] = useState(false);
  const metresToShop = riderLocation && hasStops ? metresBetween(riderLocation, shop) : Infinity;
  if (!isRiderAtShop && metresToShop <= AT_STOP_M) setIsRiderAtShop(true);
  if (isRiderAtShop && metresToShop > LEFT_STOP_M) setIsRiderAtShop(false);
  const goesHome = isOrderPickedUp || isRiderAtShop;
  const nextStop = goesHome ? home : shop;
  const otherStop = goesHome ? shop : home;

  // The road to draw and the minutes to the next stop. Both belong to one leg of the trip (rider to shop,
  // then rider to customer; shop to customer until a rider is known) and end with it.
  const leg = `${orderId}|${goesHome}|${Boolean(riderLocation)}`;
  const [route, setRoute] = useState({ leg: "", path: null });
  const [arrival, setArrival] = useState({ leg: "", minutes: null, metres: 0 }); // the minutes for that much road
  const fullRoutePath = route.leg === leg ? route.path : null;

  // The live-position listener and Google's answers outlive a change of the trip: they read it here.
  const tripRef = useLatest({ leg, goesHome, nextStop, otherStop, fullRoutePath, riderLocation, onEtaUpdate, onRiderSeen });
  const applyMinutes = useCallback((eta, forLeg, metres) => {
    const minutes = toMinutes(eta);
    if (minutes !== null) setArrival({ leg: forLeg, minutes, metres });
  }, []);

  // Align the rider heading with the route once the route is known.
  useEffect(() => {
    if (!fullRoutePath || fullRoutePath.length < 2) return;
    setRiderLocation((prev) => {
      if (!prev || prev.heading) return prev;
      const pathHead = getHeadingFromRoutePath(fullRoutePath, prev);
      if (!Number.isFinite(pathHead) || pathHead === 0) return prev;
      if (interpRef.current?.nextPos) interpRef.current.nextPos.heading = pathHead;
      return { ...prev, heading: pathHead };
    });
  }, [fullRoutePath]);

  // Smooth glide between socket positions (the web's 30 fps requestAnimationFrame loop).
  const startGlide = () => {
    if (frameRef.current) return;
    const step = () => {
      const { lastPos, nextPos, startTime, durationMs } = interpRef.current;
      if (!lastPos || !nextPos) {
        frameRef.current = null;
        return;
      }
      const duration = Math.max(600, durationMs || 1500);
      const raw = Math.min((Date.now() - startTime) / duration, 1);
      const progress = raw * raw * (3 - 2 * raw);
      let lastHead = lastPos.heading || 0;
      let nextHead = nextPos.heading || 0;
      if (Math.abs(nextHead - lastHead) > 180) {
        if (nextHead > lastHead) lastHead += 360;
        else nextHead += 360;
      }
      const now = Date.now();
      if (now - lastSmoothSetRef.current >= 33 || raw >= 1) {
        lastSmoothSetRef.current = now;
        setSmoothLocation({
          lat: lastPos.lat + (nextPos.lat - lastPos.lat) * progress,
          lng: lastPos.lng + (nextPos.lng - lastPos.lng) * progress,
          heading: (lastHead + (nextHead - lastHead) * progress) % 360,
        });
      }
      frameRef.current = raw >= 1 ? null : requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  };
  const startGlideRef = useLatest(startGlide);

  useEffect(
    () => () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    },
    [],
  );

  // Live rider location over the shared socket (joins tracking rooms for every id).
  useEffect(() => {
    const ids = trackingKey.split("|").filter(Boolean);
    if (!ids.length) return undefined;
    const apply = (data) => {
      const dataOrderId = data?.orderId || data?.order_id || data?.trackingId || data?.order?.id || data?.order?._id;
      const matchedId = dataOrderId
        ? ids.find((id) => String(id) === String(dataOrderId))
        : ids.length === 1
          ? ids[0]
          : null;
      const lat = Number(data?.lat ?? data?.boy_lat ?? data?.location?.lat ?? data?.location?.coordinates?.[1]);
      const lng = Number(data?.lng ?? data?.boy_lng ?? data?.location?.lng ?? data?.location?.coordinates?.[0]);
      if (!data || !matchedId || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const trip = tripRef.current;
      trip.onRiderSeen?.();
      const prevPos = interpRef.current?.nextPos || trip.riderLocation;
      const rawHeading = data?.heading ?? data?.bearing ?? data?.location?.heading;
      const nextPos = { lat, lng, heading: resolveRiderHeading(rawHeading, prevPos, lat, lng, trip.fullRoutePath) };
      const now = Date.now();
      const delta = Math.max(300, Math.min(now - (lastUpdateAtRef.current || now), 4000));
      lastUpdateAtRef.current = now;
      interpRef.current = { lastPos: interpRef.current.nextPos || nextPos, nextPos, startTime: now, durationMs: delta };
      setRiderLocation(nextPos);
      startGlideRef.current();

      // The rider's own route. Around the pickup it can still be the one to the shop: then it ends nearer
      // to the other stop, and neither the route nor its minutes are used.
      const legNow = `${orderId}|${trip.goesHome}|true`;
      const encoded = normEncodedPolyline(data?.polyline);
      if (encoded) {
        const path = decodePolyline(encoded);
        const end = path[path.length - 1];
        if (path.length < 2 || metresBetween(end, trip.nextStop) > metresBetween(end, trip.otherStop)) return;
        setRoute({ leg: legNow, path });
        applyMinutes(data?.eta, legNow, metresLeft(path, nextPos));
      } else if (!trip.fullRoutePath) {
        // Minutes without a route are a straight-line guess: only while no road is known.
        applyMinutes(data?.eta, legNow, 0);
      }
    };
    return subscribeToOrder(ids, { onLocation: apply });
  }, [trackingKey, orderId, applyMinutes, tripRef, startGlideRef]);

  const displayRiderLocation = smoothLocation || riderLocation;
  const onRoad = useMemo(
    () => (fullRoutePath && displayRiderLocation ? nearestOnPath(fullRoutePath, displayRiderLocation) : null),
    [fullRoutePath, displayRiderLocation],
  );
  const needsRoute = !fullRoutePath || onRoad?.metres > OFF_ROUTE_THRESHOLD_M;

  // The minutes count down with the road that is left, between two messages from the rider too.
  const minutesLeft = useMemo(() => {
    if (arrival.leg !== leg) return null;
    if (!onRoad || !arrival.metres || !arrival.minutes) return arrival.minutes;
    return Math.max(1, Math.round((arrival.minutes * metresLeft(fullRoutePath, displayRiderLocation)) / arrival.metres));
  }, [arrival, leg, onRoad, fullRoutePath, displayRiderLocation]);
  // Before the pickup these are the minutes to the shop, not the customer's arrival time.
  useEffect(() => {
    if (isOrderPickedUp && minutesLeft !== null) tripRef.current.onEtaUpdate?.(minutesLeft);
  }, [isOrderPickedUp, arrival, minutesLeft, tripRef]);

  // The road from Google, until the rider's own route arrives and again when the rider leaves it. One
  // request at a time, not one for every render.
  const requestRef = useRef({ leg: "", at: 0 });
  useEffect(() => {
    if (!mapsKey || !hasStops || !needsRoute) return;
    const now = Date.now();
    if (requestRef.current.leg === leg && now - requestRef.current.at < LIVE_ROUTE_RECALC_MS) return;
    requestRef.current = { leg, at: now };
    const origin = displayRiderLocation || shop;
    const destination = displayRiderLocation ? nextStop : home;
    fetchDrivingRoute(origin, destination).then((result) => {
      if (tripRef.current.leg !== leg || !result) return; // moved on, or no road found
      // Two places at the same spot of the road: Google's way between them has no line, so it is drawn straight.
      const path = result.path?.length > 1 ? result.path : [{ lat: origin.lat, lng: origin.lng }, destination];
      setRoute({ leg, path });
      applyMinutes(result.durationText, leg, metresLeft(path, origin));
    });
  }, [mapsKey, hasStops, needsRoute, displayRiderLocation, shop, home, nextStop, leg, applyMinutes, tripRef]);

  // Camera: everything that still matters, at most every 15 s and at once when the trip or its route changes.
  const cameraRef = useRef({ at: 0, view: "" });
  useEffect(() => {
    if (!mapReady || !hasStops || mapHeight < MIN_MAP_HEIGHT) return;
    const now = Date.now();
    const view = `${leg}|${Boolean(fullRoutePath)}`;
    if (cameraRef.current.view === view && now - cameraRef.current.at < 15000) return;
    cameraRef.current = { at: now, view };

    const path = fullRoutePath || [];
    const points = [-MIN_VIEW_DEGREES, MIN_VIEW_DEGREES].map((d) => ({ lat: nextStop.lat + d, lng: nextStop.lng + d }));
    if (isOrderPickedUp && riderLocation) points.push(...path.slice(nearestOnPath(path, riderLocation).index + 1));
    else points.push(shop, home, ...path);
    if (riderLocation) points.push(riderLocation);
    mapRef.current?.fitToCoordinates(points.map(toLatLng), { edgePadding: MAP_PADDING, animated: true });
  }, [mapReady, mapHeight, hasStops, leg, fullRoutePath, riderLocation, shop, home, nextStop, isOrderPickedUp]);

  const { traveledPath, remainingPath } = useMemo(() => {
    if (!fullRoutePath || fullRoutePath.length < 2) return { traveledPath: [], remainingPath: [] };
    if (!onRoad) return { traveledPath: [], remainingPath: fullRoutePath };
    const here = { lat: displayRiderLocation.lat, lng: displayRiderLocation.lng };
    return {
      traveledPath: [...fullRoutePath.slice(0, onRoad.index + 1), here],
      remainingPath: [here, ...fullRoutePath.slice(onRoad.index + 1)],
    };
  }, [fullRoutePath, displayRiderLocation, onRoad]);
  // Map coordinates, rebuilt only when the route changes (not on every re-render).
  const traveledCoords = useMemo(() => traveledPath.map(toLatLng), [traveledPath]);
  const remainingCoords = useMemo(() => remainingPath.map(toLatLng), [remainingPath]);

  const remainingColor = isOrderPickedUp ? "#A67C1A" : "#22c55e";
  const [initialCamera] = useState(() => ({
    center: toLatLng(hasStops ? nextStop : { lat: 0, lng: 0 }),
    zoom: 15,
    heading: 0,
    pitch: 0,
  }));
  // Before the pickup the badge says when the rider reaches the shop. It leaves once they are at the stop.
  const isRiderThere = isOrderPickedUp ? riderLocation && metresBetween(riderLocation, home) <= AT_STOP_M : isRiderAtShop;
  const showMinutes = riderLocation && minutesLeft > 0 && !isRiderThere;

  if (!mapsKey) {
    return (
      <View style={[styles.message, { backgroundColor: "#f9fafb", borderColor: "#e5e7eb" }]}>
        <Text style={{ fontSize: 14, color: "#4a5565", textAlign: "center" }}>Loading map configuration...</Text>
      </View>
    );
  }

  const restaurantUri = imageSource(order?.restaurantLogo || order?.restaurantId?.logo || order?.restaurantId?.profileImage);
  const customerUri = imageSource(order?.customerImage || order?.userId?.profileImage || order?.userId?.avatar);

  return (
    <View style={styles.container} onLayout={(e) => setMapHeight(e.nativeEvent.layout.height)}>
      <MapView
        ref={mapRef}
        provider={MAP_PROVIDER}
        style={StyleSheet.absoluteFill}
        initialCamera={initialCamera}
        onMapReady={() => setMapReady(true)}
        customMapStyle={MAP_STYLE}
        zoomControlEnabled
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        showsPointsOfInterests={false}
      >
        {traveledPath.length > 1 ? (
          <Polyline
            coordinates={traveledCoords}
            strokeColor="rgba(156,163,175,0.85)"
            strokeWidth={5}
            lineDashPattern={[12, 10]}
            zIndex={6}
          />
        ) : null}
        {remainingPath.length > 1 ? (
          <Polyline coordinates={remainingCoords} strokeColor={remainingColor} strokeWidth={6} zIndex={8} />
        ) : null}
        {hasStops ? (
          <PinMarker
            key={`r|${restaurantUri}|${!isOrderPickedUp}`}
            coordinate={toLatLng(shop)}
            borderColor={colors.primary}
            pulseColor={colors.primary + "80"}
            pulse={!isOrderPickedUp}
            uri={restaurantUri}
            Fallback={RestaurantPinIcon}
          />
        ) : null}
        {hasStops ? (
          <PinMarker
            key={`c|${customerUri}|${isOrderPickedUp}`}
            coordinate={toLatLng(home)}
            borderColor="#00c950"
            pulseColor="rgba(34,197,94,0.5)"
            pulse={isOrderPickedUp}
            uri={customerUri}
            Fallback={CustomerPinIcon}
          />
        ) : null}
        {displayRiderLocation ? <RiderMarker location={displayRiderLocation} /> : null}
      </MapView>
      {showMinutes ? (
        <EtaBadge label={isOrderPickedUp ? "ARRIVAL" : "PICKUP IN"} minutes={minutesLeft} color={colors.primary} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#f3f4f6",
  },
  message: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  fill: { width: "100%", height: "100%" },
  pinBox: { width: PIN_BOX, height: PIN_BOX, alignItems: "center", justifyContent: "center" },
  pulse: {
    position: "absolute",
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 4,
    left: (PIN_BOX - 64) / 2,
    top: (PIN_BOX - 64) / 2,
  },
  pinCircle: {
    width: PIN_SIZE,
    height: PIN_SIZE,
    borderRadius: PIN_SIZE / 2,
    borderWidth: 2,
    backgroundColor: "#ffffff",
    padding: 4,
    overflow: "hidden",
    ...shadow.xl,
  },
  pinInner: {
    flex: 1,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "#f9fafb",
    alignItems: "center",
    justifyContent: "center",
  },
  pointer: {
    position: "absolute",
    top: PIN_BOX / 2 + PIN_SIZE / 2 - 4,
    left: PIN_BOX / 2 - 6,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 12,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  rider: { width: 64, height: 64 },
  etaWrap: { position: "absolute", top: 16, left: 16 },
  eta: {
    borderRadius: 16,
    padding: 12,
    minWidth: 90,
    borderWidth: 1,
    borderColor: "rgba(212,175,55,0.5)",
    boxShadow: "0px 10px 30px rgba(249,115,22,0.4)",
  },
  etaLabel: { fontSize: 9, color: "rgba(255,255,255,0.8)", fontWeight: "900", letterSpacing: 1.8, marginBottom: 2 },
  etaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  etaValue: { fontSize: 20, fontWeight: "900", color: "#ffffff", lineHeight: 20, letterSpacing: -1 },
  etaIcons: { flexDirection: "row", alignItems: "center", gap: 6, opacity: 0.8 },
  etaDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#ffffff" },
});
