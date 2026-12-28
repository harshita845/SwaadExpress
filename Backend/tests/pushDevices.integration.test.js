/**
 * A phone or browser rings for the account that is logged in on it, and for no other: a restaurant that got
 * another restaurant's order could only answer it with "Order not found", while the customer went on waiting.
 * Runs against an IN-MEMORY MongoDB.
 */
import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';

let replSet = null;
let skipReason = '';
try {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
} catch {
    skipReason = 'mongodb-memory-server is not installed - run: npm i -D mongodb-memory-server';
}
const opts = { skip: skipReason || false };

const oid = () => new mongoose.Types.ObjectId();
let push, orders, FoodOrder;
const ids = { first: oid(), second: oid(), rider: oid(), customer: oid() };
const collection = (name) => mongoose.model(name).collection;
/** Where a device is registered: the two lists and the ringing phones. */
const registrations = async (model, id, token) => {
    const doc = await collection(model).findOne({ _id: id });
    return [
        ...(doc.fcmTokens || []).filter((t) => t === token).map(() => 'web'),
        ...(doc.fcmTokenMobile || []).filter((t) => t === token).map(() => 'mobile'),
        ...(doc.pushDevices || []).filter((d) => d.fcmToken === token).map(() => 'device'),
    ];
};

before(async () => {
    if (!replSet) return;
    process.env.MONGODB_URI = replSet.getUri('push_devices_test');
    await mongoose.connect(process.env.MONGODB_URI);
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    push = await import('../src/core/notifications/firebase.service.js');
    orders = await import('../src/modules/food/orders/services/order.service.js');
    ({ FoodOrder } = await import('../src/modules/food/orders/models/order.model.js'));
});

beforeEach(async () => {
    if (!replSet) return;
    await Promise.all(['FoodRestaurant', 'FoodDeliveryPartner', 'FoodUser', 'FoodOrder'].map((name) => collection(name).deleteMany({})));
    await collection('FoodRestaurant').insertMany([
        { _id: ids.first, restaurantName: 'First Kitchen', ownerName: 'First', ownerPhone: '9000000001', status: 'approved', __v: 0 },
        { _id: ids.second, restaurantName: 'Second Kitchen', ownerName: 'Second', ownerPhone: '9000000002', status: 'approved', __v: 0 },
    ]);
    await collection('FoodDeliveryPartner').insertOne({ _id: ids.rider, name: 'Rider', phone: '9000000003', status: 'approved', __v: 0 });
    await collection('FoodUser').insertOne({ _id: ids.customer, name: 'Customer', phone: '9000000004', __v: 0 });
});

after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
});

const phone = (ownerId, token, ownerType = 'RESTAURANT') =>
    push.upsertOwnerPushDevice({ ownerType, ownerId: String(ownerId), fcmToken: token, pushPlatform: 'mobile', devicePlatform: 'android', nativeAlert: true });

test('a phone that logs in to another restaurant stops ringing for the first one', opts, async () => {
    await phone(ids.first, 'phone-a');
    await phone(ids.first, 'phone-b');
    await phone(ids.second, 'phone-a');
    assert.deepEqual(await registrations('FoodRestaurant', ids.first, 'phone-a'), []);
    assert.deepEqual(await registrations('FoodRestaurant', ids.second, 'phone-a'), ['mobile', 'device']);
    assert.deepEqual(await registrations('FoodRestaurant', ids.first, 'phone-b'), ['mobile', 'device'], 'its other phone rings on');
});

test('a phone that is on two accounts already is put right the next time its app starts', opts, async () => {
    const device = { fcmToken: 'phone-a', pushPlatform: 'mobile', devicePlatform: 'android', nativeAlert: true };
    await collection('FoodRestaurant').updateMany({}, { $set: { fcmTokenMobile: ['phone-a'], pushDevices: [device] } });
    await phone(ids.second, 'phone-a');
    assert.deepEqual(await registrations('FoodRestaurant', ids.first, 'phone-a'), []);
    assert.deepEqual(await registrations('FoodRestaurant', ids.second, 'phone-a'), ['mobile', 'device']);
});

test('one browser can be a customer, a restaurant and a rider at the same time', opts, async () => {
    const browser = (ownerType, ownerId) => push.upsertFirebaseDeviceToken({ ownerType, ownerId: String(ownerId), token: 'browser', platform: 'web' });
    await browser('USER', ids.customer);
    await browser('RESTAURANT', ids.first);
    await browser('DELIVERY_PARTNER', ids.rider);
    await browser('RESTAURANT', ids.second);
    assert.deepEqual(await registrations('FoodUser', ids.customer, 'browser'), ['web']);
    assert.deepEqual(await registrations('FoodDeliveryPartner', ids.rider, 'browser'), ['web']);
    assert.deepEqual(await registrations('FoodRestaurant', ids.first, 'browser'), [], 'only the restaurant login has changed');
    assert.deepEqual(await registrations('FoodRestaurant', ids.second, 'browser'), ['web']);
});

test('phones that log in or out at the same moment all count', opts, async () => {
    const owner = { ownerType: 'RESTAURANT', ownerId: String(ids.first) };
    const phones = ['phone-a', 'phone-b', 'phone-c'];
    await Promise.all(phones.flatMap((token) => [phone(ids.first, token), push.upsertFirebaseDeviceToken({ ...owner, token, platform: 'mobile' })]));
    for (const token of phones) assert.deepEqual(await registrations('FoodRestaurant', ids.first, token), ['mobile', 'device'], token);
    await Promise.all([
        push.removeFirebaseDeviceToken({ ...owner, token: 'phone-a' }),
        push.removeOwnerPushDevice({ ...owner, fcmToken: 'phone-b' }),
        phone(ids.first, 'phone-d'),
    ]);
    for (const token of ['phone-a', 'phone-b']) assert.deepEqual(await registrations('FoodRestaurant', ids.first, token), [], `${token} logged out`);
    for (const token of ['phone-c', 'phone-d']) assert.deepEqual(await registrations('FoodRestaurant', ids.first, token), ['mobile', 'device'], token);
});

test("another restaurant's answer is not used, and says so", opts, async () => {
    const orderId = oid();
    await FoodOrder.collection.insertOne({
        _id: orderId, order_id: 'FOD-1', userId: ids.customer, restaurantId: ids.first, orderStatus: 'created',
        items: [{ itemId: String(oid()), name: 'Thali', price: 100, quantity: 1 }], pricing: { subtotal: 100, total: 100 },
        deliveryAddress: { street: 'Home', city: 'Indore', state: 'MP', location: { type: 'Point', coordinates: [75.8577, 22.7396] } },
        payment: { method: 'cash', status: 'cod_pending' }, dispatch: { status: 'unassigned' }, statusHistory: [],
    });
    const answer = (restaurant, status) => orders.updateOrderStatusRestaurant(String(orderId), String(restaurant), status);
    for (const status of ['cancelled_by_restaurant', 'preparing']) {
        await assert.rejects(answer(ids.second, status), (err) => err.statusCode === 404 && /another restaurant/.test(err.message));
    }
    assert.equal((await FoodOrder.findById(orderId).lean()).orderStatus, 'created');
    await assert.rejects(orders.updateOrderStatusRestaurant(String(oid()), String(ids.first), 'preparing'), /Order not found/);
    await answer(ids.first, 'cancelled_by_restaurant');
    assert.equal((await FoodOrder.findById(orderId).lean()).orderStatus, 'cancelled_by_restaurant');
});
