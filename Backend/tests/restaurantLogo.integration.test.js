/**
 * Changing the logo must not hide an approved restaurant or send it back to "New Joining Request".
 * Other changes still need the admin. Runs on an in-memory MongoDB only.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import sharp from 'sharp';

process.env.NODE_ENV = 'test';
let replSet = null;
try {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
} catch { /* not installed: skipped below */ }
const opts = { skip: replSet ? false : 'mongodb-memory-server is not installed' };
const saved = []; // pictures this test wrote, removed at the end

let service, file, uploadPath;
const restaurants = () => mongoose.model('FoodRestaurant');
const add = async (status) => {
    const _id = new mongoose.Types.ObjectId();
    await restaurants().collection.insertOne({
        _id, restaurantName: `Cafe ${_id}`, restaurantNameNormalized: `cafe ${_id}`, status, isAcceptingOrders: true, profileImage: '/uploads/old.webp',
        ownerPhone: '9000000002', city: 'Indore', ...(status === 'rejected' && { rejectedAt: new Date(), rejectionReason: 'Blurred photo' }),
    });
    return String(_id);
};
const upload = async (id) => {
    const { profileImage } = await service.uploadRestaurantProfileImage(id, file);
    if (profileImage.url.includes('/uploads/')) saved.push(profileImage.url);
    return profileImage.url;
};
const read = (id) => restaurants().findById(id).lean();
const listed = async (id) => JSON.stringify(await service.listApprovedRestaurants({ city: 'Indore', limit: 100 })).includes(id);

before(async () => {
    if (!replSet) return;
    await mongoose.connect(replSet.getUri(), { dbName: 'restaurant_logo_test' });
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    service = await import('../src/modules/food/restaurant/services/restaurant.service.js');
    uploadPath = (await import('../src/config/env.js')).config.uploadPath;
    file = { buffer: await sharp({ create: { width: 20, height: 20, channels: 3, background: '#a17c1a' } }).png().toBuffer(), mimetype: 'image/png' };
});
after(async () => {
    for (const url of saved) fs.rmSync(path.join(uploadPath, url.split('/uploads/')[1]), { force: true });
    if (!replSet) return;
    await mongoose.disconnect();
    await replSet.stop();
});

test('a new logo leaves an approved restaurant approved and visible', opts, async () => {
    const id = await add('approved');
    assert.ok(await listed(id));
    const url = await upload(id);
    let doc = await read(id);
    assert.equal(doc.status, 'approved');
    assert.equal(doc.profileImage, url);
    assert.notEqual(doc.profileImage, '/uploads/old.webp');
    assert.ok(await listed(id));
    assert.equal((await service.updateRestaurantProfile(id, { profileImage: '/uploads/new.webp' })).status, 'approved');
    doc = await read(id);
    assert.equal(doc.profileImage, '/uploads/new.webp');
    assert.equal(doc.pendingUpdateReason, undefined);
});

test('a new restaurant keeps waiting, a rejected one goes back to the admin', opts, async () => {
    const waiting = await add('pending');
    await upload(waiting);
    assert.equal((await read(waiting)).status, 'pending');
    assert.equal(await listed(waiting), false);
    const rejected = await add('rejected');
    await upload(rejected);
    const doc = await read(rejected);
    assert.equal(doc.status, 'pending');
    assert.equal(doc.rejectionReason, undefined);
});

test('a logo sent together with other details still needs approval', opts, async () => {
    const id = await add('approved');
    await service.updateRestaurantProfile(id, { profileImage: '/uploads/new.webp', accountNumber: '123456789' });
    const doc = await read(id);
    assert.equal(doc.status, 'pending');
    assert.equal(doc.pendingUpdateReason, 'Financial Details Update');
});
