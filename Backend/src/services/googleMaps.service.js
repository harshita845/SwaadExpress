import { config } from '../config/env.js';
import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

let redisClient = null;
if (config.redisEnabled && config.redisUrl) {
    redisClient = new Redis(config.redisUrl);
}

// Each process also remembers distances itself (with or without Redis), so a list that is
// opened again is answered at once and Google is not asked the same thing twice.
const MEMORY_MS = 60 * 60 * 1000;
const MEMORY_MAX = 10000;
const memory = new Map();

const recall = (key) => {
    const hit = memory.get(key);
    if (!hit) return null;
    if (hit.until > Date.now()) return hit.info;
    memory.delete(key);
    return null;
};

const remember = (key, info) => {
    memory.delete(key);
    memory.set(key, { info, until: Date.now() + MEMORY_MS });
    if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value);
};

// A list of restaurants does not wait longer than this for Google.
const LIST_WAIT_MS = 1500;
// About 10 metres: the phone's position is never exactly the same twice.
const nearby = (value) => Math.round(Number(value) * 10000) / 10000;

/**
 * Calculates the driving distance between a single origin and multiple destinations
 * using the Google Maps Distance Matrix API.
 * Uses Redis caching to minimize API calls (caches for 24 hours).
 *
 * @param {Object} from { lat, lng }
 * @param {Array<Object>} destinations [{ id, lat, lng }]
 * @param {Object} [options]
 * @param {boolean} [options.list] distances only shown in a list: the position is taken to about
 *   10 metres, and a slow answer from Google is left out this time (it is there the next time).
 * @returns {Promise<Map<string, Object>>} Map of destination ID to distance info
 */
export async function getDrivingDistances(from, destinations, { list = false } = {}) {
    const resultMap = new Map();
    if (!from || !from.lat || !from.lng || !destinations || destinations.length === 0) {
        return resultMap;
    }
    const origin = list ? { lat: nearby(from.lat), lng: nearby(from.lng) } : from;

    const apiKey = config.googleMapsApiKey;
    if (!apiKey) {
        logger.warn('Google Maps API key missing. Returning empty distances.');
        return resultMap;
    }

    const originKey = `${origin.lat},${origin.lng}`;
    const destinationsToFetch = [];

    // Check Cache First
    for (const dest of destinations) {
        if (!dest.lat || !dest.lng) continue;
        const destKey = `${dest.lat},${dest.lng}`;
        const cacheKey = `distance:${originKey}:${destKey}`;

        const known = recall(cacheKey);
        if (known) {
            resultMap.set(String(dest.id), known);
            continue;
        }

        try {
            const cached = redisClient ? await redisClient.get(cacheKey) : null;
            if (cached) {
                const info = JSON.parse(cached);
                remember(cacheKey, info);
                resultMap.set(String(dest.id), info);
                continue;
            }
        } catch (err) {
            logger.warn(`Redis get error: ${err.message}`);
        }

        destinationsToFetch.push(dest);
    }

    if (destinationsToFetch.length === 0) {
        return resultMap;
    }

    // Google API limits to 25 destinations per request usually: ask for each 25 at the same time.
    const CHUNK_SIZE = 25;
    const chunks = [];
    for (let i = 0; i < destinationsToFetch.length; i += CHUNK_SIZE) {
        chunks.push(destinationsToFetch.slice(i, i + CHUNK_SIZE));
    }
    const asked = Promise.all(chunks.map(async (chunk) => {
        // Routes API route matrix first (new keys have no legacy Distance Matrix API).
        const matrix = await fetchRouteMatrix(origin, chunk, apiKey);
        if (matrix) {
            for (const [destIndex, distanceInfo] of matrix) {
                const dest = chunk[destIndex];
                if (!dest) continue;
                resultMap.set(String(dest.id), distanceInfo);
                const cacheKey = `distance:${originKey}:${dest.lat},${dest.lng}`;
                remember(cacheKey, distanceInfo);
                if (redisClient) {
                    await redisClient.set(cacheKey, JSON.stringify(distanceInfo), 'EX', 86400).catch(() => {});
                }
            }
            return;
        }

        const destStrings = chunk.map(d => `${d.lat},${d.lng}`).join('|');
        const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${originKey}&destinations=${destStrings}&key=${apiKey}&mode=driving`;

        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            const res = await fetch(url, { signal: controller.signal });
            clearTimeout(timeout);
            const data = await res.json();

            if (data.status === 'OK' && data.rows && data.rows.length > 0) {
                const elements = data.rows[0].elements;
                for (let j = 0; j < chunk.length; j++) {
                    const el = elements[j];
                    if (el && el.status === 'OK') {
                        const distanceInfo = {
                            distanceText: el.distance.text, // e.g. "2.6 km"
                            distanceValue: el.distance.value, // e.g. 2600 (meters)
                            durationText: el.duration.text,
                            durationValue: el.duration.value
                        };
                        
                        resultMap.set(String(chunk[j].id), distanceInfo);
                        
                        // Cache result for 24 hours
                        const destKey = `${chunk[j].lat},${chunk[j].lng}`;
                        const cacheKey = `distance:${originKey}:${destKey}`;
                        remember(cacheKey, distanceInfo);
                        if (redisClient) {
                            await redisClient.set(cacheKey, JSON.stringify(distanceInfo), 'EX', 86400).catch(() => {});
                        }
                    }
                }
            } else {
                logger.warn(`Google Distance Matrix API returned status: ${data.status}. Error: ${data.error_message}`);
            }
        } catch (err) {
            logger.error(`Error fetching distance matrix: ${err.message}`);
        }
    }));

    if (!list) {
        await asked;
        return resultMap;
    }
    let timer;
    await Promise.race([asked, new Promise((resolve) => { timer = setTimeout(resolve, LIST_WAIT_MS); })]);
    clearTimeout(timer);
    return new Map(resultMap);
}

const formatDistanceText = (meters) => (meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`);
const formatDurationText = (seconds) => {
    const mins = Math.max(1, Math.round(seconds / 60));
    if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
    const h = Math.floor(mins / 60);
    const rest = mins % 60;
    return `${h} hour${h === 1 ? '' : 's'}${rest ? ` ${rest} min${rest === 1 ? '' : 's'}` : ''}`;
};

/**
 * Routes API computeRouteMatrix for one origin and up to 25 destinations.
 * Resolves to Map<destinationIndex, {distanceText, distanceValue, durationText, durationValue}>,
 * or null when the Routes API is unavailable (the caller then uses the legacy Distance Matrix).
 */
async function fetchRouteMatrix(origin, destinations, apiKey) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const waypoint = (p) => ({ waypoint: { location: { latLng: { latitude: Number(p.lat), longitude: Number(p.lng) } } } });
    try {
        const res = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
            method: 'POST',
            signal: controller.signal,
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask': 'originIndex,destinationIndex,distanceMeters,duration,condition,status',
            },
            body: JSON.stringify({
                origins: [waypoint(origin)],
                destinations: destinations.map(waypoint),
                travelMode: 'DRIVE',
                routingPreference: 'TRAFFIC_UNAWARE',
            }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data)) {
            logger.warn(`Google Routes API matrix: ${res.status} ${String(data?.error?.message || data?.[0]?.error?.message || '').slice(0, 160)}`);
            return null;
        }
        const out = new Map();
        for (const el of data) {
            if (el?.condition !== 'ROUTE_EXISTS' || el.distanceMeters == null) continue;
            const seconds = Number(String(el.duration || '0s').replace(/s$/, '')) || 0;
            const meters = Number(el.distanceMeters) || 0;
            out.set(Number(el.destinationIndex) || 0, {
                distanceText: formatDistanceText(meters),
                distanceValue: meters,
                durationText: formatDurationText(seconds),
                durationValue: Math.round(seconds),
            });
        }
        return out;
    } catch (err) {
        logger.warn(`Google Routes API matrix failed: ${err.message}`);
        return null;
    } finally {
        clearTimeout(timeout);
    }
}
