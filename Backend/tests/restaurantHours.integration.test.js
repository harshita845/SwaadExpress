/**
 * Opening hours: the home list, the restaurant page and order placement must always agree, and a
 * closed restaurant must never receive an order. Runs on an in-memory MongoDB only.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.GOOGLE_MAPS_API_KEY = '';
process.env.VITE_GOOGLE_MAPS_API_KEY = '';

let replSet = null;
let skipReason = '';
try {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
} catch {
    skipReason = 'mongodb-memory-server is not installed';
}
const opts = { skip: skipReason || false };

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const week = (day) => Object.fromEntries(DAYS.map((d) => [d, day]));
const ids = { zone: new mongoose.Types.ObjectId(), restaurant: new mongoose.Types.ObjectId(), user: new mongoose.Types.ObjectId() };
let hours, restaurants, orders;

before(async () => {
    hours = await import('../src/modules/food/restaurant/services/outletTimings.service.js');
    if (!replSet) return;
    await mongoose.connect(replSet.getUri(), { dbName: 'restaurant_hours_test' });
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    restaurants = await import('../src/modules/food/restaurant/services/restaurant.service.js');
    orders = await import('../src/modules/food/orders/services/order.service.js');
    const { FoodZone } = await import('../src/modules/food/admin/models/zone.model.js');
    await import('../src/core/users/user.model.js');
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
    await FoodZone.collection.insertOne({
        _id: ids.zone, name: 'Indore Zone', isActive: true, isRadiusEnabled: false,
        coordinates: [
            { latitude: 22.6, longitude: 75.75 }, { latitude: 22.85, longitude: 75.75 },
            { latitude: 22.85, longitude: 76 }, { latitude: 22.6, longitude: 76 },
        ],
    });
    // No hours at all, exactly like the restaurants on the live site.
    await mongoose.model('FoodRestaurant').collection.insertOne({
        _id: ids.restaurant, restaurantName: 'No Hours Cafe', restaurantNameNormalized: 'no hours cafe',
        status: 'approved', isAcceptingOrders: true, zoneId: ids.zone, openDays: [],
        location: { type: 'Point', coordinates: [75.8577, 22.7196] },
    });
    await mongoose.model('FoodUser').collection.insertOne({
        _id: ids.user, name: 'Customer', phone: '9000000002', role: 'USER', codEnabled: true, isActive: true,
    });
});

after(async () => {
    if (!replSet) return;
    await mongoose.disconnect();
    await replSet.stop();
});

const place = (extra = {}) => orders.createOrder(String(ids.user), {
    restaurantId: String(ids.restaurant), paymentMethod: 'cash',
    items: [{ itemId: 'i1', name: 'Thali', price: 200, quantity: 1 }],
    pricing: { subtotal: 200, total: 200 },
    address: {
        fullName: 'Customer', phone: '9000000002', street: 'MG Road', city: 'Indore', state: 'MP', zipCode: '452001',
        location: { type: 'Point', coordinates: [75.8577, 22.7396] },
    },
    ...extra,
});
const listed = async (query) => (await restaurants.listApprovedRestaurants({ zoneId: String(ids.zone), ...query })).restaurants
    .find((r) => String(r._id) === String(ids.restaurant));

test('isOpenAt uses Indian time, and handles overnight and 24-hour restaurants', () => {
    const day = week({ isOpen: true, openingTime: '09:00', closingTime: '22:00' });
    assert.equal(hours.isOpenAt(day, new Date('2026-12-15T23:37:00+05:30')), false); // the reported case
    assert.equal(hours.isOpenAt(day, new Date('2026-12-15T09:00:00+05:30')), true);
    assert.equal(hours.isOpenAt(day, new Date('2026-12-15T08:59:00+05:30')), false);
    assert.equal(hours.isOpenAt(day, new Date('2026-12-15T22:00:00+05:30')), true);
    assert.equal(hours.isOpenAt(day, new Date('2026-12-15T22:01:00+05:30')), false);

    const night = week({ isOpen: true, openingTime: '18:00', closingTime: '02:00' });
    assert.equal(hours.isOpenAt(night, new Date('2026-12-15T01:30:00+05:30')), true);
    assert.equal(hours.isOpenAt(night, new Date('2026-12-15T12:00:00+05:30')), false);
    assert.equal(hours.isOpenAt(week({ isOpen: true, openingTime: '00:00', closingTime: '00:00' })), true);

    // 1:00 AM Wednesday in India is still Tuesday in UTC: the day must be Wednesday.
    const closedWed = { ...week({ isOpen: true, openingTime: '00:00', closingTime: '00:00' }), Wednesday: { isOpen: false, openingTime: '', closingTime: '' } };
    assert.equal(hours.isOpenAt(closedWed, new Date('2026-12-16T01:00:00+05:30')), false);
    assert.equal(hours.isOpenAt(closedWed, new Date('2026-12-15T23:00:00+05:30')), true);
});

test('home list (both query paths), restaurant page and timings API report the same hours', opts, async () => {
    const { outletTimings } = await hours.getOutletTimingsForRestaurant(String(ids.restaurant));
    const expected = DAYS.map((day) => ({ day, ...outletTimings[day] }));
    assert.equal(expected[0].closingTime, '22:00');
    assert.deepEqual((await listed({})).outletTimings, expected);
    assert.deepEqual((await listed({ lat: '22.7196', lng: '75.8577', sortBy: 'nearest', radiusKm: '20' })).outletTimings, expected);
    assert.deepEqual((await restaurants.getApprovedRestaurantByIdOrSlug(String(ids.restaurant))).outletTimings, expected);
});

test('changing the hours changes the list and blocks / allows orders straight away', opts, async () => {
    const closed = week({ isOpen: false });
    await hours.upsertOutletTimingsForRestaurant(String(ids.restaurant), closed);
    assert.ok((await listed({})).outletTimings.every((d) => d.isOpen === false));
    await assert.rejects(place(), /No Hours Cafe is closed right now/);
    await assert.rejects(place({ paymentMethod: 'wallet' }), /closed right now/);
    const tomorrow = new Date(Date.now() + 864e5).toISOString();
    await assert.rejects(place({ scheduledAt: tomorrow }), /closed at the time you selected/);
    assert.equal(await mongoose.model('FoodOrder').countDocuments(), 0);

    await hours.upsertOutletTimingsForRestaurant(String(ids.restaurant), week({ isOpen: true, openingTime: '00:00', closingTime: '00:00' }));
    assert.ok((await listed({})).outletTimings.every((d) => d.isOpen));
    await place();
    assert.equal(await mongoose.model('FoodOrder').countDocuments(), 1);
});

test('a past "scheduled" time cannot be used to order from a closed restaurant', opts, async () => {
    const now = new Date(Date.now() + 5.5 * 36e5);
    const today = DAYS[(now.getUTCDay() + 6) % 7];
    const open = week({ isOpen: true, openingTime: '00:00', closingTime: '00:00' });
    await hours.upsertOutletTimingsForRestaurant(String(ids.restaurant), { ...open, [today]: { isOpen: false } });
    await assert.rejects(place({ scheduledAt: new Date(Date.now() - 864e5).toISOString() }), /closed right now/);
});

test('search results carry the hours, and "Meals under" hides dishes of closed or offline restaurants', opts, async () => {
    const { searchUnified } = await import('../src/modules/food/search/services/search.service.js');
    const { listPublicApprovedFoods } = await import('../src/modules/food/restaurant/services/restaurantFood.service.js');
    await mongoose.model('FoodItem').collection.insertOne({
        restaurantId: ids.restaurant, name: 'Hours Thali', price: 99, variants: [], isAvailable: true, approvalStatus: 'approved', createdAt: new Date(),
    });
    const under = async () => (await listPublicApprovedFoods({ maxPrice: 200, zoneId: String(ids.zone) })).foods.length;
    const open = week({ isOpen: true, openingTime: '00:00', closingTime: '00:00' });

    await hours.upsertOutletTimingsForRestaurant(String(ids.restaurant), week({ isOpen: false }));
    const { data } = await searchUnified({ q: 'hours', zoneId: String(ids.zone) });
    assert.ok(data.restaurants.some((r) => r.matchType === 'food') && data.restaurants.some((r) => r.matchType === 'restaurant'));
    assert.ok(data.restaurants.every((r) => r.outletTimings.length === 7 && r.outletTimings.every((d) => d.isOpen === false)));
    assert.equal(await under(), 0);
    // Other callers (category page, search overlay) still get every dish.
    assert.equal((await listPublicApprovedFoods({ zoneId: String(ids.zone) })).foods.length, 1);

    await hours.upsertOutletTimingsForRestaurant(String(ids.restaurant), open);
    assert.equal(await under(), 1);
    await mongoose.model('FoodRestaurant').updateOne({ _id: ids.restaurant }, { isAcceptingOrders: false });
    assert.equal(await under(), 0);
});
