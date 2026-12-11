import { config } from '../../../../config/env.js';
import { logger } from '../../../../utils/logger.js';

/**
 * Fetches an encoded polyline from Google Directions API.
 * This should be called ONLY ONCE per order assignment to save costs.
 * @param {Object} origin - { lat, lng }
 * @param {Object} destination - { lat, lng }
 * @returns {Promise<string>} - Encoded polyline points
 */
export async function fetchPolyline(origin, destination) {
    const apiKey = config.googleMapsApiKey;
    if (!apiKey) {
        logger.warn('Google Maps API key missing. Polyline fetch skipped.');
        return '';
    }

    // Routes API first (keys created after March 2025 have no legacy Directions API), then legacy.
    const routesPolyline = await fetchPolylineFromRoutesApi(origin, destination, apiKey);
    if (routesPolyline) return routesPolyline;

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const originStr = `${origin.lat},${origin.lng}`;
        const destStr = `${destination.lat},${destination.lng}`;
        const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${originStr}&destination=${destStr}&key=${apiKey}`;

        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        const data = await res.json();

        if (data.status === 'OK' && data.routes?.length > 0) {
            return data.routes[0].overview_polyline?.points || '';
        } else {
            logger.warn(`Google Directions API returned status: ${data.status}. Message: ${data.error_message || 'No routes found'}`);
        }
    } catch (err) {
        logger.error(`Error fetching polyline from Google: ${err.message}`);
    }

    return '';
}

/** Encoded overview polyline from the Routes API (computeRoutes), or '' when unavailable. */
async function fetchPolylineFromRoutesApi(origin, destination, apiKey) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
            method: 'POST',
            signal: controller.signal,
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask': 'routes.polyline.encodedPolyline',
            },
            body: JSON.stringify({
                origin: { location: { latLng: { latitude: Number(origin.lat), longitude: Number(origin.lng) } } },
                destination: { location: { latLng: { latitude: Number(destination.lat), longitude: Number(destination.lng) } } },
                travelMode: 'DRIVE',
                routingPreference: 'TRAFFIC_UNAWARE',
            }),
        });
        const data = await res.json().catch(() => ({}));
        const polyline = data?.routes?.[0]?.polyline?.encodedPolyline || '';
        if (!polyline && data?.error) {
            logger.warn(`Google Routes API: ${data.error.status || res.status} ${String(data.error.message || '').slice(0, 160)}`);
        }
        return polyline;
    } catch (err) {
        logger.warn(`Google Routes API polyline failed: ${err.message}`);
        return '';
    } finally {
        clearTimeout(timeout);
    }
}
