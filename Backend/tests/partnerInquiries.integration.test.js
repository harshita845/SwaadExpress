/**
 * The "become a partner" forms: each kind has its own list and its own count in the admin panel.
 * Runs against an IN-MEMORY MongoDB.
 */
import test, { before, after } from 'node:test';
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
let inquiries, admin;

before(async () => {
    if (!replSet) return;
    process.env.MONGODB_URI = replSet.getUri('partner_inquiries_test');
    await mongoose.connect(process.env.MONGODB_URI);
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    inquiries = await import('../src/modules/food/inquiry/services/partnerInquiry.service.js');
    admin = await import('../src/modules/food/admin/services/admin.service.js');
});

after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
});

test('restaurant, delivery and seller requests are listed and counted apart', opts, async () => {
    const person = { fullName: 'Test Person', city: 'Indore' };
    await inquiries.submitInquiry({ ...person, type: 'restaurant', phone: '9000000001', restaurantName: 'Test Kitchen' });
    await inquiries.submitInquiry({ ...person, type: 'delivery', phone: '9000000002', vehicleType: 'bike' });
    const seller = await inquiries.submitInquiry({ ...person, type: 'seller', phone: '9000000003', restaurantName: 'Test Store' });

    const list = await inquiries.listInquiries({ type: 'seller' });
    assert.equal(list.total, 1);
    assert.equal(list.inquiries[0].restaurantName, 'Test Store');

    let badges = await admin.getSidebarBadges();
    assert.deepEqual([badges.restaurantInquiries, badges.deliveryInquiries, badges.sellerInquiries, badges.totalInquiries], [1, 1, 1, 3]);

    await inquiries.updateInquiry(String(seller._id), { status: 'contacted' });
    badges = await admin.getSidebarBadges();
    assert.deepEqual([badges.sellerInquiries, badges.totalInquiries], [0, 2]);
});
