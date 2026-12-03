/**
 * One-time copy of the old (pre-SwaadExpress) database into a fresh SwaadExpress database.
 *
 *   SOURCE_MONGODB_URI=<old db> TARGET_MONGODB_URI=<new db> \
 *     node scripts/migrate-to-swaadexpress.js --secrets /path/to/secrets.json [--apply]
 *
 * Without --apply it only prints what it would copy. It refuses to write into a target that
 * already has restaurants. The source database is only read, never changed.
 *
 * What ends up in the target:
 *   - Zones: "Indore Zone" (copied) and a new "Balotra Zone" (Rajasthan). Nothing else.
 *   - Restaurants: the 3 Indore restaurants, plus 3 restaurants from other zones re-pinned to
 *     Balotra addresses. Each one's items, combos, menu, outlet timings and commission rule come
 *     along, so no item ever belongs to a restaurant in another zone.
 *   - Categories: global ones, plus restaurant-scoped ones of the copied restaurants only.
 *   - Platform settings: admin login, fees, plans, banners, landing page, business settings and
 *     theme, rebranded to SwaadExpress.
 *   - Admin-panel env settings (encrypted with the same ENCRYPTION_KEY), with the Firebase and
 *     Cloudinary keys replaced by the ones in --secrets.
 * Not copied: users, orders, payments, delivery partners, tokens, notifications, franchises.
 *
 * secrets.json: { "cloudinary": { "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET" },
 *                 "firebase": { "VITE_FIREBASE_API_KEY", ... , "FIREBASE_PROJECT_ID" },
 *                 "brand": { "logo", "logoDark", "icon" } }
 */
import fs from 'fs';
import 'dotenv/config';
import mongoose from 'mongoose';
import { encrypt } from '../src/utils/encryption.js';
import { groupOfKey } from '../src/config/envGroups.js';

const APPLY = process.argv.includes('--apply');
const secretsPath = process.argv[process.argv.indexOf('--secrets') + 1];
const { SOURCE_MONGODB_URI, TARGET_MONGODB_URI } = process.env;
if (!SOURCE_MONGODB_URI || !TARGET_MONGODB_URI || !process.argv.includes('--secrets') || !secretsPath) {
    console.error('Set SOURCE_MONGODB_URI and TARGET_MONGODB_URI, and pass --secrets <file>');
    process.exit(1);
}
const secrets = JSON.parse(fs.readFileSync(secretsPath, 'utf8'));

const BRAND = 'SwaadExpress';
const INDORE_ZONE_NAME = 'Indore Zone';

// Restaurants moved to Balotra, with real Balotra localities (pincode 344022)
const BALOTRA_RESTAURANTS = {
    'Amritsari Tadka': { addressLine1: 'Station Road, Near Railway Station', area: 'Station Road', landmark: 'Near Balotra Railway Station', lat: 25.8290, lng: 72.2420 },
    'The Pind Cafe': { addressLine1: 'Khed Road, Near Bus Stand', area: 'Khed Road', landmark: 'Near Balotra Bus Stand', lat: 25.8400, lng: 72.2330 },
    'South Indian Dosa House': { addressLine1: 'Sadar Bazaar, Main Market', area: 'Sadar Bazaar', landmark: 'Near Sadar Bazaar', lat: 25.8335, lng: 72.2385 }
};

const BALOTRA_ZONE = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Balotra Zone',
    zoneName: 'Balotra Zone',
    country: 'India',
    serviceLocation: 'Balotra, Rajasthan',
    unit: 'kilometer',
    coordinates: [
        { latitude: 25.78, longitude: 72.17 },
        { latitude: 25.97, longitude: 72.17 },
        { latitude: 25.97, longitude: 72.32 },
        { latitude: 25.78, longitude: 72.32 }
    ],
    centerPoint: { latitude: 25.875, longitude: 72.245 },
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
};

// Gold-on-black theme from the SwaadExpress logo
const THEME = {
    user_app: { primaryColor: '#8C6914', secondaryColor: '#5E4710' },
    restaurant_app: { primaryColor: '#8C6914', secondaryColor: '#5E4710' },
    delivery_app: { primaryColor: '#8C6914', secondaryColor: '#5E4710' },
    admin_app: { primaryColor: '#8C6914', secondaryColor: '#0B0B0B' }
};

const idStr = (v) => String(v);

const run = async () => {
    const src = (await mongoose.createConnection(SOURCE_MONGODB_URI).asPromise()).db;
    const tgtConn = await mongoose.createConnection(TARGET_MONGODB_URI).asPromise();
    const tgt = tgtConn.db;
    console.log(`Source: ${src.databaseName}  ->  Target: ${tgt.databaseName}  (${APPLY ? 'APPLY' : 'dry run'})`);

    if (src.databaseName === tgt.databaseName && SOURCE_MONGODB_URI === TARGET_MONGODB_URI) {
        throw new Error('Source and target are the same database');
    }
    if (await tgt.collection('food_restaurants').countDocuments() > 0) {
        throw new Error('Target already has restaurants; refusing to overwrite');
    }

    const plan = {}; // collection -> docs
    const add = (col, docs) => { plan[col] = (plan[col] || []).concat(docs); };

    // Zones
    const indore = await src.collection('food_zones').findOne({ name: INDORE_ZONE_NAME });
    if (!indore) throw new Error('Indore Zone not found in source');
    add('food_zones', [indore, BALOTRA_ZONE]);

    // Restaurants
    const indoreRestaurants = await src.collection('food_restaurants').find({ zoneId: indore._id }).toArray();
    const balotraSource = await src.collection('food_restaurants')
        .find({ restaurantName: { $in: Object.keys(BALOTRA_RESTAURANTS) } }).toArray();
    if (balotraSource.length !== Object.keys(BALOTRA_RESTAURANTS).length) {
        throw new Error('Some Balotra source restaurants are missing');
    }
    const balotraRestaurants = balotraSource.map((r) => {
        const a = BALOTRA_RESTAURANTS[r.restaurantName];
        const address = `${a.addressLine1}, Balotra, Rajasthan 344022, India`;
        const place = { addressLine1: a.addressLine1, addressLine2: '', area: a.area, city: 'Balotra', state: 'Rajasthan', pincode: '344022', landmark: a.landmark };
        return {
            ...r,
            ...place,
            zoneId: BALOTRA_ZONE._id,
            location: {
                ...(r.location || {}),
                type: 'Point',
                coordinates: [a.lng, a.lat],
                latitude: a.lat,
                longitude: a.lng,
                formattedAddress: address,
                address,
                ...place
            },
            updatedAt: new Date()
        };
    });
    const restaurants = [...indoreRestaurants, ...balotraRestaurants].map((r) => ({
        ...r, fcmTokens: [], fcmTokenMobile: [], pushDevices: []
    }));
    add('food_restaurants', restaurants);
    const restaurantIds = restaurants.map((r) => r._id);
    const zoneOf = Object.fromEntries(restaurants.map((r) => [idStr(r._id), r.zoneId]));

    // Per-restaurant data
    for (const col of ['food_items', 'food_combos', 'food_restaurant_menus', 'food_restaurant_outlet_timings', 'payment_restaurant_commissions']) {
        add(col, await src.collection(col).find({ restaurantId: { $in: restaurantIds } }).toArray());
    }

    // Categories: global + scoped to a copied restaurant (zone follows the restaurant)
    const categories = await src.collection('food_categories').find({
        $or: [{ restaurantId: { $exists: false } }, { restaurantId: null }, { restaurantId: { $in: restaurantIds } }]
    }).toArray();
    add('food_categories', categories.map((c) => (c.restaurantId ? { ...c, zoneId: zoneOf[idStr(c.restaurantId)] } : c)));

    // Platform settings copied as-is
    for (const col of ['food_hero_banners', 'food_subscription_plans', 'payment_fee_settings', 'payment_delivery_commission_rules',
        'food_delivery_multi_order_settings', 'food_earning_addons', 'food_page_contents']) {
        add(col, await src.collection(col).find({}).toArray());
    }
    add('food_admins', (await src.collection('food_admins').find({}).toArray())
        .map((a) => ({ ...a, fcmTokens: [], fcmTokenMobile: [], pushDevices: [] })));

    // Rebranded settings
    // Square monogram: logos sit in small square/round slots across the apps
    const logo = { url: secrets.brand.icon, publicId: null };
    add('foodbusinesssettings', (await src.collection('foodbusinesssettings').find({}).toArray()).map((b) => ({
        ...b,
        companyName: BRAND,
        logo,
        userLogo: logo,
        restaurantLogo: logo,
        deliveryLogo: logo,
        favicon: { url: secrets.brand.icon, publicId: null },
        updatedAt: new Date()
    })));
    add('food_landing_settings', (await src.collection('food_landing_settings').find({}).toArray()).map((l) => ({
        ...l,
        copyrightText: `© ${new Date().getFullYear()} ${BRAND}. All rights reserved.`,
        appLinks: { playStore: '', appStore: '' },
        updatedAt: new Date()
    })));
    add('appconfigs', (await src.collection('appconfigs').find({}).toArray()).map((c) => ({
        ...c,
        ...(THEME[c.appName] || {}),
        logoUrl: secrets.brand.icon,
        fontFamily: "'Poppins', sans-serif",
        updatedAt: new Date()
    })));

    // Admin-panel env settings: keep the encrypted values, swap Firebase + Cloudinary
    const envDoc = await src.collection('app_env_settings').findOne({ name: 'app_env' });
    const settings = JSON.parse(JSON.stringify(envDoc?.settings || {}));
    settings.firebase = {}; // old project's service account and web keys must not be reused
    settings.cloudinary = {};
    for (const [key, value] of Object.entries({ ...secrets.firebase, ...secrets.cloudinary })) {
        if (!value) continue;
        const group = groupOfKey(key);
        if (!group) throw new Error(`Unknown env key ${key}`);
        settings[group] = settings[group] || {};
        settings[group][key] = encrypt(String(value));
    }
    add('app_env_settings', [{ ...(envDoc || {}), name: 'app_env', settings, updatedAt: new Date() }]);

    // Cross-zone sanity check before writing
    const itemsBad = (plan.food_items || []).filter((i) => !zoneOf[idStr(i.restaurantId)]);
    if (itemsBad.length) throw new Error(`${itemsBad.length} items point at restaurants that were not copied`);

    for (const [col, docs] of Object.entries(plan)) {
        console.log(`  ${col.padEnd(36)} ${docs.length}`);
    }
    for (const r of restaurants) {
        const zone = idStr(r.zoneId) === idStr(BALOTRA_ZONE._id) ? 'Balotra' : 'Indore';
        const n = plan.food_items.filter((i) => idStr(i.restaurantId) === idStr(r._id)).length;
        console.log(`  [${zone}] ${r.restaurantName} — ${r.city}, ${n} items`);
    }

    if (APPLY) {
        for (const [col, docs] of Object.entries(plan)) {
            if (docs.length) await tgt.collection(col).insertMany(docs, { ordered: true });
        }
        console.log('Done.');
    } else {
        console.log('Dry run only. Re-run with --apply to write.');
    }

    await tgtConn.close();
    await mongoose.disconnect();
};

run().then(() => process.exit(0)).catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
