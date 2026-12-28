import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { 
  GoogleMap, 
  Marker, 
  Polygon,
  Polyline,
  useJsApiLoader,
  OverlayView
} from '@react-google-maps/api';
import { useDeliveryStore } from '@/modules/DeliveryV2/store/useDeliveryStore';
import { calculateHeading, getHaversineDistance } from '@/modules/DeliveryV2/utils/geo';
import { zoneAPI } from '@food/api';
import { getGoogleMapsApiKeySync } from '@/modules/Food/utils/googleMapsApiKey';
import { installMapsCompat } from "@/modules/Food/utils/mapsCompat"

const mapContainerStyle = {
  width: '100%',
  height: '100%',
  position: 'absolute',
  inset: 0
};

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: false,
  mapTypeControl: false,
  scaleControl: false,
  streetViewControl: false,
  rotateControl: true,
  fullscreenControl: false,
  styles: [
    { elementType: "geometry", stylers: [{ color: "#f5f5f5" }] },
    { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#616161" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#f5f5f5" }] },
    { featureType: "administrative.land_parcel", elementType: "labels.text.fill", stylers: [{ color: "#bdbdbd" }] },
    { featureType: "poi", elementType: "geometry", stylers: [{ color: "#eeeeee" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#c9c9c9" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#9e9e9e" }] }
  ]
};
const LIBRARIES = ['places', 'geometry'];
const OFF_ROUTE_DEGREES = 100 / 111320; // 100 m
const RETRY_MS = 10000;
const STILL_M = 20;
const MIN_VIEW_DEGREES = 0.0012; // about 130 m: any closer and no street is visible
const MIN_ROOM_PX = 60;
const EDGES = { top: 44, right: 0, bottom: 0, left: 0 };
// The route in use outlives the map, which is built again on every tab change: Google is not asked twice.
let lastRoute = { key: '', directions: null, from: null, at: 0 };
const NO_ROUTE = { directions: null, from: null, at: 0 };

// trip: {activeOrder, tripStatus} to draw in place of the food order (grocery jobs, Grocery/delivery/trip.js).
// edges: pixels of the map that are covered at each side (header, open trip card); a trip is shown in the rest.
const LiveMapWithApiKey = ({ googleMapsApiKey, trip, edges = EDGES, onMapClick, onMapLoad, onPathReceived, onPolylineReceived, zoom = 12 }) => {
  const { riderLocation, ...food } = useDeliveryStore();
  const { activeOrder, tripStatus } = trip || food;
  const routeKey = `${tripStatus}:${activeOrder?._id || ''}`;
  
  const { isLoaded, loadError } = useJsApiLoader(
    {
      id: 'delivery-live-map',
      googleMapsApiKey,
      libraries: LIBRARIES,
    }
  );

  const [route, setRoute] = useState(() => (lastRoute.key === routeKey ? lastRoute : NO_ROUTE));
  const { directions, from: routeFrom, at: lastDirectionsAt } = route;
  const [map, setMapInternal] = useState(null);
  const [zones, setZones] = useState([]);
  const lastBoundsUpdateRef = useRef(0);

  const handleMapLoad = (mapInstance) => {
    mapInstance.setOptions({
      disableDefaultUI: true,
      zoomControl: false,
      mapTypeControl: false,
      scaleControl: false,
      streetViewControl: false,
      rotateControl: true, // Enabled for front-view navigation
      fullscreenControl: false,
      tilt: 45, // 3D Perspective
    });
    setMapInternal(mapInstance);
    if (onMapLoad) onMapLoad(mapInstance);
  };

  const routeKeyRef = useRef(routeKey);
  useEffect(() => {
    if (routeKeyRef.current === routeKey) return;
    routeKeyRef.current = routeKey;
    lastBoundsUpdateRef.current = 0;
    setRoute(lastRoute.key === routeKey ? lastRoute : NO_ROUTE);
  }, [routeKey]);

  const parsePoint = useCallback((raw) => {
    if (!raw) return null;

    const nestedLocation = raw.location && typeof raw.location === 'object' ? raw.location : null;
    const locationCandidate = nestedLocation || raw;

    const coords = Array.isArray(locationCandidate?.coordinates)
      ? locationCandidate.coordinates
      : Array.isArray(locationCandidate?.location?.coordinates)
        ? locationCandidate.location.coordinates
        : null;

    if (coords?.length >= 2) {
      const lng = parseFloat(coords[0]);
      const lat = parseFloat(coords[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { lat, lng };
      }
    }

    const lat = parseFloat(
      locationCandidate?.lat ??
      locationCandidate?.latitude ??
      locationCandidate?.location?.lat ??
      locationCandidate?.location?.latitude
    );
    const lng = parseFloat(
      locationCandidate?.lng ??
      locationCandidate?.longitude ??
      locationCandidate?.location?.lng ??
      locationCandidate?.location?.longitude
    );

    return (Number.isFinite(lat) && Number.isFinite(lng)) ? { lat, lng } : null;
  }, []);

  const restaurantPoint = useMemo(
    () => parsePoint(activeOrder?.restaurantLocation) || parsePoint(activeOrder?.restaurantId) || parsePoint(activeOrder?.restaurant),
    [activeOrder?.restaurantLocation, activeOrder?.restaurantId, activeOrder?.restaurant, parsePoint],
  );
  const customerPoint = useMemo(
    () =>
      parsePoint(activeOrder?.customerLocation) ||
      parsePoint(activeOrder?.deliveryAddress) ||
      parsePoint(activeOrder?.customer_address) ||
      parsePoint(activeOrder?.user),
    [activeOrder?.customerLocation, activeOrder?.deliveryAddress, activeOrder?.customer_address, activeOrder?.user, parsePoint],
  );

  const targetLocation = useMemo(() => {
    if (!activeOrder) return null;
    if (tripStatus === 'PICKING_UP' || tripStatus === 'REACHED_PICKUP') {
      return restaurantPoint;
    }
    if (tripStatus === 'PICKED_UP' || tripStatus === 'REACHED_DROP') {
      return customerPoint;
    }
    return null;
  }, [activeOrder, tripStatus, restaurantPoint, customerPoint]);

  const parsedRiderLocation = useMemo(() => {
    if (!riderLocation) return null;
    const lat = parseFloat(riderLocation.lat || riderLocation.latitude);
    const lng = parseFloat(riderLocation.lng || riderLocation.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    let head = parseFloat(riderLocation.heading || 0);
    if ((!head || head === 0) && directions?.routes?.[0]?.overview_path?.length > 1) {
      const path = directions.routes[0].overview_path;
      let minDist = Infinity;
      let closestIdx = 0;
      for (let i = 0; i < path.length; i++) {
        const ptLat = typeof path[i].lat === 'function' ? path[i].lat() : path[i].lat;
        const ptLng = typeof path[i].lng === 'function' ? path[i].lng() : path[i].lng;
        const dLat = (ptLat - lat) * 111000;
        const dLng = (ptLng - lng) * 111000 * Math.cos((lat * Math.PI) / 180);
        const dist = Math.sqrt(dLat * dLat + dLng * dLng);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = i;
        }
      }
      const nextPt = path[closestIdx < path.length - 1 ? closestIdx + 1 : closestIdx];
      const prevPt = path[closestIdx < path.length - 1 ? closestIdx : Math.max(0, closestIdx - 1)];
      const p1 = { lat: typeof prevPt.lat === 'function' ? prevPt.lat() : prevPt.lat, lng: typeof prevPt.lng === 'function' ? prevPt.lng() : prevPt.lng };
      const p2 = { lat: typeof nextPt.lat === 'function' ? nextPt.lat() : nextPt.lat, lng: typeof nextPt.lng === 'function' ? nextPt.lng() : nextPt.lng };
      if (p1 && p2 && (p1.lat !== p2.lat || p1.lng !== p2.lng)) {
        head = calculateHeading(p1.lat, p1.lng, p2.lat, p2.lng);
      }
    }
    return { lat, lng, heading: head };
  }, [riderLocation, directions]);

  useEffect(() => { if (map) map.setZoom(zoom); }, [zoom, map]);

  const isOffCurrentRoute = useMemo(() => {
    if (!directions || !parsedRiderLocation || !window.google?.maps?.geometry?.poly) return false;
    const fullPath = directions.routes?.[0]?.overview_path;
    if (!fullPath?.length) return false;

    // Measured to the road itself: on a straight road the route's corner points are far apart.
    return !window.google.maps.geometry.poly.isLocationOnEdge(
      new window.google.maps.LatLng(parsedRiderLocation.lat, parsedRiderLocation.lng),
      new window.google.maps.Polyline({ path: fullPath }),
      OFF_ROUTE_DEGREES,
    );
  }, [directions, parsedRiderLocation]);

  // No route yet: asked again after a while, also when the rider stands still.
  const [retry, setRetry] = useState(0);
  const isMissing = Boolean(targetLocation) && !directions;
  useEffect(() => {
    if (!isMissing) return undefined;
    const timer = setInterval(() => setRetry((n) => n + 1), RETRY_MS);
    return () => clearInterval(timer);
  }, [isMissing]);

  useEffect(() => {
    if (directions && onPathReceived) {
      const path = directions.routes[0]?.overview_path;
      if (path) {
        const simplePath = path.map(p => ({
          lat: typeof p.lat === 'function' ? p.lat() : (p.lat || p.latitude),
          lng: typeof p.lng === 'function' ? p.lng() : (p.lng || p.longitude)
        }));
        onPathReceived(simplePath);
      }
    }
  }, [directions, onPathReceived]);

  // The route goes to the parent, which shows its distance and time and sends it to the customer's map.
  const polylineCallbackRef = useRef(onPolylineReceived);
  useEffect(() => { polylineCallbackRef.current = onPolylineReceived; });
  useEffect(() => {
    const found = directions?.routes?.[0];
    const rawPolyline = found?.overview_polyline;
    const encodedPolyline = typeof rawPolyline === 'string' ? rawPolyline : rawPolyline?.points || '';
    if (!encodedPolyline) return;
    polylineCallbackRef.current?.(encodedPolyline, {
      key: routeKeyRef.current,
      path: found.overview_path.map((p) => ({
        lat: typeof p.lat === 'function' ? p.lat() : p.lat,
        lng: typeof p.lng === 'function' ? p.lng() : p.lng,
      })),
      metres: found.legs?.[0]?.distance?.value,
      seconds: found.legs?.[0]?.duration?.value,
    });
  }, [directions]);

  // A new route after 5 s (<500 m) / 20 s (<2 km) / 60 s, or 10 s without one or off its road; one request at
  // a time, not one for every redraw. The road from the same place is the same: a rider who waits at a stop
  // needs no new one.
  const requestRef = useRef({ key: '', at: 0 });
  useEffect(() => {
    if (!isLoaded || !parsedRiderLocation || !targetLocation) return;
    const metresFrom = (point) => getHaversineDistance(point.lat, point.lng, parsedRiderLocation.lat, parsedRiderLocation.lng);
    if (directions && routeFrom && metresFrom(routeFrom) < STILL_M) return;

    const now = Date.now();
    const left = metresFrom(targetLocation);
    const wait = !directions || isOffCurrentRoute ? RETRY_MS : left > 2000 ? 60000 : left > 500 ? 20000 : 5000;
    if (now - lastDirectionsAt < wait) return;

    const pending = requestRef.current;
    if (pending.key === routeKey && now - pending.at < RETRY_MS) return;
    requestRef.current = { key: routeKey, at: now };
    // Legacy DirectionsService -> Routes API for keys without the legacy APIs (utils/mapsCompat).
    installMapsCompat();
    new window.google.maps.DirectionsService().route(
      { origin: { lat: parsedRiderLocation.lat, lng: parsedRiderLocation.lng }, destination: targetLocation, travelMode: 'DRIVING' },
      (result, status) => {
        if (requestRef.current.key === routeKey) requestRef.current = { key: '', at: 0 };
        if (routeKeyRef.current !== routeKey) return; // the trip has moved on
        // After a failure the old route stays, and the next request waits.
        lastRoute = {
          key: routeKey,
          ...(status === 'OK' && result ? { directions: result, from: parsedRiderLocation } : { directions, from: routeFrom }),
          at: Date.now(),
        };
        setRoute(lastRoute);
        lastBoundsUpdateRef.current = 0;
      },
    );
  }, [isLoaded, parsedRiderLocation, targetLocation, isOffCurrentRoute, directions, routeFrom, lastDirectionsAt, routeKey, retry]);

  useEffect(() => {
    (async () => {
      try {
        const response = await zoneAPI.getPublicZones();
        const rawZones = response?.data?.data?.zones;
        if (response?.data?.success && Array.isArray(rawZones)) {
          const formattedZones = rawZones.map(zone => ({
            ...zone,
            paths: (Array.isArray(zone.coordinates) ? zone.coordinates : [])
              .map(coord => ({ lat: Number(coord.latitude), lng: Number(coord.longitude) }))
              .filter(coord => Number.isFinite(coord.lat) && Number.isFinite(coord.lng))
          })).filter(z => z.paths.length >= 3);
          setZones(formattedZones);
        }
      } catch (err) {}
    })();
  }, []);

  const restaurantMarkerUrl = useMemo(() => {
    if (!activeOrder) return 'https://cdn-icons-png.flaticon.com/512/3170/3170733.png';
    return activeOrder.restaurantImage || activeOrder.restaurant?.logo || activeOrder.restaurant?.profileImage || 'https://cdn-icons-png.flaticon.com/512/3170/3170733.png';
  }, [activeOrder]);

  const customerMarkerUrl = useMemo(() => {
    if (!activeOrder) return 'https://cdn-icons-png.flaticon.com/512/1275/1275302.png';
    return activeOrder.customerImage || activeOrder.user?.logo || activeOrder.user?.profileImage || 'https://cdn-icons-png.flaticon.com/512/1275/1275302.png';
  }, [activeOrder]);

  // On a trip: the rider, the next stop and the road between them, in the part of the map that is not
  // covered. Without one the map follows the rider (`center` below) at the usual zoom.
  const isFramedRef = useRef(false);
  const { top, right, bottom, left } = edges;
  useEffect(() => { lastBoundsUpdateRef.current = 0; }, [top, right, bottom, left]);
  useEffect(() => {
    if (!map || !window.google?.maps) return;
    if (!targetLocation) {
      if (isFramedRef.current) map.setZoom(zoom);
      isFramedRef.current = false;
      return;
    }

    const now = Date.now();
    if (now - lastBoundsUpdateRef.current < 12000) return;
    lastBoundsUpdateRef.current = now;
    isFramedRef.current = true;

    const bounds = new window.google.maps.LatLngBounds();
    [targetLocation, parsedRiderLocation, ...(directions?.routes?.[0]?.overview_path || [])]
      .filter(Boolean)
      .forEach((point) => bounds.extend(point));
    const [lat, lng] = [bounds.getCenter().lat(), bounds.getCenter().lng()];
    [-1, 1].forEach((side) => bounds.extend({ lat: lat + (side * MIN_VIEW_DEGREES) / 2, lng: lng + (side * MIN_VIEW_DEGREES) / 2 }));

    const room = map.getDiv().offsetHeight - top - bottom;
    const margin = Math.min(36, Math.max(12, room / 6)); // for the rider's and the stop's picture
    const under = Math.max(0, MIN_ROOM_PX - room); // low screens: a part goes under the card
    map.fitBounds(bounds, { top: top + margin, right: right + 36, bottom: Math.max(0, bottom - under) + margin, left: left + 36 });
  }, [map, zoom, parsedRiderLocation, targetLocation, directions, top, right, bottom, left]);

  const { remainingPath, traveledPath } = useMemo(() => {
    const maps = window.google?.maps;
    const spherical = maps?.geometry?.spherical;
    const fullPath = directions?.routes?.[0]?.overview_path;
    if (!parsedRiderLocation || !maps || !spherical || !Array.isArray(fullPath)) {
      return { remainingPath: [], traveledPath: [] };
    }

    if (!fullPath || fullPath.length === 0) return { remainingPath: [], traveledPath: [] };

    let closestIndex = 0;
    let minDistance = Infinity;
    const riderLatLng = new maps.LatLng(parsedRiderLocation.lat, parsedRiderLocation.lng);

    for (let i = 0; i < fullPath.length; i++) {
      const distance = spherical.computeDistanceBetween(riderLatLng, fullPath[i]);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = i;
      }
    }

    let startIndex = closestIndex;
    if (closestIndex < fullPath.length - 1) {
      const distToCurrent = spherical.computeDistanceBetween(riderLatLng, fullPath[closestIndex]);
      const distToNext = spherical.computeDistanceBetween(riderLatLng, fullPath[closestIndex + 1]);
      const segmentLen = spherical.computeDistanceBetween(fullPath[closestIndex], fullPath[closestIndex + 1]);
      
      if (distToNext < segmentLen && distToNext < distToCurrent) {
        startIndex = closestIndex + 1;
      }
    }

    const riderPoint = { lat: parsedRiderLocation.lat, lng: parsedRiderLocation.lng };
    const toObj = (p) => ({
      lat: typeof p.lat === 'function' ? p.lat() : p.lat,
      lng: typeof p.lng === 'function' ? p.lng() : p.lng
    });

    const traveled = fullPath.slice(0, startIndex).map(toObj);
    traveled.push(riderPoint);

    const remaining = [riderPoint, ...fullPath.slice(startIndex).map(toObj)];

    return { remainingPath: remaining, traveledPath: traveled };
  }, [directions, parsedRiderLocation]);

  const mapCenter = parsedRiderLocation || targetLocation;
  const [center, setCenter] = useState(null);
  if (mapCenter && mapCenter !== center && (!center || !targetLocation)) setCenter(mapCenter);

  if (loadError) return <div className="absolute inset-0 flex items-center justify-center bg-gray-50 text-red-500 font-bold">Map Load Error</div>;
  if (!isLoaded) return <div className="absolute inset-0 flex items-center justify-center bg-gray-50"><div className="w-10 h-10 border-4 border-green-500 border-t-transparent rounded-full animate-spin" /></div>;

  if (!mapCenter) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-gray-50 px-8 text-center">
        <div>
          <p className="font-black text-gray-900">Current location unavailable</p>
          <p className="mt-2 text-sm font-medium text-gray-500">Enable precise location to view your delivery zone.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-0 text-gray-900 overflow-hidden flex flex-col">
      <GoogleMap
        onLoad={handleMapLoad}
        mapContainerStyle={mapContainerStyle}
        center={center || mapCenter}
        zoom={zoom}
        heading={parsedRiderLocation?.heading || 0}
        tilt={45}
        onClick={(e) => onMapClick?.(e.latLng.lat(), e.latLng.lng())}
        options={mapOptions}
      >
        {traveledPath.length > 0 && (
          <Polyline 
            path={traveledPath} 
            options={{ 
              strokeColor: '#9ca3af', 
              strokeOpacity: 0.5, 
              strokeWeight: 4, 
              zIndex: 10,
              icons: [{
                icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 2 },
                offset: '0',
                repeat: '10px'
              }]
            }} 
          />
        )}

        {remainingPath.length > 0 && (
          <Polyline 
            path={remainingPath} 
            options={{ 
              strokeColor: '#A67C1A', 
              strokeOpacity: 0.9, 
              strokeWeight: 8, 
              zIndex: 12 
            }} 
          />
        )}

        {parsedRiderLocation && (
          <OverlayView position={parsedRiderLocation} mapPaneName={OverlayView.MARKER_LAYER}>
            <div style={{ transform: `translate(-50%, -50%) rotate(${parsedRiderLocation.heading || 0}deg)`, transition: 'transform 0.5s linear' }} className="relative w-[72px] h-[72px]">
              <img src="/MapRider.png" alt="Rider" className="w-full h-full object-contain" />
            </div>
          </OverlayView>
        )}

        {restaurantPoint && (
          <Marker
            position={restaurantPoint}
            icon={{
              url: restaurantMarkerUrl,
              scaledSize: new window.google.maps.Size(44, 44),
              anchor: new window.google.maps.Point(22, 22)
            }}
          />
        )}

        {customerPoint && (
          <Marker
            position={customerPoint}
            icon={{
              url: customerMarkerUrl,
              scaledSize: new window.google.maps.Size(44, 44),
              anchor: new window.google.maps.Point(22, 22)
            }}
          />
        )}

        {zones.map((zone) => (
          <Polygon key={zone._id} paths={zone.paths} options={{ fillColor: "#22c55e", fillOpacity: 0.03, strokeColor: "#22c55e", strokeOpacity: 0.1, strokeWeight: 1, zIndex: 1 }} />
        ))}
      </GoogleMap>
    </div>
  );
};

export const LiveMap = (props) => {
  const DELIVERY_GOOGLE_MAPS_API_KEY = getGoogleMapsApiKeySync();
  if (!DELIVERY_GOOGLE_MAPS_API_KEY) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-gray-50 px-8 text-center">
        <div>
          <p className="font-black text-gray-900">Map is not configured</p>
          <p className="mt-2 text-sm font-medium text-gray-500">Set GOOGLE_MAPS_API_KEY in Admin &gt; Environment Managements.</p>
        </div>
      </div>
    );
  }

  return <LiveMapWithApiKey {...props} googleMapsApiKey={DELIVERY_GOOGLE_MAPS_API_KEY} />;
};

export default LiveMap;
