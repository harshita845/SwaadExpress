/**
 * Zone scoping for customer-facing endpoints.
 *
 * A customer only ever sees restaurants (and their items, offers, banners) of the zone they are
 * in. The zone comes from the X-Zone-Id header / ?zoneId (set by the apps after /zones/detect),
 * or, when that is missing, from the customer's coordinates (?lat/&lng or X-User-Lat/X-User-Lng).
 * No resolvable zone means "out of service": listings come back empty, never from every zone.
 */
import mongoose from 'mongoose';
import { FoodZone } from '../modules/food/admin/models/zone.model.js';
import { FoodRestaurant } from '../modules/food/restaurant/models/restaurant.model.js';

const ZONES_TTL_MS = 30 * 1000;
let zonesCache = { at: 0, zones: null };

const toFinite = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    return Number.isFinite(n) ? n : null;
};

// Ray-casting point-in-polygon for lat/lng polygons.
export const isPointInPolygon = (lat, lng, polygon) => {
    if (!Array.isArray(polygon) || polygon.length < 3) return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].longitude;
        const yi = polygon[i].latitude;
        const xj = polygon[j].longitude;
        const yj = polygon[j].latitude;
        const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
};

const toRadians = (value) => (value * Math.PI) / 180;

export const getDistanceKm = (lat1, lng1, lat2, lng2) => {
    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const getZoneRadiusKm = (zone) => {
    if (!zone?.isRadiusEnabled) return null;
    const radius = toFinite(zone?.serviceRadius);
    if (radius === null || radius < 0) return null;
    return zone.unit === 'miles' ? radius * 1.60934 : radius;
};

export const isPointWithinZoneRadius = (lat, lng, zone) => {
    const centerLat = toFinite(zone?.centerPoint?.latitude);
    const centerLng = toFinite(zone?.centerPoint?.longitude);
    const radiusKm = getZoneRadiusKm(zone);
    if (centerLat === null || centerLng === null || radiusKm === null) return false;
    return getDistanceKm(lat, lng, centerLat, centerLng) <= radiusKm;
};

export const doesZoneServePoint = (lat, lng, zone) => {
    if (zone?.isRadiusEnabled) return isPointWithinZoneRadius(lat, lng, zone);
    const coords = Array.isArray(zone?.coordinates) ? zone.coordinates : [];
    return coords.length >= 3 ? isPointInPolygon(lat, lng, coords) : false;
};

/** Active zones, cached briefly (zones change rarely; admin edits show up within 30s). */
export const getActiveZones = async () => {
    const now = Date.now();
    if (zonesCache.zones && now - zonesCache.at < ZONES_TTL_MS) return zonesCache.zones;
    const zones = await FoodZone.find({ isActive: true }).lean();
    zonesCache = { at: now, zones };
    return zones;
};

/** The active zone serving this point, or null. */
export const findZoneForPoint = async (lat, lng) => {
    const la = toFinite(lat);
    const ln = toFinite(lng);
    if (la === null || ln === null) return null;
    const zones = await getActiveZones();
    return zones.find((zone) => doesZoneServePoint(la, ln, zone)) || null;
};

const isValidId = (v) => {
    const s = String(v ?? '').trim();
    return s && s !== 'null' && s !== 'undefined' && mongoose.Types.ObjectId.isValid(s) ? s : null;
};

/**
 * The customer's zone id (string) for this request, or null when out of service.
 * Explicit zone (header/query) wins if it is an active zone; otherwise the coordinates decide.
 */
export const resolveRequestZoneId = async (req) => {
    if (req._resolvedZoneId !== undefined) return req._resolvedZoneId;

    let resolved = null;
    const explicit = isValidId(req.headers?.['x-zone-id']) || isValidId(req.query?.zoneId) || isValidId(req.zoneId);
    if (explicit) {
        const zones = await getActiveZones();
        if (zones.some((z) => String(z._id) === explicit)) resolved = explicit;
    }
    if (!resolved) {
        const lat = req.query?.lat ?? req.headers?.['x-user-lat'];
        const lng = req.query?.lng ?? req.headers?.['x-user-lng'];
        const zone = await findZoneForPoint(lat, lng);
        if (zone) resolved = String(zone._id);
    }

    req._resolvedZoneId = resolved;
    return resolved;
};

/** True when the restaurant (doc or populated ref with zoneId) belongs to the zone. */
export const isRestaurantInZone = (restaurant, zoneId) =>
    Boolean(zoneId && restaurant?.zoneId && String(restaurant.zoneId) === String(zoneId));

/** Ids of approved restaurants in the zone. */
export const getZoneRestaurantIds = async (zoneId) => {
    if (!isValidId(zoneId)) return [];
    return FoodRestaurant.distinct('_id', { zoneId: new mongoose.Types.ObjectId(String(zoneId)), status: 'approved' });
};

/** Cache-key suffix so cached responses are never shared across zones. */
export const zoneCacheKeySuffix = (req) => {
    const zone = isValidId(req.headers?.['x-zone-id']) || isValidId(req.query?.zoneId) || '';
    if (zone) return `|zone=${zone}`;
    const lat = toFinite(req.query?.lat ?? req.headers?.['x-user-lat']);
    const lng = toFinite(req.query?.lng ?? req.headers?.['x-user-lng']);
    return lat !== null && lng !== null ? `|ll=${lat.toFixed(3)},${lng.toFixed(3)}` : '|zone=none';
};

/**
 * Route guard for /restaurants/:id[/menu|/addons|/outlet-timings]: a customer whose zone is known
 * gets 404 for a restaurant of another zone. Without a known zone (order history, deep links before
 * location is set) the restaurant stays reachable; listings are what keep other zones out of sight.
 */
export const restrictRestaurantToRequestZone = async (req, res, next) => {
    try {
        const value = String(req.params?.id || '').trim();
        if (!value) return next();
        const zoneId = await resolveRequestZoneId(req);
        if (!zoneId) return next();

        const filter = /^[0-9a-fA-F]{24}$/.test(value)
            ? { _id: value }
            : { restaurantNameNormalized: value.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim() };
        const restaurant = await FoodRestaurant.findOne(filter).select('zoneId').lean();
        if (restaurant && !isRestaurantInZone(restaurant, zoneId)) {
            return res.status(404).json({ success: false, message: 'This restaurant does not deliver to your location' });
        }
        return next();
    } catch (error) {
        return next(error);
    }
};
