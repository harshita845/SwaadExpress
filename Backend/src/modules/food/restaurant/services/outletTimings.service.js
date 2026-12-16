import mongoose from 'mongoose';
import { ValidationError } from '../../../../core/auth/errors.js';
import { FoodRestaurantOutletTimings } from '../models/outletTimings.model.js';
import { invalidateCache } from '../../../../middleware/cache.js';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const normalizeDay = (value) => {
    const v = String(value || '').trim();
    if (!v) return null;
    const exact = DAY_NAMES.find((d) => d.toLowerCase() === v.toLowerCase());
    if (exact) return exact;
    const abbr = v.slice(0, 3).toLowerCase();
    const match = DAY_NAMES.find((d) => d.toLowerCase().startsWith(abbr));
    return match || null;
};

const normalizeTime = (value, fallback) => {
    const raw = String(value || '').trim();
    if (!raw) return fallback;
    // Accept "HH:mm" or "H:mm"
    const m = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return fallback;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return fallback;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

const defaultTimings = () =>
    DAY_NAMES.map((day) => ({
        day,
        isOpen: true,
        openingTime: '09:00',
        closingTime: '22:00'
    }));

const toClientShape = (doc) => {
    const timings = Array.isArray(doc?.timings) ? doc.timings : [];
    const map = {};
    for (const day of DAY_NAMES) {
        const found = timings.find((t) => normalizeDay(t?.day) === day);
        const isOpen = found ? found.isOpen !== false : true;
        map[day] = {
            isOpen,
            openingTime: isOpen ? normalizeTime(found?.openingTime, '09:00') : '',
            closingTime: isOpen ? normalizeTime(found?.closingTime, '22:00') : ''
        };
    }
    return map;
};

/**
 * The weekly hours a restaurant really runs on, keyed by day. Every place that shows or enforces
 * "open / closed" must use this, so the home page, restaurant page and checkout always agree:
 *   1. hours saved in Outlet timings, else
 *   2. the onboarding hours on the restaurant (openDays / openingTime / closingTime), else
 *   3. every day 09:00-22:00.
 */
export function resolveWeeklyTimings(savedTimings, restaurant) {
    if (Array.isArray(savedTimings) && savedTimings.length > 0) {
        return toClientShape({ timings: savedTimings });
    }
    if (!restaurant) return toClientShape({ timings: defaultTimings() });

    const { openDays, openingTime, closingTime } = restaurant;
    const hasOpenDays = Array.isArray(openDays) && openDays.length > 0;
    return toClientShape({
        timings: DAY_NAMES.map((day) => ({
            day,
            isOpen: hasOpenDays ? openDays.some((d) => normalizeDay(d) === day) : true,
            openingTime,
            closingTime
        }))
    });
}

/** Same hours as a list ([{ day, isOpen, openingTime, closingTime }]), the shape list APIs return. */
export const toTimingsList = (weekly) => DAY_NAMES.map((day) => ({ day, ...weekly[day] }));

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const toMinutes = (value) => {
    const [h, m] = String(value).split(':').map(Number);
    return h * 60 + m;
};

/**
 * Is the restaurant inside its hours at `at`? Hours are Indian time whatever the server timezone.
 * Same rules as the apps' getRestaurantAvailabilityStatus (closing minute included, equal times =
 * 24 hours, closing before opening = past midnight).
 */
export function isOpenAt(weekly, at = new Date()) {
    const ist = new Date(at.getTime() + IST_OFFSET_MS);
    const today = weekly[DAY_NAMES[(ist.getUTCDay() + 6) % 7]];
    if (!today?.isOpen) return false;

    const now = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    const open = toMinutes(today.openingTime);
    const close = toMinutes(today.closingTime);
    if (open === close) return true;
    return close > open ? now >= open && now <= close : now >= open || now <= close;
}

/** Refuse an order when the restaurant is closed now, or at the scheduled time for a later order. */
export async function assertRestaurantOpenForOrder(restaurant, scheduledAt = null) {
    const doc = await FoodRestaurantOutletTimings.findOne({ restaurantId: restaurant._id }).select('timings').lean();
    const weekly = resolveWeeklyTimings(doc?.timings, restaurant);
    const now = new Date();
    const scheduled = scheduledAt ? new Date(scheduledAt) : null;
    const isLater = Boolean(scheduled && scheduled > now);
    if (isOpenAt(weekly, isLater ? scheduled : now)) return;

    const name = restaurant.restaurantName || 'This restaurant';
    throw new ValidationError(isLater
        ? `${name} is closed at the time you selected. Please choose another time.`
        : `${name} is closed right now. Please order when it opens.`);
}

/** Map of restaurant id -> weekly hours for restaurant docs that include openDays / openingTime / closingTime. */
export async function getWeeklyTimingsByRestaurant(restaurants) {
    const docs = await FoodRestaurantOutletTimings
        .find({ restaurantId: { $in: restaurants.map((r) => r._id) } })
        .select('restaurantId timings')
        .lean();
    const saved = new Map(docs.map((d) => [String(d.restaurantId), d.timings]));
    return new Map(restaurants.map((r) => [String(r._id), resolveWeeklyTimings(saved.get(String(r._id)), r)]));
}

/** Open/closed is shown from cached restaurant lists and pages: drop them once hours or status change. */
export async function invalidateRestaurantAvailabilityCache() {
    await Promise.all(
        ['restaurants:*', 'restaurant_detail:*', 'restaurant_timings:*', 'foods:*', 'cache:search*'].map(invalidateCache)
    );
}

export async function getOutletTimingsForRestaurant(restaurantId) {
    if (!restaurantId || !mongoose.Types.ObjectId.isValid(String(restaurantId))) {
        throw new ValidationError('Invalid restaurant id');
    }
    const doc = await FoodRestaurantOutletTimings.findOne({ restaurantId }).select('timings updatedAt').lean();
    if (doc?.timings?.length > 0) return { outletTimings: resolveWeeklyTimings(doc.timings) };

    const { FoodRestaurant } = await import('../models/restaurant.model.js');
    const restaurant = await FoodRestaurant.findById(restaurantId).select('openDays openingTime closingTime').lean();
    return { outletTimings: resolveWeeklyTimings(null, restaurant) };
}

export async function upsertOutletTimingsForRestaurant(restaurantId, outletTimings) {
    if (!restaurantId || !mongoose.Types.ObjectId.isValid(String(restaurantId))) {
        throw new ValidationError('Invalid restaurant id');
    }
    if (!outletTimings || typeof outletTimings !== 'object' || Array.isArray(outletTimings)) {
        throw new ValidationError('outletTimings must be an object keyed by day name');
    }

    const timings = DAY_NAMES.map((day) => {
        const src = outletTimings[day] && typeof outletTimings[day] === 'object' ? outletTimings[day] : {};
        const isOpen = src.isOpen !== false;
        return {
            day,
            isOpen,
            openingTime: isOpen ? normalizeTime(src.openingTime, '09:00') : '',
            closingTime: isOpen ? normalizeTime(src.closingTime, '22:00') : ''
        };
    });

    const doc = await FoodRestaurantOutletTimings.findOneAndUpdate(
        { restaurantId },
        { $set: { timings } },
        { upsert: true, new: true, setDefaultsOnInsert: true, projection: 'timings updatedAt' }
    ).lean();
    await invalidateRestaurantAvailabilityCache();

    return { outletTimings: toClientShape(doc) };
}

