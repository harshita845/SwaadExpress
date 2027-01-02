/**
 * Grocery end to end, over HTTP: seller signup -> products -> cart -> checkout -> seller ->
 * rider -> delivered, plus money, limits shared with food, returns, coupons and the shop counter.
 * Runs against an IN-MEMORY MongoDB replica set. No real database, gateway or SMS is touched.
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
    skipReason = 'mongodb-memory-server is not installed - run: npm i -D mongodb-memory-server';
}
const opts = { skip: skipReason || false };

const SHOP = { lat: 22.7196, lng: 75.8577 };
const HOME = { lat: 22.7286, lng: 75.8577 }; // about 1 km north
const FAR = { lat: 23.2599, lng: 77.4126 };
const ADDRESS = { name: 'Asha', phone: '9876543210', line: '12 Palasia', city: 'Indore', pincode: '452001', ...HOME };

let server, base, m, sign, gatewayModule, checkoutService, orderService, dispatchService, returnService, balances, capacity, wallet, config;
const ctx = {};
const oid = () => new mongoose.Types.ObjectId();

async function call(method, path, { token, body, headers } = {}) {
    const res = await fetch(`${base}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, ...(await res.json()) };
}
async function ok(method, path, options) {
    const res = await call(method, path, options);
    assert.ok(res.success, `${method} ${path} -> ${res.status} ${res.message}`);
    return res.data;
}
async function fails(status, method, path, options, message) {
    const res = await call(method, path, options);
    assert.equal(res.status, status, `${method} ${path} -> ${res.status} ${res.message}`);
    if (message) assert.match(res.message, message);
    return res;
}

let phoneSeq = 0;
const nextPhone = () => `98${String(10000000 + (phoneSeq += 1))}`;
async function newUser(money = 0) {
    const _id = oid();
    const phone = nextPhone();
    await mongoose.model('FoodUser').collection.insertOne({ _id, phone, name: 'Asha Rao', isActive: true, referralCode: String(_id) });
    if (money) await wallet.recordTransaction({ entityId: _id, type: 'credit', amount: money, category: 'wallet_topup' });
    return { id: _id, phone, token: sign({ userId: String(_id), role: 'USER' }) };
}
async function newRider(position = SHOP, extra = {}) {
    const _id = oid();
    await mongoose.model('FoodDeliveryPartner').collection.insertOne({
        _id, name: 'Ravi', phone: nextPhone(), status: 'approved', availabilityStatus: 'online', lastLat: position.lat, lastLng: position.lng, ...extra,
    });
    return { id: _id, token: sign({ userId: String(_id), role: 'DELIVERY_PARTNER' }) };
}
async function newSeller(extra = {}) {
    const phone = nextPhone();
    const doc = await m.GrocerySeller.create({
        ownerName: 'Meena', shopName: `Shop ${phone.slice(-3)}`, phone, password: 'secret12', status: 'approved',
        location: { type: 'Point', coordinates: [SHOP.lng, SHOP.lat] }, bank: { upiId: 'shop@upi' }, ...extra,
    });
    return { id: doc._id, phone, token: sign({ userId: String(doc._id), role: 'SELLER' }) };
}
async function newProduct(seller, { price = 100, mrp = price, stock = 50, ...extra } = {}) {
    const product = await m.GroceryProduct.create({
        sellerId: seller.id, name: `Rice ${oid()}`, slug: String(oid()), headerId: ctx.header._id, categoryId: ctx.category._id,
        variants: [{ name: '1 kg', mrp, price, stock, purchaseRate: 60 }], approvalStatus: 'approved', ...extra,
    });
    return { id: String(product._id), variantId: String(product.variants[0]._id), seller };
}
const stockOf = async (product) => {
    const doc = await m.GroceryProduct.findById(product.id).lean();
    assert.equal(doc.totalStock, doc.variants.reduce((sum, v) => sum + v.stock, 0), 'total stock matches the options');
    return doc.variants.find((v) => String(v._id) === product.variantId).stock;
};
const balanceOf = async (user) => (await wallet.getBalance(user.id)).balance;
const addToCart = (user, product, quantity) => ok('PUT', '/user/cart/items', { token: user.token, body: { productId: product.id, variantId: product.variantId, quantity } });
let keySeq = 0;
const order = (user, body = {}) => call('POST', '/user/checkout', { token: user.token, body: { idempotencyKey: `key-${Date.now()}-${keySeq += 1}`, address: ADDRESS, paymentMethod: 'cod', ...body } });
async function buy(product, { quantity = 1, user, ...body } = {}) {
    const buyer = user || await newUser();
    await addToCart(buyer, product, quantity);
    const res = await order(buyer, body);
    assert.ok(res.success, res.message);
    return { user: buyer, checkout: res.data, orderId: String(res.data.orders[0]._id) };
}
const full = (id) => m.GroceryOrder.findById(id).select('+dropOtp +return.otp').lean();
/** Only `rider` is online while the offer goes out, so each test owns its own rider. */
async function offerTo(rider, run) {
    const riders = mongoose.model('FoodDeliveryPartner').collection;
    await riders.updateMany({}, { $set: { availabilityStatus: 'offline' } });
    await riders.updateOne({ _id: rider.id }, { $set: { availabilityStatus: 'online' } });
    await run();
}
async function acceptAndAssign(orderId, seller, rider, kind = 'delivery') {
    await offerTo(rider, async () => {
        await ok('POST', `/seller/orders/${orderId}/accept`, { token: seller.token });
        for (let i = 0; i < 100 && !(await full(orderId)).dispatch.offeredTo.length; i += 1) await new Promise((r) => setTimeout(r, 20));
    });
    return ok('POST', `/delivery/jobs/${kind}/${orderId}/accept`, { token: rider.token });
}
async function deliverOrder(orderId, seller, rider) {
    await acceptAndAssign(orderId, seller, rider);
    await ok('POST', `/seller/orders/${orderId}/packed`, { token: seller.token });
    await ok('POST', `/delivery/jobs/delivery/${orderId}/picked-up`, { token: rider.token });
    const { dropOtp } = await full(orderId);
    return ok('POST', `/delivery/jobs/delivery/${orderId}/complete`, { token: rider.token, body: { otp: dropOtp, cashCollected: true } });
}

before(async () => {
    if (!replSet) return;
    await mongoose.connect(replSet.getUri(), { dbName: 'grocery_test' });
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    ({ config } = await import('../src/config/env.js'));
    config.useDefaultOtp = true;
    config.jwtAccessSecret ||= 'test-access';
    config.jwtRefreshSecret ||= 'test-refresh';
    config.rateLimitEnabled = false;

    const { default: app } = await import('../src/app.js');
    const q = '../src/modules/quickCommerce';
    m = Object.assign({}, ...(await Promise.all(['catalog', 'seller', 'order', 'customer', 'marketing', 'settings', 'pos'].map((f) => import(`${q}/models/${f}.model.js`)))));
    gatewayModule = await import(`${q}/services/gateway.service.js`);
    checkoutService = await import(`${q}/services/checkout.service.js`);
    orderService = await import(`${q}/services/order.service.js`);
    dispatchService = await import(`${q}/services/dispatch.service.js`);
    returnService = await import(`${q}/services/return.service.js`);
    balances = await import('../src/core/payments/payoutBalances.service.js');
    capacity = await import('../src/modules/food/delivery/services/deliveryMultiOrderSettings.service.js');
    wallet = await import('../src/core/payments/transaction.service.js');
    ({ signAccessToken: sign } = await import('../src/core/auth/token.util.js'));
    await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));

    server = app.listen(0);
    await new Promise((resolve) => { server.on('listening', resolve); });
    base = `http://127.0.0.1:${server.address().port}/api/v1/grocery`;

    ctx.adminToken = sign({ userId: String(oid()), role: 'ADMIN' });
    const admin = { token: ctx.adminToken };
    // Flat 30 delivery fee; the rider earns 20 within 5 km.
    await ok('PATCH', '/admin/settings', { ...admin, body: { deliveryMode: 'fixed', fixedDeliveryFee: 30, riderBasePay: 20, riderBaseKm: 5, platformFee: 5 } });
    ctx.header = await ok('POST', '/admin/categories', { ...admin, body: { name: 'Grocery', type: 'header', commissionType: 'percent', commissionValue: 10, handlingFeeType: 'fixed', handlingFeeValue: 2 } });
    ctx.category = await ok('POST', '/admin/categories', { ...admin, body: { name: 'Staples', type: 'category', parentId: ctx.header._id } });
});

after(async () => {
    server?.close();
    server?.closeAllConnections?.();
    if (mongoose.connection.readyState) await mongoose.disconnect();
    if (replSet) await replSet.stop();
});

test('seller signs up, is approved, and the product needs approval before customers see it', opts, async () => {
    const phone = nextPhone();
    await ok('POST', '/seller/auth/otp', { body: { phone, purpose: 'signup' } });
    const shop = { phone, password: 'secret12', ownerName: 'Meena', shopName: 'Meena Stores', location: SHOP, address: { line: 'MG Road', city: 'Indore' } };
    await fails(400, 'POST', '/seller/auth/register', { body: { ...shop, otp: '9999' } }, /code is wrong/);
    const session = await ok('POST', '/seller/auth/register', { body: { ...shop, otp: '1234' } });
    assert.equal(session.seller.status, 'pending');
    assert.equal(session.seller.password, undefined);
    await fails(403, 'GET', '/seller/orders', { token: session.accessToken }, /waiting for approval/);

    await ok('POST', `/admin/sellers/${session.seller._id}/review`, { token: ctx.adminToken, body: { status: 'approved' } });
    const product = await ok('POST', '/seller/products', {
        token: session.accessToken, body: { name: 'Toor Dal', categoryId: ctx.category._id, brand: 'Tata', variants: [{ name: '1 kg', mrp: 180, price: 150, stock: 10, purchaseRate: 120 }] },
    });
    assert.equal(product.approvalStatus, 'pending');
    assert.equal(String(product.headerId), String(ctx.header._id));
    const near = `lat=${HOME.lat}&lng=${HOME.lng}`;
    assert.equal((await ok('GET', `/products?q=toor&${near}`)).total, 0);
    await ok('POST', `/admin/products/${product._id}/review`, { token: ctx.adminToken, body: { status: 'approved' } });

    const found = await ok('GET', `/products?q=tata dal&${near}`);
    assert.equal(found.total, 1);
    assert.equal(found.items[0].variants[0].discountPercent, 17);
    assert.ok(!JSON.stringify(found).includes('purchaseRate'), 'purchase rate stays private');
    assert.equal((await ok('GET', `/products?q=toor&lat=${FAR.lat}&lng=${FAR.lng}`)).total, 0, 'out of the delivery area');

    await ok('POST', '/seller/auth/login', { body: { phone, password: 'secret12' } });
    await fails(401, 'POST', '/seller/auth/login', { body: { phone, password: 'wrong-one' } });
    await fails(400, 'POST', '/seller/products', { token: session.accessToken, body: { name: 'X', categoryId: ctx.category._id, variants: [{ mrp: 10, price: 12 }] } }, /more than the MRP/);
});

test('cash order from cart to delivered, with exact money for everyone', opts, async () => {
    const seller = await newSeller();
    const rider = await newRider();
    const product = await newProduct(seller, { price: 99.99, stock: 5 });
    const user = await newUser();

    const cart = await addToCart(user, product, 3);
    assert.equal(cart.totals.subtotal, 299.97);
    const quote = await ok('POST', '/user/cart/quote', { token: user.token, body: { address: HOME, tip: 10 } });
    assert.equal(quote.totals.total, 346.97); // 299.97 + 30 delivery + 2 handling + 5 platform + 10 tip
    assert.ok(!JSON.stringify(quote).includes('commission'));
    const res = await order(user, { tip: 10, expectedTotal: 346.97 });
    assert.ok(res.success, res.message);
    const orderId = res.data.orders[0]._id;
    assert.equal(await stockOf(product), 2);
    assert.equal((await ok('GET', '/user/cart', { token: user.token })).shops.length, 0);

    const placed = await full(orderId);
    assert.equal(placed.commission, 30);
    assert.equal(placed.sellerEarning, 269.97);
    assert.equal(placed.riderEarning, 30);

    const seen = await ok('GET', `/seller/orders/${orderId}`, { token: seller.token });
    assert.ok(!JSON.stringify(seen).includes(ADDRESS.phone), 'the shop does not get the customer phone');

    const job = await acceptAndAssign(orderId, seller, rider);
    assert.equal(job.collectCash, 346.97);
    await fails(409, 'POST', `/delivery/jobs/delivery/${orderId}/picked-up`, { token: rider.token }, /not marked/);
    await ok('POST', `/seller/orders/${orderId}/packed`, { token: seller.token });
    assert.equal((await ok('GET', `/user/orders/${orderId}`, { token: user.token })).deliveryOtp, '');
    await ok('POST', `/delivery/jobs/delivery/${orderId}/picked-up`, { token: rider.token });
    const { deliveryOtp } = await ok('GET', `/user/orders/${orderId}`, { token: user.token });
    assert.match(deliveryOtp, /^\d{4}$/);

    const finish = (body) => call('POST', `/delivery/jobs/delivery/${orderId}/complete`, { token: rider.token, body });
    assert.match((await finish({ otp: deliveryOtp })).message, /Collect ₹346.97/);
    assert.match((await finish({ otp: deliveryOtp === '1111' ? '2222' : '1111', cashCollected: true })).message, /code is wrong/);
    assert.ok((await finish({ otp: deliveryOtp, cashCollected: true })).success);
    assert.equal((await finish({ otp: deliveryOtp, cashCollected: true })).status, 409);

    const rb = await balances.getRiderBalances(rider.id);
    assert.equal(rb.cashInHand, 346.97);
    assert.equal(rb.totalEarned, 30);
    let money = await ok('GET', '/seller/finance/balance', { token: seller.token });
    assert.deepEqual([money.onHold, money.available], [269.97, 0]);
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { sellerPayoutAt: new Date(Date.now() - 1000) } });
    money = await ok('GET', '/seller/finance/balance', { token: seller.token });
    assert.deepEqual([money.onHold, money.available], [0, 269.97]);

    // Two withdrawals at once: the balance covers only one.
    const ask = () => call('POST', '/seller/finance/withdrawals', { token: seller.token, body: { amount: 200 } });
    const results = await Promise.all([ask(), ask(), ask()]);
    assert.equal(results.filter((r) => r.success).length, 1, results.map((r) => r.message).join(' | '));
    const report = await ok('GET', '/admin/reports/sales', { token: ctx.adminToken });
    // 346.97 in, 269.97 to the shop, 30 to the rider
    assert.equal(report.sellers.find((s) => String(s.sellerId) === String(seller.id)).platformProfit, 47);
});

test('wrong delivery codes are limited, even when guesses arrive together', opts, async () => {
    const seller = await newSeller();
    const rider = await newRider();
    const { orderId } = await buy(await newProduct(seller));
    await acceptAndAssign(orderId, seller, rider);
    await ok('POST', `/seller/orders/${orderId}/packed`, { token: seller.token });
    await ok('POST', `/delivery/jobs/delivery/${orderId}/picked-up`, { token: rider.token });
    const { dropOtp } = await full(orderId);
    const wrong = dropOtp === '1111' ? '2222' : '1111';
    const guess = (otp) => call('POST', `/delivery/jobs/delivery/${orderId}/complete`, { token: rider.token, body: { otp, cashCollected: true } });
    const tries = await Promise.all(Array.from({ length: 12 }, () => guess(wrong)));
    assert.equal(tries.filter((r) => r.status === 400).length, 5);
    assert.equal((await guess(dropOtp)).status, 409, 'locked after five tries');
    await ok('POST', `/admin/orders/${orderId}/complete`, { token: ctx.adminToken, body: { note: 'Checked by phone' } });
    assert.equal((await full(orderId)).status, 'delivered');
});

test('the last piece is sold once, and one tap twice makes one order', opts, async () => {
    const seller = await newSeller();
    const product = await newProduct(seller, { stock: 1 });
    const buyers = await Promise.all([newUser(), newUser(), newUser(), newUser()]);
    for (const b of buyers) await addToCart(b, product, 1);
    const results = await Promise.all(buyers.map((b) => order(b)));
    assert.equal(results.filter((r) => r.success).length, 1, results.map((r) => r.message).join(' | '));
    assert.equal(await stockOf(product), 0);

    const other = await newProduct(seller, { stock: 10 });
    const user = await newUser();
    await addToCart(user, other, 2);
    const same = await Promise.all([1, 2, 3].map(() => order(user, { idempotencyKey: 'double-tap-1' })));
    assert.ok(same.every((r) => r.success), same.map((r) => r.message).join(' | '));
    assert.equal(new Set(same.map((r) => r.data.checkoutId)).size, 1);
    assert.equal(await stockOf(other), 8);
});

test('single-store cart rule: rejects different store, resets on empty/clear, handles legacy carts and races, scopes recommendations', opts, async () => {
    const [a, b] = [await newSeller({ shopName: 'Rajwada Kirana Store' }), await newSeller({ shopName: 'Fresh Mart' })];
    const [pa1, pa2, pb] = [
        await newProduct(a, { name: 'Tata Salt', price: 200 }),
        await newProduct(a, { name: 'Amul Milk', price: 60 }),
        await newProduct(b, { name: 'Aashirvaad Atta', price: 100 }),
    ];
    await ok('POST', '/admin/coupons', { token: ctx.adminToken, body: { code: 'SAVE10', type: 'percent', value: 10, perUserLimit: 1, usageLimit: 5, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 1e7) } });
    const user = await newUser(1000);

    // Case 1: Empty cart -> Store A locks the cart to Store A.
    const firstCart = await addToCart(user, pa1, 1);
    assert.equal(String(firstCart.store.sellerId), String(a.id));
    assert.equal(firstCart.store.shopName, 'Rajwada Kirana Store');

    // Case 2: Adding another product from Store A succeeds.
    const secondCart = await addToCart(user, pa2, 1);
    assert.equal(secondCart.shops.length, 1);
    assert.equal(secondCart.shops[0].items.length, 2);

    // Case 3: Trying to add a product from Store B is rejected with 409 and DIFFERENT_STORE.
    const conflict = await fails(409, 'PUT', '/user/cart/items', { token: user.token, body: { productId: pb.id, variantId: pb.variantId, quantity: 1 } }, /Rajwada Kirana Store/);
    assert.equal(conflict.code, 'DIFFERENT_STORE');
    assert.equal(conflict.details.currentStoreId, String(a.id));
    assert.equal(conflict.details.currentStoreName, 'Rajwada Kirana Store');
    assert.equal(conflict.details.productStoreId, String(b.id));
    assert.equal(conflict.details.productStoreName, 'Fresh Mart');
    // Cart stays untouched.
    assert.equal((await ok('GET', '/user/cart', { token: user.token })).shops[0].items.length, 2);

    // Case 7: Product detail "You may also like" only shows products from the same store.
    const detailA = await ok('GET', `/products/${pa1.id}?lat=${HOME.lat}&lng=${HOME.lng}`);
    assert.ok(detailA.similar.length >= 1);
    assert.ok(detailA.similar.every((item) => String(item.seller._id) === String(a.id)));
    const detailB = await ok('GET', `/products/${pb.id}?lat=${HOME.lat}&lng=${HOME.lng}`);
    assert.ok(detailB.similar.every((item) => String(item.seller._id) === String(b.id)));

    // Checkout produces one order for Store A; cancelling returns stock, wallet money and coupon once.
    const res = await order(user, { paymentMethod: 'wallet', couponCode: 'save10' });
    assert.ok(res.success, res.message);
    assert.equal(res.data.orders.length, 1);
    assert.equal(res.data.total, 271); // 260 - 26 + (30 + 2 + 5)
    assert.equal(await balanceOf(user), 729);
    const savedCartAfterOrder = await m.GroceryCart.findOne({ userId: user.id }).lean();
    assert.equal(savedCartAfterOrder.storeId, null);

    // Coupon cannot be reused while order is active.
    await addToCart(user, pa1, 1);
    assert.match((await order(user, { couponCode: 'SAVE10' })).message, /already used/);

    const orderAId = res.data.orders[0]._id;
    const cancels = await Promise.all([1, 2, 3].map(() => call('POST', `/user/orders/${orderAId}/cancel`, { token: user.token, body: {} })));
    assert.equal(cancels.filter((r) => r.success).length, 1);
    assert.equal(await balanceOf(user), 1000);
    assert.equal(await m.GroceryCouponUse.countDocuments({ userId: user.id }), 0);
    assert.equal((await m.GroceryCoupon.findOne({ code: 'SAVE10' })).usedCount, 0);
    assert.equal(await stockOf(pa1), 50);

    // Removing the last item unlocks the cart so Store B can be added.
    const emptied = await addToCart(user, pa1, 0);
    assert.equal(emptied.store, null);
    const switched = await addToCart(user, pb, 1);
    assert.equal(String(switched.store.sellerId), String(b.id));
    assert.equal(switched.store.shopName, 'Fresh Mart');

    // Reordering a Store A order while cart has Store B items rejects with DIFFERENT_STORE.
    const reorderConflict = await fails(409, 'POST', `/user/orders/${orderAId}/reorder`, { token: user.token }, /Fresh Mart/);
    assert.equal(reorderConflict.code, 'DIFFERENT_STORE');

    // Clearing the cart unlocks it and allows switching to Store A.
    const cleared = await ok('DELETE', '/user/cart', { token: user.token });
    assert.equal(cleared.store, null);
    const backToA = await addToCart(user, pa1, 1);
    assert.equal(String(backToA.store.sellerId), String(a.id));

    // Legacy cart compatibility: existing cart missing storeId still blocks Store B and backfills storeId.
    const legacyUser = await newUser();
    await m.GroceryCart.collection.insertOne({ userId: legacyUser.id, items: [{ productId: oid(), variantId: oid(), quantity: 1 }] }); // orphan ignored
    await m.GroceryCart.collection.updateOne({ userId: legacyUser.id }, { $set: { items: [{ productId: new mongoose.Types.ObjectId(pa1.id), variantId: new mongoose.Types.ObjectId(pa1.variantId), quantity: 1 }] } });
    const legacyConflict = await fails(409, 'PUT', '/user/cart/items', { token: legacyUser.token, body: { productId: pb.id, variantId: pb.variantId, quantity: 1 } }, /Rajwada Kirana Store/);
    assert.equal(legacyConflict.code, 'DIFFERENT_STORE');
    assert.equal(String((await m.GroceryCart.findOne({ userId: legacyUser.id }).lean()).storeId), String(a.id));

    // Concurrent race on an empty cart: only one store wins, the other gets 409 DIFFERENT_STORE.
    const racer = await newUser();
    const race = await Promise.all([
        call('PUT', '/user/cart/items', { token: racer.token, body: { productId: pa1.id, variantId: pa1.variantId, quantity: 1 } }),
        call('PUT', '/user/cart/items', { token: racer.token, body: { productId: pb.id, variantId: pb.variantId, quantity: 1 } }),
    ]);
    assert.equal(race.filter((r) => r.success).length, 1);
    const loser = race.find((r) => !r.success);
    assert.equal(loser.status, 409);
    assert.equal(loser.code, 'DIFFERENT_STORE');
    assert.equal((await ok('GET', '/user/cart', { token: racer.token })).shops.length, 1);
});

test('checkout refuses what it should', opts, async () => {
    const seller = await newSeller();
    const product = await newProduct(seller, { stock: 5 });
    const user = await newUser();
    assert.match((await order(user)).message, /cart is empty/);
    await addToCart(user, product, 2);
    assert.match((await order(user, { address: { ...ADDRESS, ...FAR } })).message, /does not deliver/);
    assert.match((await order(user, { expectedTotal: 1 })).message, /Prices have changed/);
    assert.match((await order(user, { paymentMethod: 'wallet' })).message, /Not enough money/);
    await ok('PATCH', '/seller/me/availability', { token: seller.token, body: { isOpen: false } });
    assert.match((await order(user)).message, /closed/);
    assert.equal(await stockOf(product), 5);
    assert.equal(await m.GroceryOrder.countDocuments({ userId: user.id }), 0);
    await fails(400, 'PUT', '/user/cart/items', { token: user.token, body: { productId: product.id, variantId: product.variantId, quantity: 6 } }, /Only 5 left/);
});

test('online payment: verified, replayed, expired and paid late', opts, async () => {
    const { gateway } = gatewayModule;
    const payments = new Map(); // gateway order id -> payment
    let seq = 0;
    Object.assign(gateway, {
        isReady: () => true, keyId: () => 'rzp_test',
        createOrder: async (amount) => { seq += 1; payments.set(`order_${seq}`, { id: `pay_${seq}`, order_id: `order_${seq}`, amount, currency: 'INR', status: 'created' }); return { id: `order_${seq}` }; },
        verifySignature: (o, p, s) => s === `${o}|${p}`,
        fetchPayment: async (id) => [...payments.values()].find((p) => p.id === id),
        paymentsOfOrder: async (id) => (payments.get(id).status === 'created' ? [] : [payments.get(id)]),
        capture: async (id) => Object.assign([...payments.values()].find((p) => p.id === id), { status: 'captured' }),
    });
    const seller = await newSeller();
    const product = await newProduct(seller, { price: 100, stock: 10 });

    const first = await buy(product, { paymentMethod: 'online', user: await newUser(20), useWallet: true });
    assert.equal(first.checkout.razorpay.amount, 11700); // 137 less 20 from the wallet
    assert.equal((await full(first.orderId)).status, 'payment_pending');
    await fails(404, 'GET', `/seller/orders/${first.orderId}`, { token: seller.token });
    const gid = first.checkout.razorpay.orderId;
    const confirm = (signature) => call('POST', `/user/checkout/${first.checkout.checkoutId}/confirm`, { token: first.user.token, body: { paymentId: payments.get(gid).id, signature } });
    assert.equal((await confirm('forged')).status, 400);
    assert.equal((await confirm(`${gid}|${payments.get(gid).id}`)).status, 409, 'signature alone is not money');
    payments.get(gid).status = 'authorized';
    const both = await Promise.all([confirm(`${gid}|${payments.get(gid).id}`), confirm(`${gid}|${payments.get(gid).id}`)]);
    assert.ok(both.every((r) => r.success), both.map((r) => r.message).join(' | '));
    assert.equal((await full(first.orderId)).status, 'placed');
    assert.equal((await ok('GET', '/user/cart', { token: first.user.token })).shops.length, 0);

    // Never paid: stock and wallet money come back, the cart stays.
    const second = await buy(product, { paymentMethod: 'online', user: await newUser(20), useWallet: true });
    assert.equal(await balanceOf(second.user), 0);
    const due = () => m.GroceryCheckout.updateOne({ _id: second.checkout.checkoutId }, { $set: { 'payment.nextCheckAt': new Date(0), 'payment.expiresAt': new Date(Date.now() - 1000) } });
    await due();
    await checkoutService.sweepPayments();
    assert.equal((await full(second.orderId)).status, 'cancelled');
    assert.equal(await balanceOf(second.user), 20);
    assert.equal(await stockOf(product), 9);
    assert.equal((await ok('GET', '/user/cart', { token: second.user.token })).shops.length, 1);

    // The bank finishes after all: the money goes to the wallet, once.
    payments.get(second.checkout.razorpay.orderId).status = 'captured';
    await due();
    await checkoutService.sweepPayments();
    await due();
    await checkoutService.sweepPayments();
    assert.equal(await balanceOf(second.user), 137);

    // Paid but the app was closed: the checker places the order.
    const third = await buy(product, { paymentMethod: 'online' });
    payments.get(third.checkout.razorpay.orderId).status = 'captured';
    await m.GroceryCheckout.updateOne({ _id: third.checkout.checkoutId }, { $set: { 'payment.nextCheckAt': new Date(0) } });
    await checkoutService.sweepPayments();
    assert.equal((await full(third.orderId)).status, 'placed');
    await ok('POST', `/seller/orders/${third.orderId}/cancel`, { token: seller.token, body: {} });
    assert.equal(await balanceOf(third.user), 137, 'online refunds go to the wallet');
});

test('a shop that does not answer loses the order', opts, async () => {
    const product = await newProduct(await newSeller());
    const { orderId } = await buy(product);
    await orderService.sweepSellerDeadlines();
    assert.equal((await full(orderId)).status, 'placed');
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { sellerDeadlineAt: new Date(0) } });
    await orderService.sweepSellerDeadlines();
    const order = await full(orderId);
    assert.deepEqual([order.status, order.cancelledBy], ['cancelled', 'SYSTEM']);
    assert.equal(await stockOf(product), 50);
});

test('food and grocery share one rider limit', opts, async () => {
    const seller = await newSeller();
    const product = await newProduct(seller);
    const rider = await newRider();
    const dispatch = await import('../src/modules/food/orders/services/order-dispatch.service.js');
    assert.equal((await capacity.getDeliveryPartnerOrderCapacity(rider.id)).activeOrderCount, 0);

    const { orderId } = await buy(product);
    await acceptAndAssign(orderId, seller, rider);
    const cap = await capacity.getDeliveryPartnerOrderCapacity(rider.id);
    assert.deepEqual([cap.activeOrderCount, cap.canAcceptMore], [1, false]);
    assert.ok((await dispatch.getCapacityFullDeliveryPartnerIds()).has(String(rider.id)), 'food will not offer to this rider');

    // A rider busy with food gets no grocery offer.
    const busy = await newRider();
    await mongoose.model('FoodOrder').collection.insertOne({ _id: oid(), orderId: `F${Date.now()}`, orderStatus: 'picked_up', dispatch: { status: 'accepted', deliveryPartnerId: busy.id } });
    const second = await buy(product);
    await offerTo(busy, async () => {
        await ok('POST', `/seller/orders/${second.orderId}/accept`, { token: seller.token });
        await new Promise((r) => setTimeout(r, 150));
    });
    assert.equal((await full(second.orderId)).dispatch.offeredTo.length, 0);
    await fails(409, 'POST', `/delivery/jobs/delivery/${second.orderId}/accept`, { token: busy.token });

    // Two riders tap accept together: one gets it.
    const pair = [await newRider(), await newRider()];
    await mongoose.model('FoodDeliveryPartner').collection.updateMany({ _id: { $in: pair.map((r) => r.id) } }, { $set: { availabilityStatus: 'online' } });
    await m.GroceryOrder.updateOne({ _id: second.orderId }, { $set: { 'dispatch.nextAttemptAt': new Date(0) } });
    await dispatchService.sweepDispatch();
    assert.equal((await ok('GET', '/delivery/jobs/available', { token: pair[0].token })).items[0].pickup.phone, '');
    const race = await Promise.all(pair.map((r) => call('POST', `/delivery/jobs/delivery/${second.orderId}/accept`, { token: r.token })));
    assert.equal(race.filter((r) => r.success).length, 1, race.map((r) => r.message).join(' | '));

    // Admin moves it to the other rider.
    const loser = pair[race.findIndex((r) => !r.success)];
    const winner = pair[race.findIndex((r) => r.success)];
    await ok('POST', `/admin/orders/${second.orderId}/assign`, { token: ctx.adminToken, body: { deliveryPartnerId: String(loser.id) } });
    assert.equal(String((await full(second.orderId)).dispatch.deliveryPartnerId), String(loser.id));
    assert.equal((await ok('GET', '/delivery/jobs/active', { token: winner.token })).items.length, 0);
});

test('return: pickup, refund less the coupon share, shop earning taken back', opts, async () => {
    const seller = await newSeller();
    const rider = await newRider();
    const product = await newProduct(seller, { price: 100, stock: 10 });
    await ok('POST', '/admin/coupons', { token: ctx.adminToken, body: { code: 'FLAT30', type: 'flat', value: 30, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 1e7) } });
    const { user, orderId } = await buy(product, { quantity: 3, couponCode: 'FLAT30' });
    await deliverOrder(orderId, seller, rider);
    const { items: [item] } = await full(orderId);

    const body = { items: [{ itemId: String(item._id), quantity: 1 }], reason: 'Torn packet' };
    await fails(400, 'POST', `/user/orders/${orderId}/return`, { token: user.token, body: { ...body, items: [{ itemId: String(item._id), quantity: 4 }] } });
    const requested = await ok('POST', `/user/orders/${orderId}/return`, { token: user.token, body });
    assert.equal(requested.return.refundAmount, 90);
    await fails(409, 'POST', `/user/orders/${orderId}/return`, { token: user.token, body });

    await offerTo(rider, async () => {
        await ok('POST', `/seller/orders/${orderId}/return/decide`, { token: seller.token, body: { approve: true } });
        for (let i = 0; i < 100 && !(await full(orderId)).return.dispatch.offeredTo.length; i += 1) await new Promise((r) => setTimeout(r, 20));
    });
    await ok('POST', `/delivery/jobs/return/${orderId}/accept`, { token: rider.token });
    assert.equal((await capacity.getDeliveryPartnerOrderCapacity(rider.id)).activeOrderCount, 1);
    const { return: view } = await ok('GET', `/user/orders/${orderId}`, { token: user.token });
    await ok('POST', `/delivery/jobs/return/${orderId}/picked-up`, { token: rider.token, body: { otp: view.otp } });
    await ok('POST', `/delivery/jobs/return/${orderId}/complete`, { token: rider.token });
    assert.equal((await balances.getRiderBalances(rider.id)).totalEarned, 45); // 20 delivery + 25 return pickup

    const receive = () => call('POST', `/seller/orders/${orderId}/return/received`, { token: seller.token, body: { restock: [{ itemId: String(item._id), quantity: 1 }] } });
    const done = await Promise.all([receive(), receive()]);
    assert.equal(done.filter((r) => r.success).length, 1);
    assert.equal(await balanceOf(user), 90);
    assert.equal(await stockOf(product), 8);
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { sellerPayoutAt: new Date(0) } });
    assert.equal((await ok('GET', '/seller/finance/balance', { token: seller.token })).available, 180); // 270 - 90

    // A shop that never checks the goods: refunded after a day.
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { 'return.status': 'dropped', 'return.dispatch.reachedDropAt': new Date(0) } });
    await returnService.sweepReturns();
    assert.equal(await balanceOf(user), 90, 'the same return is never refunded twice');
});

test('campaign price, commission on the reduced price, and free delivery coupon', opts, async () => {
    const seller = await newSeller();
    const product = await newProduct(seller, { price: 200 });
    const hour = 3600 * 1000;
    const campaign = await ok('POST', '/admin/campaigns', { token: ctx.adminToken, body: { name: 'Diwali', discountType: 'percent', discountValue: 25, joinBy: new Date(Date.now() + hour), startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + 2 * hour), status: 'published' } });
    await ok('PUT', `/seller/campaigns/${campaign._id}`, { token: seller.token, body: { join: true, productIds: [product.id] } });
    await ok('POST', '/admin/coupons', { token: ctx.adminToken, body: { code: 'FREESHIP', type: 'free_delivery', startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 1e7) } });
    const detail = await ok('GET', `/products/${product.id}?lat=${HOME.lat}&lng=${HOME.lng}`);
    assert.equal(detail.product.variants[0].price, 150);
    const { orderId } = await buy(product, { couponCode: 'FREESHIP' });
    const order = await full(orderId);
    assert.deepEqual([order.pricing.subtotal, order.pricing.couponDiscount, order.pricing.total], [150, 30, 157]);
    assert.deepEqual([order.commission, order.sellerEarning], [15, 135]);
});

test('editing a product cannot undo a sale made meanwhile', opts, async () => {
    const seller = await newSeller();
    const product = await newProduct(seller, { stock: 10 });
    const edit = () => ok('PATCH', `/seller/products/${product.id}`, { token: seller.token, body: { variants: [{ _id: product.variantId, name: '1 kg', mrp: 120, price: 110, stock: 10 }, { name: '5 kg', mrp: 500, price: 480, stock: 4 }] } });
    await Promise.all([edit(), buy(product, { quantity: 2 }), buy(product, { quantity: 1 })]);
    assert.equal(await stockOf(product), 7);
    await ok('PUT', `/seller/products/${product.id}/stock`, { token: seller.token, body: { variantId: product.variantId, stock: 25 } });
    assert.equal(await stockOf(product), 25);
});

test('access: sellers, staff, sub-admins and other people\'s orders', opts, async () => {
    const [seller, other] = [await newSeller(), await newSeller()];
    const product = await newProduct(seller);
    const { orderId, user } = await buy(product);
    await fails(404, 'GET', `/seller/orders/${orderId}`, { token: other.token });
    await fails(404, 'POST', `/seller/orders/${orderId}/accept`, { token: other.token });
    await fails(404, 'PATCH', `/seller/products/${product.id}`, { token: other.token, body: { name: 'Mine now' } });
    await fails(404, 'GET', `/user/orders/${orderId}`, { token: (await newUser()).token });
    await fails(403, 'GET', '/seller/orders', { token: user.token });
    await fails(403, 'GET', '/admin/orders', { token: seller.token });
    await fails(401, 'GET', '/user/cart');

    const phone = nextPhone();
    const staff = await ok('POST', '/seller/staff', { token: seller.token, body: { name: 'Raju', phone, password: 'raju123', permissions: ['orders'] } });
    assert.equal(staff.password, undefined);
    const { accessToken } = await ok('POST', '/seller/auth/login', { body: { phone, password: 'raju123' } });
    await ok('GET', '/seller/orders', { token: accessToken });
    await fails(403, 'GET', '/seller/finance/balance', { token: accessToken });
    await fails(403, 'GET', '/seller/staff', { token: accessToken });
    assert.equal((await ok('GET', '/seller/dashboard', { token: accessToken })).balances, null);
    await ok('PATCH', `/seller/staff/${staff._id}`, { token: seller.token, body: { isActive: false } });
    await fails(401, 'GET', '/seller/orders', { token: accessToken });

    const { FoodAdmin } = await import('../src/core/admin/admin.model.js');
    const sub = await FoodAdmin.create({ email: 'sub@test.in', password: 'x1234567', role: 'SUB_ADMIN' });
    const subToken = sign({ userId: String(sub._id), role: 'SUB_ADMIN' });
    await fails(403, 'GET', '/admin/orders', { token: subToken });
    await FoodAdmin.updateOne({ _id: sub._id }, { $set: { accessibleModules: ['Orders', 'Grocery Orders'] } });
    await ok('GET', '/admin/orders', { token: subToken });
    await ok('GET', '/admin/waiting', { token: subToken });
    const [listed] = (await ok('GET', `/admin/sellers?ids=${seller.id}`, { token: subToken })).items;
    assert.equal(String(listed._id), String(seller.id));
    assert.equal(listed.bank, undefined, 'bank details are not in the shared list');
    await fails(403, 'GET', `/admin/sellers/${seller.id}`, { token: subToken });
    await fails(403, 'GET', '/admin/settings', { token: subToken });
    await fails(403, 'POST', '/admin/categories', { token: subToken, body: { name: 'X', type: 'header' } });

    // Changing the password signs out older sessions.
    const old = sign({ userId: String(seller.id), role: 'SELLER', iat: Math.floor(Date.now() / 1000) - 60 });
    await ok('GET', '/seller/me', { token: old });
    await ok('POST', '/seller/auth/change-password', { token: old, body: { currentPassword: 'secret12', newPassword: 'better-one' } });
    await fails(401, 'GET', '/seller/me', { token: old });
});

test('shop counter: bills, credit, exchange, purchase and reports', opts, async () => {
    const seller = await newSeller();
    const t = { token: seller.token };
    const product = await newProduct(seller, { price: 105, stock: 10, gstRate: 5 });
    const line = (quantity, extra = {}) => ({ productId: product.id, variantId: product.variantId, quantity, ...extra });
    const customer = await ok('POST', '/seller/pos/parties', { ...t, body: { kind: 'customer', name: 'Sita', phone: '9000000001', creditLimit: 300 } });

    const body = { clientId: 'till-1-0001', customerId: customer._id, items: [line(2)], payments: [{ mode: 'cash', amount: 100 }, { mode: 'credit', amount: 110 }] };
    const twice = await Promise.all([1, 2].map(() => ok('POST', '/seller/pos/bills', { ...t, body })));
    assert.equal(twice[0].invoiceNumber, twice[1].invoiceNumber);
    const [bill] = twice;
    assert.deepEqual([bill.total, bill.gstTotal], [210, 10]);
    assert.equal(await stockOf(product), 8);
    await fails(400, 'POST', '/seller/pos/bills', { ...t, body: { items: [line(1)], payments: [{ mode: 'cash', amount: 1 }] } }, /add up/);
    await fails(400, 'POST', '/seller/pos/bills', { ...t, body: { customerId: customer._id, items: [line(2)], payments: [{ mode: 'credit', amount: 210 }] } }, /can owe/);
    assert.equal(await stockOf(product), 8, 'a refused bill changes nothing');

    await ok('POST', `/seller/pos/parties/${customer._id}/payments`, { ...t, body: { amount: 60 } });
    const ledger = await ok('GET', `/seller/pos/parties/${customer._id}/ledger`, t);
    assert.deepEqual([ledger.party.balance, ledger.total], [50, 2]);

    // Brings one back, takes nothing: cash is paid out.
    const exchange = { billId: bill._id, items: [{ itemId: bill.items[0]._id, quantity: 1 }] };
    const back = await ok('POST', '/seller/pos/bills', { ...t, body: { exchange, payments: [{ mode: 'cash', amount: -105 }] } });
    assert.equal(back.total, -105);
    assert.equal(await stockOf(product), 9);
    await fails(400, 'POST', `/seller/pos/bills/${bill._id}/cancel`, { ...t, body: { reason: 'Mistake' } }, /exchanged/);

    const supplier = await ok('POST', '/seller/pos/parties', { ...t, body: { kind: 'supplier', name: 'Wholesale Co' } });
    await ok('POST', '/seller/pos/purchases', { ...t, body: { supplierId: supplier._id, items: [{ productId: product.id, variantId: product.variantId, quantity: 20, rate: 63 }], paid: 260, complete: true } });
    assert.equal(await stockOf(product), 29);
    assert.equal((await ok('GET', `/seller/pos/parties/${supplier._id}/ledger`, t)).party.balance, 1000);

    const sales = await ok('GET', '/seller/pos/reports/sales', t);
    assert.deepEqual([sales.summary.bills, sales.summary.sales, sales.summary.gst], [2, 105, 5]);
    assert.deepEqual([sales.products[0].quantity, sales.products[0].sales], [1, 105]);
    const gst = await ok('GET', '/seller/pos/reports/gst', t);
    assert.deepEqual([gst.collected, gst.paid], [5, 60]);
    await ok('GET', '/seller/pos/reports/stock', t);
    await ok('GET', '/seller/pos/reports/day-close', t);
    assert.equal((await ok('GET', `/admin/sellers/${seller.id}/pos/bills`, { token: ctx.adminToken })).total, 2);
});

test('home page, reviews, wishlist, tickets and the admin pages load', opts, async () => {
    const seller = await newSeller();
    const rider = await newRider();
    const product = await newProduct(seller);
    const { user, orderId } = await buy(product);
    await fails(404, 'POST', '/user/reviews', { token: user.token, body: { orderId, productId: product.id, rating: 5 } });
    await deliverOrder(orderId, seller, rider);
    const review = await ok('POST', '/user/reviews', { token: user.token, body: { orderId, productId: product.id, rating: 4, comment: 'Good' } });
    await fails(409, 'POST', '/user/reviews', { token: user.token, body: { orderId, productId: product.id, rating: 1 } });
    await ok('POST', `/admin/reviews/${review._id}/decide`, { token: ctx.adminToken, body: { status: 'approved' } });
    assert.equal((await ok('GET', `/products/${product.id}`)).product.ratingAverage, 4);

    const a = { token: ctx.adminToken };
    await ok('POST', '/admin/sections', { ...a, body: { type: 'products', title: 'Popular', productIds: [product.id] } });
    await ok('POST', '/admin/sections', { ...a, body: { type: 'products', title: 'Staples', categoryIds: [ctx.category._id] } });
    await ok('POST', '/admin/sections', { ...a, body: { type: 'sellers', title: 'Shops near you' } });
    await ok('POST', '/admin/sections', { ...a, body: { type: 'categories', title: 'Shop by category', categoryIds: [ctx.category._id] } });
    const home = await ok('GET', `/home?lat=${HOME.lat}&lng=${HOME.lng}`);
    assert.equal(home.sections.length, 4);
    assert.equal(home.serviceable, true);
    assert.equal((await ok('GET', `/home?lat=${FAR.lat}&lng=${FAR.lng}`)).serviceable, false);

    await ok('PUT', `/user/wishlist/${product.id}`, { token: user.token });
    assert.equal((await ok('GET', '/user/wishlist', { token: user.token })).items.length, 1);
    const ticket = await ok('POST', '/user/tickets', { token: user.token, body: { subject: 'Late', text: 'Where is it?', orderId } });
    await ok('POST', `/admin/tickets/${ticket._id}/messages`, { ...a, body: { text: 'Delivered now' } });
    assert.ok((await ok('GET', '/user/notifications', { token: user.token })).unread > 0);
    const again = await ok('POST', `/user/orders/${orderId}/reorder`, { token: user.token });
    assert.equal(again.cart.shops.length, 1);

    for (const path of ['/admin/dashboard', '/admin/sellers', `/admin/sellers/${seller.id}`, '/admin/products?stock=low', '/admin/categories', '/admin/brands', `/admin/orders/${orderId}`,
        `/admin/orders/${orderId}/riders`, '/admin/orders?q=SG', '/admin/coupons', '/admin/campaigns', '/admin/sections', '/admin/reviews', '/admin/tickets', '/admin/withdrawals', '/admin/settings']) await ok('GET', path, a);
    for (const path of ['/seller/dashboard', '/seller/finance/earnings', '/seller/stock/history', '/seller/staff/cash', '/seller/staff/activity', '/seller/campaigns', '/seller/reviews', '/seller/products']) await ok('GET', path, { token: seller.token });
    for (const path of ['/delivery/jobs/history', '/delivery/earnings', '/delivery/jobs/active']) await ok('GET', path, { token: rider.token });
    for (const path of ['/settings', '/categories', '/shops', '/search/suggestions?q=rice']) await ok('GET', path);
    for (const path of ['/user/coupons', '/user/orders']) await ok('GET', path, { token: user.token });
});

test('seller panel extras: admin adds products for a shop, waiting counts, returns list, own tickets, purchases', opts, async () => {
    const [seller, other] = [await newSeller(), await newSeller()];
    const t = { token: seller.token };
    const a = { token: ctx.adminToken };

    // The admin adds and changes a product for a shop: no approval needed.
    const made = await ok('POST', '/admin/products', { ...a, body: { sellerId: String(seller.id), name: 'Sugar', categoryId: ctx.category._id, variants: [{ name: '1 kg', mrp: 50, price: 45, stock: 4 }] } });
    assert.equal(made.approvalStatus, 'approved');
    assert.equal(String(made.sellerId), String(seller.id));
    const changed = await ok('PUT', `/admin/products/${made._id}`, { ...a, body: { name: 'White sugar' } });
    assert.deepEqual([changed.name, changed.approvalStatus], ['White sugar', 'approved']);
    await ok('PUT', `/admin/products/${made._id}/stock`, { ...a, body: { variantId: String(made.variants[0]._id), stock: 9 } });
    assert.equal(await stockOf({ id: String(made._id), variantId: String(made.variants[0]._id) }), 9);
    await fails(400, 'POST', '/admin/products', { ...a, body: { name: 'No shop', categoryId: ctx.category._id, variants: [{ mrp: 5, price: 5 }] } });

    // Waiting counts for the menu badges.
    const product = await newProduct(seller);
    const { orderId } = await buy(product);
    assert.deepEqual(await ok('GET', '/seller/waiting', t), { orders: 1, returns: 0 });
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { 'return.status': 'dropped' } });
    assert.deepEqual(await ok('GET', '/seller/waiting', t), { orders: 1, returns: 1 });
    assert.equal((await ok('GET', '/seller/orders?returns=true&returnStatus=requested,dropped', t)).total, 1);
    assert.equal((await ok('GET', '/seller/orders?returns=true&returnStatus=refunded', t)).total, 0);
    assert.equal((await ok('GET', '/seller/orders?returns=true&returnStatus=', t)).total, 1, 'empty means any return');

    // A shop sees its own tickets only.
    const ticket = await ok('POST', '/seller/tickets', { ...t, body: { subject: 'Payout', text: 'When?', orderId } });
    await fails(404, 'POST', '/seller/tickets', { token: other.token, body: { subject: 'X', text: 'Y', orderId } });
    assert.equal((await ok('GET', `/seller/tickets/${ticket._id}`, t)).messages.length, 1);
    await fails(404, 'GET', `/seller/tickets/${ticket._id}`, { token: other.token });
    await ok('POST', `/seller/tickets/${ticket._id}/messages`, { ...t, body: { text: 'Any news?' } });
    assert.equal((await ok('GET', `/seller/tickets/${ticket._id}`, t)).messages.length, 2);

    // One purchase can be opened again.
    const supplier = await ok('POST', '/seller/pos/parties', { ...t, body: { kind: 'supplier', name: 'Dealer' } });
    const draft = await ok('POST', '/seller/pos/purchases', { ...t, body: { supplierId: supplier._id, items: [{ productId: product.id, variantId: product.variantId, quantity: 2, rate: 60 }] } });
    const opened = await ok('GET', `/seller/pos/purchases/${draft._id}`, t);
    assert.equal(opened.items.length, 1);
    await fails(404, 'GET', `/seller/pos/purchases/${draft._id}`, { token: other.token });

    // Opening hours and the open switch.
    const hours = await ok('PATCH', '/seller/me/availability', { ...t, body: { isOpen: false, useHours: true, hours: { open: '08:00', close: '21:00', days: [1, 2, 3] } } });
    assert.deepEqual([hours.isOpen, hours.useHours, hours.hours.days], [false, true, [1, 2, 3]]);
    await fails(400, 'PATCH', '/seller/me/availability', { ...t, body: { hours: { open: '8am', close: '21:00', days: [] } } });

    // Withdrawal needs money that has cleared.
    await fails(400, 'POST', '/seller/finance/withdrawals', { ...t, body: { amount: 100 } }, /withdraw up to/);
});

test('home page: made once from the catalogue, then every part follows the admin', opts, async () => {
    const a = { token: ctx.adminToken };
    const here = `lat=${HOME.lat}&lng=${HOME.lng}`;
    const at = `/home?${here}`;
    const part = async (type) => (await ok('GET', at)).sections.find((s) => s.type === type);
    await m.GroceryHomeSection.deleteMany({});
    await m.GrocerySettings.updateOne({ key: 'grocery' }, { $set: { homeCreated: false } });
    await ok('PATCH', `/admin/categories/${ctx.category._id}`, { ...a, body: { image: 'https://example.com/staples.png' } });
    const seller = await newSeller();
    const brand = await m.GroceryBrand.create({ name: 'Homebrand', key: 'homebrand' });
    const product = await newProduct(seller, { price: 80, mrp: 100, brand: 'Homebrand', images: ['https://example.com/rice.png'] });

    // Several first visits together make one page.
    await Promise.all([ok('GET', at), ok('GET', at), ok('GET', at), ok('GET', '/admin/sections?headerId=', a)]);
    assert.equal(await m.GroceryHomeSection.countDocuments({ headerId: null }), 9);
    const hero = await part('hero');
    assert.deepEqual([hero.banners[0].title, hero.banners[0].linkValue, hero.banners[0].style], ['Staples', String(ctx.category._id), 'card']);
    assert.ok((await part('categories')).categories.some((c) => c.name === 'Staples'), 'no chosen categories means all');
    assert.equal((await part('brands')).brands.find((b) => b.name === 'Homebrand').image, 'https://example.com/rice.png');
    const deals = await part('products');
    assert.ok(deals.products.every((p) => p.variants[0].discountPercent > 0) && deals.more.sort === 'discount');
    // A tab that was not arranged shows its own part of the automatic sections.
    const tab = await ok('GET', `${at}&headerId=${ctx.header._id}`);
    assert.ok(tab.sections.length && !tab.sections.some((s) => s.type === 'hero'));

    // Banners follow their dates and the switch.
    const heroRow = (await ok('GET', '/admin/sections?headerId=', a)).items.find((s) => s.type === 'hero');
    const pic = { image: 'https://example.com/b.png' };
    const hour = 3600 * 1000;
    const banners = [
        { ...pic, title: 'Now', startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + hour) }, { ...pic, title: 'Later', startsAt: new Date(Date.now() + hour) },
        { ...pic, title: 'Over', endsAt: new Date(Date.now() - hour) }, { ...pic, title: 'Off', isActive: false }, { ...pic, title: 'Always', style: 'card', backgroundColor: '#AABBCC', buttonText: 'Go' },
    ];
    await ok('PATCH', `/admin/sections/${heroRow._id}`, { ...a, body: { banners, autoplaySeconds: 7 } });
    const shown = await part('hero');
    assert.deepEqual([shown.banners.map((b) => b.title), shown.autoplaySeconds, shown.banners[1].buttonText], [['Now', 'Always'], 7, 'Go']);
    await fails(400, 'PATCH', `/admin/sections/${heroRow._id}`, { ...a, body: { banners: [{ ...pic, backgroundColor: 'url(x)' }] } });
    await fails(400, 'PATCH', `/admin/sections/${heroRow._id}`, { ...a, body: { banners: [{ ...pic, startsAt: new Date(), endsAt: new Date(Date.now() - hour) }] } });

    // Notice, coupons, sale with a countdown, chosen brand.
    await ok('POST', '/admin/sections', { ...a, body: { type: 'notice', messages: ['Open till late today'] } });
    assert.deepEqual((await part('notice')).messages, ['Open till late today']);
    const dates = { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + hour) };
    await ok('POST', '/admin/coupons', { ...a, body: { code: 'HOMESHOW', type: 'flat', value: 20, ...dates } });
    await ok('POST', '/admin/coupons', { ...a, body: { code: 'HOMEHIDE', type: 'flat', value: 20, isHidden: true, ...dates } });
    const codes = (await part('coupons')).coupons.map((c) => c.code);
    assert.ok(codes.includes('HOMESHOW') && !codes.includes('HOMEHIDE'));
    const sale = await ok('POST', '/admin/campaigns', { ...a, body: { name: 'Home sale', discountType: 'percent', discountValue: 50, joinBy: dates.endsAt, ...dates, status: 'published' } });
    const saleOn = async () => (await part('campaign'))?.campaigns.find((c) => c.name === 'Home sale');
    assert.equal(await saleOn(), undefined, 'a sale nobody joined is not shown');
    await ok('PUT', `/seller/campaigns/${sale._id}`, { token: seller.token, body: { join: true, productIds: [product.id] } });
    assert.deepEqual([(await saleOn()).products[0].variants[0].price, Boolean((await saleOn()).endsAt)], [40, true]);
    await ok('PATCH', `/admin/campaigns/${sale._id}`, { ...a, body: { status: 'paused' } });
    assert.equal(await saleOn(), undefined);
    await ok('PATCH', `/admin/brands/${brand._id}`, { ...a, body: { isActive: false } });
    assert.ok(!(await part('brands'))?.brands.some((b) => b.name === 'Homebrand'));

    // Search words: the admin's, or else the categories.
    assert.ok((await ok('GET', '/settings')).searchHints.includes('Staples'));
    await ok('PATCH', '/admin/settings', { ...a, body: { searchHints: ['mango'] } });
    assert.deepEqual((await ok('GET', '/settings')).searchHints, ['mango']);

    // Buy again: only what was delivered to this customer.
    const { user, orderId } = await buy(product);
    assert.equal((await ok('GET', `/user/again?${here}`, { token: user.token })).length, 0);
    await deliverOrder(orderId, seller, await newRider());
    assert.deepEqual((await ok('GET', `/user/again?${here}`, { token: user.token })).map((p) => p._id), [product.id]);
    await fails(401, 'GET', '/user/again');

    // An emptied page stays empty until the admin asks for the ready-made one.
    for (const { _id } of (await ok('GET', '/admin/sections?headerId=&limit=100', a)).items) await ok('DELETE', `/admin/sections/${_id}`, a);
    assert.equal((await ok('GET', at)).sections.length, 0);
    assert.equal((await ok('POST', '/admin/sections/starter', a)).made, true);
    assert.equal((await ok('POST', '/admin/sections/starter', a)).made, false);
    assert.ok((await ok('GET', at)).sections.length);
});

test('a product description reaches the customer cards, the product page, the seller and the admin', opts, async () => {
    const a = { token: ctx.adminToken };
    const at = `lat=${HOME.lat}&lng=${HOME.lng}`;
    const seller = await newSeller();
    const product = await newProduct(seller, { price: 80, mrp: 100 });
    const card = async () => (await ok('GET', `/products?${at}&sellerId=${seller.id}`)).items.find((p) => p._id === String(product.id));
    assert.equal((await card()).summary, '');

    const text = `Fresh rice for daily meals.\n\nGood for: ${'pulao and biryani '.repeat(10).trim()}`;
    await ok('PUT', `/admin/products/${product.id}`, { ...a, body: { description: text } });
    assert.equal((await card()).summary, 'Fresh rice for daily meals.');
    assert.equal((await ok('GET', `/products/${product.id}?${at}`)).product.description, text);
    assert.equal((await ok('GET', `/admin/products?sellerId=${seller.id}`, a)).items[0].description, text);
    assert.equal((await m.GroceryProduct.findById(product.id)).description, text);

    await ok('PUT', `/admin/products/${product.id}`, { ...a, body: { description: 'word '.repeat(60) } });
    const { summary } = await card();
    assert.ok(summary.length <= 111 && summary.endsWith('word…'), summary);
});

test('a shop phone registered for ringing is found when a new order must ring', opts, async () => {
    const seller = await newSeller();
    await ok('POST', '/seller/push-token', { token: seller.token, body: { token: 'ring-token-0123456789', platform: 'mobile', deviceId: 'phone-1', nativeAlert: true } });
    const { listOwnerUrgentPushTargets } = await import('../src/core/notifications/voip.service.js');
    const targets = await listOwnerUrgentPushTargets({ ownerType: 'SELLER', ownerId: String(seller.id) });
    assert.deepEqual(targets.nativeAlertTokens, ['ring-token-0123456789']);
});

test('an admin can delete a grocery order and detach linked records', opts, async () => {
    const seller = await newSeller();
    const product = await newProduct(seller, { price: 90, stock: 10 });
    const { user, orderId, checkout } = await buy(product);
    await m.GroceryTicket.create({ ownerType: 'USER', ownerId: user.id, orderId, subject: 'Help with order' });
    const deleted = await ok('DELETE', `/admin/orders/${orderId}`, { token: ctx.adminToken });
    assert.equal(deleted.deleted, true);
    assert.equal(await m.GroceryOrder.exists({ _id: orderId }), null);
    assert.equal(await m.GroceryCheckout.exists({ _id: checkout._id }), null);
    const ticket = await m.GroceryTicket.findOne({ ownerId: user.id, subject: 'Help with order' }).lean();
    assert.equal(ticket.orderId, null);
    await fails(404, 'DELETE', `/admin/orders/${orderId}`, { token: ctx.adminToken });
});

test('a seller deletes the account: unfinished orders first, owed money is paid out, old orders stay', opts, async () => {
    const seller = await newSeller({ email: 'shop@example.com', gstin: 'GST1', documents: { idProof: '/uploads/id.png' } });
    const other = await newSeller();
    const product = await newProduct(seller, { price: 100, stock: 10 });
    const otherProduct = await newProduct(other, { price: 100, stock: 10 });
    const staff = await ok('POST', '/seller/staff', { token: seller.token, body: { name: 'Sunil', phone: nextPhone(), password: 'secret12', permissions: ['orders'] } });
    const staffToken = sign({ userId: String(staff._id), role: 'SELLER_STAFF' });
    await m.GroceryPosParty.create({ sellerId: seller.id, kind: 'customer', name: 'Walk in', phone: '9000000001' });
    const session = await ok('POST', '/seller/auth/login', { body: { phone: seller.phone, password: 'secret12' } });
    const remove = (body = { password: 'secret12' }, token = seller.token) => call('DELETE', '/seller/account', { token, body });

    assert.equal((await remove({ password: 'wrong123' })).status, 400);
    assert.equal((await remove(undefined, staffToken)).status, 403, 'staff cannot delete the shop');

    const { user, orderId } = await buy(product, { quantity: 2 });
    const running = await remove();
    assert.equal(running.status, 409);
    assert.match(running.message, /still running/);
    await deliverOrder(orderId, seller, await newRider());
    assert.match((await remove()).message, /can still return/);
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { sellerPayoutAt: new Date(0), 'return.status': 'disputed' } });
    assert.match((await remove()).message, /return\(s\) are still open/);
    await m.GroceryOrder.updateOne({ _id: orderId }, { $set: { 'return.status': 'none' } });

    const bank = (await m.GrocerySeller.findById(seller.id).lean()).bank;
    await m.GrocerySeller.updateOne({ _id: seller.id }, { $set: { bank: {} } });
    assert.match((await remove()).message, /Add a bank account/);
    await m.GrocerySeller.updateOne({ _id: seller.id }, { $set: { bank } });
    assert.ok(await m.GrocerySellerStaff.exists({ sellerId: seller.id }), 'a refused request changes nothing');

    const owed = (await ok('GET', '/seller/finance/balance', { token: seller.token })).available;
    assert.ok(owed > 0);
    const shopper = await newUser();
    await addToCart(shopper, product, 1);
    const both = await Promise.all([remove(), remove()]);
    assert.equal(both.filter((r) => r.success).length, 1, JSON.stringify(both));
    assert.equal(both.find((r) => r.success).data.finalPayout, owed);

    // Nobody can go on using the shop, and nothing personal is left on its row.
    assert.equal((await call('GET', '/seller/me', { token: seller.token })).status, 401);
    assert.equal((await call('GET', '/seller/me', { token: staffToken })).status, 401);
    assert.equal((await call('POST', '/seller/auth/login', { body: { phone: seller.phone, password: 'secret12' } })).success, false);
    assert.equal(await mongoose.model('FoodRefreshToken').exists({ token: session.refreshToken }), null);
    const row = await m.GrocerySeller.findById(seller.id).lean();
    assert.equal(row.isActive, false);
    assert.ok(row.deletedAt);
    assert.ok(!JSON.stringify(row).match(new RegExp(`${seller.phone}|Meena|shop@|GST1|id\\.png`)), JSON.stringify(row));
    for (const Model of [m.GrocerySellerStaff, m.GroceryProduct, m.GroceryPosParty]) assert.equal(await Model.countDocuments({ sellerId: seller.id }), 0);
    assert.equal((await m.GroceryCart.findOne({ userId: shopper.id }).lean()).items.length, 0);
    await addToCart(shopper, otherProduct, 1);

    // The accounts still add up, and the last payout can be paid but not lost.
    const record = await mongoose.model('AccountDeletion').findOne({ originalId: seller.id }).lean();
    assert.equal(record.accountType, 'SELLER');
    assert.equal(record.phone, seller.phone);
    assert.equal(record.orderCount, 1);
    assert.equal(record.financialSnapshot.pendingWithdrawals, owed);
    const last = await m.GrocerySellerWithdrawal.findOne({ sellerId: seller.id }).lean();
    assert.equal(last.amount, owed);
    assert.equal(last.bank.upiId, 'shop@upi');
    await fails(400, 'POST', `/admin/withdrawals/${last._id}/decide`, { token: ctx.adminToken, body: { status: 'rejected', note: 'no' } }, /only be paid/);
    await ok('POST', `/admin/withdrawals/${last._id}/decide`, { token: ctx.adminToken, body: { status: 'approved', reference: 'UTR1' } });
    const seen = await ok('GET', `/user/orders/${orderId}`, { token: user.token });
    assert.equal(seen.seller.shopName, 'Deleted shop');
    assert.equal(seen.seller.phone, '');
    await ok('GET', `/admin/orders/${orderId}`, { token: ctx.adminToken });
    await ok('GET', `/admin/sellers/${seller.id}`, { token: ctx.adminToken });
    const list = await ok('GET', '/admin/sellers', { token: ctx.adminToken });
    assert.ok(!list.items.some((s) => String(s._id) === String(seller.id)));
    await fails(404, 'PATCH', `/admin/sellers/${seller.id}`, { token: ctx.adminToken, body: { isActive: true } });
    await fails(404, 'DELETE', `/admin/sellers/${seller.id}`, { token: ctx.adminToken });
    assert.ok(await m.GrocerySeller.create({ ownerName: 'Meena', shopName: 'New shop', phone: seller.phone, password: 'secret12', location: { type: 'Point', coordinates: [SHOP.lng, SHOP.lat] } }), 'the number is free again');
});

test('an admin deletes sellers: an unused shop leaves no row, and a checkout at the same moment is never stranded', opts, async () => {
    const unused = await newSeller();
    await newProduct(unused);
    await ok('DELETE', `/admin/sellers/${unused.id}`, { token: ctx.adminToken });
    assert.equal(await m.GrocerySeller.exists({ _id: unused.id }), null);

    for (let i = 0; i < 6; i += 1) {
        const seller = await newSeller();
        const product = await newProduct(seller);
        const user = await newUser();
        await addToCart(user, product, 1);
        const [bought, removed] = await Promise.all([order(user), call('DELETE', `/admin/sellers/${seller.id}`, { token: ctx.adminToken })]);
        assert.notEqual(Boolean(bought.success), Boolean(removed.success), `${bought.message} / ${removed.message}`);
        assert.equal(await m.GroceryOrder.countDocuments({ sellerId: seller.id }), bought.success ? 1 : 0);
    }
});
