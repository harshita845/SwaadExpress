/**
 * Who is offered an order, for food and grocery together: riders without an order first, orders that come
 * in together are spread, a pass goes on to the next rider at once, and a rider who is alone can still take
 * several. Everybody concerned hears about each step. Runs against an IN-MEMORY MongoDB replica set.
 */
import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
// Stands in for the socket server: keeps the live messages that the API hands to it.
const liveMessages = [];
const socketServer = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    liveMessages.push(JSON.parse(body));
    res.end('{}');
});
await new Promise((ready) => socketServer.listen(0, '127.0.0.1', ready));
process.env.SOCKET_BRIDGE_URL = `http://127.0.0.1:${socketServer.address().port}/internal/emit`;
process.env.SOCKET_BRIDGE_KEY = 'test';
process.env.GOOGLE_MAPS_API_KEY = '';
process.env.VITE_GOOGLE_MAPS_API_KEY = '';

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
const PLACE = { lat: 22.7196, lng: 75.8577 }; // the restaurant and the shop
// Straight line; food counts about a third more for the road.
const north = (km) => ({ lat: PLACE.lat + km / 111.2, lng: PLACE.lng });
const LIMIT = 3;
const same = (a, b) => assert.deepEqual([...a].map(String).sort(), [...b].map(String).sort());
const until = async (check, what) => {
    for (let i = 0; i < 150; i += 1) {
        if (await check()) return;
        await new Promise((r) => setTimeout(r, 20));
    }
    assert.fail(`did not happen: ${what}`);
};

let foodOrders, foodDelivery, foodDispatch, groceryDispatch, FoodOrder, GroceryOrder, riders;
const ids = { restaurant: oid(), user: oid(), zone: oid(), seller: oid() };

before(async () => {
    if (!replSet) return;
    process.env.MONGODB_URI = replSet.getUri('rider_sharing_test');
    await mongoose.connect(process.env.MONGODB_URI);
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    foodOrders = await import('../src/modules/food/orders/services/order.service.js');
    foodDelivery = await import('../src/modules/food/orders/services/order-delivery.service.js');
    foodDispatch = await import('../src/modules/food/orders/services/order-dispatch.service.js');
    groceryDispatch = await import('../src/modules/quickCommerce/services/dispatch.service.js');
    ({ FoodOrder } = await import('../src/modules/food/orders/models/order.model.js'));
    ({ GroceryOrder } = await import('../src/modules/quickCommerce/models/order.model.js'));
    const { updateDeliveryMultiOrderSettings } = await import('../src/modules/food/delivery/services/deliveryMultiOrderSettings.service.js');
    const { FoodFeeSettings } = await import('../src/modules/food/admin/models/feeSettings.model.js');
    const { FoodZone } = await import('../src/modules/food/admin/models/zone.model.js');
    const { FoodDeliveryCommissionRule } = await import('../src/modules/food/admin/models/deliveryCommissionRule.model.js');
    const { GrocerySeller } = await import('../src/modules/quickCommerce/models/seller.model.js');
    await import('../src/core/users/user.model.js');
    await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
    riders = mongoose.model('FoodDeliveryPartner').collection;

    await updateDeliveryMultiOrderSettings({ enabled: true, maxConcurrentOrders: LIMIT });
    await FoodFeeSettings.create({ deliveryFee: 30, platformFee: 5, packagingFee: 10, gstRate: 5, dispatchRadiusTiers: [2, 4, 6, 8, 10, 15], isActive: true });
    await FoodDeliveryCommissionRule.collection.insertOne({ name: 'base', minDistance: 0, maxDistance: null, basePayout: 20, commissionPerKm: 5, status: true });
    await FoodZone.collection.insertOne({
        _id: ids.zone, name: 'Indore Zone', isActive: true, isRadiusEnabled: false,
        coordinates: [{ latitude: 22.5, longitude: 75.6 }, { latitude: 23, longitude: 75.6 }, { latitude: 23, longitude: 76.1 }, { latitude: 22.5, longitude: 76.1 }],
    });
    await mongoose.model('FoodRestaurant').collection.insertOne({
        _id: ids.restaurant, restaurantName: 'Test Kitchen', status: 'approved', isAcceptingOrders: true, zoneId: ids.zone,
        location: { type: 'Point', coordinates: [PLACE.lng, PLACE.lat] }, openingTime: '00:00', closingTime: '00:00',
    });
    await mongoose.model('FoodUser').collection.insertOne({ _id: ids.user, name: 'Customer', phone: '9000000002', role: 'USER', codEnabled: true, isActive: true });
    await GrocerySeller.collection.insertOne({ _id: ids.seller, shopName: 'Test Shop', phone: '9000000003', status: 'approved', location: { type: 'Point', coordinates: [PLACE.lng, PLACE.lat] } });
});

const stopTimers = async () => {
    for (const { _id } of await FoodOrder.find({}).select('_id').lean()) await foodDispatch.cancelPendingDispatchJob(_id);
};
beforeEach(async () => {
    if (!replSet) return;
    await stopTimers();
    await Promise.all([FoodOrder.deleteMany({}), GroceryOrder.deleteMany({}), riders.deleteMany({})]);
});
after(async () => {
    socketServer.closeAllConnections();
    socketServer.close();
    if (!replSet) return;
    await stopTimers();
    await mongoose.disconnect();
    await replSet.stop();
});

let phoneSeq = 0;
async function newRider(km = 1) {
    const _id = oid();
    const at = north(km);
    await riders.insertOne({ _id, name: 'Rider', phone: `97${10000000 + (phoneSeq += 1)}`, status: 'approved', availabilityStatus: 'online', lastLat: at.lat, lastLng: at.lng });
    return _id;
}
async function newFood() {
    const items = [{ itemId: 'i1', name: 'Paneer Tikka', price: 200, quantity: 1 }];
    const home = north(2);
    const address = { fullName: 'Customer', phone: '9000000002', street: 'MG Road', city: 'Indore', state: 'MP', zipCode: '452001', location: { type: 'Point', coordinates: [home.lng, home.lat] } };
    const body = { restaurantId: String(ids.restaurant), items };
    const { pricing } = await foodOrders.calculateOrder(String(ids.user), { ...body, deliveryAddress: address });
    const { order } = await foodOrders.createOrder(String(ids.user), { ...body, address, paymentMethod: 'cash', pricing });
    const id = order._id || order.id;
    await FoodOrder.updateOne({ _id: id }, { $set: { orderStatus: 'preparing', 'dispatch.offeredTo': [], 'dispatch.dispatchAttempt': 1 } });
    return id;
}
async function newGrocery() {
    const _id = oid();
    const home = north(2);
    await GroceryOrder.collection.insertOne({
        _id, orderNumber: `GRO-${phoneSeq += 1}`, userId: ids.user, sellerId: ids.seller, status: 'accepted', items: [], address: { name: 'Customer', ...home },
        pricing: { payable: 100 }, payment: { method: 'cod' }, riderEarning: 20, distanceKm: 2,
        dispatch: { status: 'searching', offeredTo: [], passedBy: [], attempt: 0, nextAttemptAt: new Date(0) },
    });
    return _id;
}
const searchFood = (id, options) => foodDispatch.tryAutoAssign(id, options);
const searchGrocery = (id) => groceryDispatch.sendOffers('delivery', id);
const foodAsked = async (id) => (await FoodOrder.findById(id).lean()).dispatch.offeredTo.filter((o) => o.action === 'offered').map((o) => String(o.partnerId));
const groceryAsked = async (id) => (await GroceryOrder.findById(id).lean()).dispatch.offeredTo.map(String);
const messagesSent = (id) => until(async () => !(await FoodOrder.findById(id).lean()).dispatch.dispatchingAt, 'the round is over');
const nextFoodRound = async (id) => foodDispatch.processDispatchTimeout(id, null, { attempt: (await FoodOrder.findById(id).lean()).dispatch.dispatchAttempt + 1 });
const nextGroceryRound = async (id) => {
    await GroceryOrder.updateOne({ _id: id }, { $set: { 'dispatch.nextAttemptAt': new Date(0) } });
    await groceryDispatch.sweepDispatch();
};

test('two food orders and one grocery order at once: three riders get one each', opts, async () => {
    const [a, b, c] = [await newRider(), await newRider(), await newRider()];
    const [food1, food2, grocery] = [await newFood(), await newFood(), await newGrocery()];
    await Promise.all([searchFood(food1), searchFood(food2), searchGrocery(grocery)]);
    for (const asked of [await foodAsked(food1), await foodAsked(food2), await groceryAsked(grocery)]) same(asked, [a, b, c]);

    await foodDelivery.acceptOrderDelivery(String(food1), String(a));
    await until(async () => (await foodAsked(food2)).length === 2 && (await groceryAsked(grocery)).length === 2, 'the first rider gives up the other two');
    same(await foodAsked(food2), [b, c]);
    same(await groceryAsked(grocery), [b, c]);
    await assert.rejects(foodDelivery.acceptOrderDelivery(String(food2), String(a)), /no longer available/);

    await groceryDispatch.acceptOffer(b, 'delivery', grocery);
    await until(async () => (await foodAsked(food2)).length === 1, 'the second rider gives up the last one');
    same(await foodAsked(food2), [c]);
    await foodDelivery.acceptOrderDelivery(String(food2), String(c));

    const taken = await Promise.all([FoodOrder.findById(food1).lean(), FoodOrder.findById(food2).lean(), GroceryOrder.findById(grocery).lean()]);
    assert.deepEqual(taken.map((o) => String(o.dispatch.deliveryPartnerId)), [a, c, b].map(String));
});

test('a rider who is alone keeps every offer and can take orders up to the limit', opts, async () => {
    const only = await newRider();
    const [food1, food2, grocery, extra] = [await newFood(), await newFood(), await newGrocery(), await newGrocery()];
    await Promise.all([searchFood(food1), searchFood(food2), searchGrocery(grocery), searchGrocery(extra)]);
    await foodDelivery.acceptOrderDelivery(String(food1), String(only));
    await new Promise((r) => setTimeout(r, 150));
    same(await foodAsked(food2), [only]);
    same(await groceryAsked(grocery), [only]);
    await groceryDispatch.acceptOffer(only, 'delivery', grocery);
    await foodDelivery.acceptOrderDelivery(String(food2), String(only));
    // Three is the limit: the fourth offer is taken off the phone.
    await until(async () => !(await groceryAsked(extra)).length, 'the offer beyond the limit is withdrawn');
});

test('riders without an order are asked first, a minute later everyone', opts, async () => {
    const [busy, free] = [await newRider(0.5), await newRider(1)];
    const first = await newFood();
    await FoodOrder.updateOne({ _id: first }, { $set: { 'dispatch.status': 'accepted', 'dispatch.deliveryPartnerId': busy } });
    const [food, grocery] = [await newFood(), await newGrocery()];
    await Promise.all([searchFood(food), searchGrocery(grocery)]);
    same(await foodAsked(food), [free]);
    same(await groceryAsked(grocery), [free]);
    await nextFoodRound(food);
    await nextGroceryRound(grocery);
    same(await foodAsked(food), [busy, free]);
    same(await groceryAsked(grocery), [busy, free]);

    // Nobody is free: a rider with an order is asked at once.
    await riders.updateOne({ _id: free }, { $set: { availabilityStatus: 'offline' } });
    const [food2, grocery2] = [await newFood(), await newGrocery()];
    await Promise.all([searchFood(food2), searchGrocery(grocery2)]);
    same(await foodAsked(food2), [busy]);
    same(await groceryAsked(grocery2), [busy]);
});

test('food: a pass goes to the next riders at once and that rider is not asked again', opts, async () => {
    const [near, far] = [await newRider(1), await newRider(5)];
    const food = await newFood();
    await searchFood(food);
    same(await foodAsked(food), [near]);
    await foodDelivery.passOrderOfferDelivery(String(food), String(near));
    await until(async () => (await foodAsked(food)).length === 1, 'the rider further away is asked');
    same(await foodAsked(food), [far]);
    await messagesSent(food);
    assert.equal((await FoodOrder.findById(food).lean()).dispatch.dispatchAttempt, 4, 'the 8 km circle');
    await nextFoodRound(food);
    same(await foodAsked(food), [far]);

    // Everyone has passed: nobody is asked until the search starts over, then all are.
    await foodDelivery.passOrderOfferDelivery(String(food), String(far));
    await until(async () => (await FoodOrder.findById(food).lean()).dispatch.dispatchAttempt === 6, 'the widest circle is tried');
    await messagesSent(food);
    same(await foodAsked(food), []);
    await nextFoodRound(food);
    same(await foodAsked(food), [near]);
});

test('food: a pass while the messages are still going out also goes on at once', opts, async () => {
    const [near, far] = [await newRider(1), await newRider(5)];
    const food = await newFood();
    const round = searchFood(food);
    await until(async () => (await foodAsked(food)).length === 1, 'the first rider is asked');
    await foodDelivery.passOrderOfferDelivery(String(food), String(near));
    await round;
    await until(async () => (await foodAsked(food)).length === 1, 'the rider further away is asked');
    same(await foodAsked(food), [far]);
});

test('grocery: a pass goes to the next riders at once; when everyone passed they are asked once more', opts, async () => {
    const [near, far] = [await newRider(1), await newRider(12)];
    const grocery = await newGrocery();
    await searchGrocery(grocery);
    same(await groceryAsked(grocery), [near]);
    await groceryDispatch.passOffer(near, 'delivery', grocery);
    await until(async () => (await groceryAsked(grocery)).length === 1, 'the rider further away is asked');
    same(await groceryAsked(grocery), [far]);
    await nextGroceryRound(grocery);
    same(await groceryAsked(grocery), [far]);

    await groceryDispatch.passOffer(far, 'delivery', grocery);
    await until(async () => !(await GroceryOrder.findById(grocery).lean()).dispatch.passedBy.length, 'the passes are forgotten');
    const { dispatch } = await GroceryOrder.findById(grocery).lean();
    same(dispatch.offeredTo, []);
    assert.ok(dispatch.nextAttemptAt.getTime() - Date.now() > 45000, 'not straight away');
    await nextGroceryRound(grocery);
    same(await groceryAsked(grocery), [near, far]);
});

test('circles without a rider are not waited for', opts, async () => {
    const far = await newRider(6);
    const [food, grocery] = [await newFood(), await newGrocery()];
    await Promise.all([searchFood(food), searchGrocery(grocery)]);
    same(await foodAsked(food), [far]);
    same(await groceryAsked(grocery), [far]);
});

test('a rider who comes online is asked, and the others keep their running offer', opts, async () => {
    const first = await newRider();
    const food = await newFood();
    await searchFood(food);
    const before = (await FoodOrder.findById(food).lean()).dispatch.offeredTo[0].at.getTime();
    const second = await newRider();
    await searchFood(food, { attempt: 1, newRidersOnly: true });
    same(await foodAsked(food), [first, second]);
    const offer = (await FoodOrder.findById(food).lean()).dispatch.offeredTo.find((o) => String(o.partnerId) === String(first));
    assert.equal(offer.at.getTime(), before, 'not offered a second time');
});

test('customer, restaurant and rider hear at once that a rider took the order', opts, async () => {
    const rider = await newRider();
    const food = await newFood();
    await searchFood(food);
    liveMessages.length = 0;
    await foodDelivery.acceptOrderDelivery(String(food), String(rider));
    const heard = () => liveMessages.filter((m) => m.event === 'order_status_update' && m.data.dispatchStatus === 'accepted' && m.data.orderId === String(food));
    await until(() => heard().length >= 3, 'three messages');
    assert.deepEqual(heard().flatMap((m) => m.rooms).sort(), [`delivery:${rider}`, `restaurant:${ids.restaurant}`, `user:${ids.user}`]);
    assert.match(heard().find((m) => m.rooms.includes(`user:${ids.user}`)).data.message, /delivery partner has accepted/);
});

test('grocery: the other phones of the shop hear that the order was accepted and packed', opts, async () => {
    const { acceptOrder, packOrder } = await import('../src/modules/quickCommerce/services/order.service.js');
    const grocery = await newGrocery();
    await GroceryOrder.updateOne({ _id: grocery }, { $set: { status: 'placed' } });
    liveMessages.length = 0;
    await acceptOrder(ids.seller, grocery);
    await packOrder(ids.seller, grocery);
    const heard = () => liveMessages.filter((m) => m.event === 'grocery_order_update' && m.rooms.includes(`seller:${ids.seller}`));
    await until(() => heard().length >= 2, 'two messages');
    assert.deepEqual(heard().map((m) => m.data.status).sort(), ['accepted', 'packed']);
});
