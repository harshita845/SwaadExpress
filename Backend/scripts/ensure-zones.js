/**
 * Make sure the two SwaadExpress delivery zones exist: Indore Zone and Balotra Zone.
 *
 *   node scripts/ensure-zones.js           # dry run: only reports
 *   node scripts/ensure-zones.js --apply   # creates whichever zone is missing
 *
 * Zones keep fixed ids because restaurants, delivery partners and categories store zoneId:
 * re-creating a deleted zone under its old id reconnects all of them. Existing zones are never
 * modified (admin-panel edits to their boundary or settings are kept), and nothing is deleted.
 */
import 'dotenv/config';
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');

const ZONES = [
    {
        _id: new mongoose.Types.ObjectId('6b07d3b898f8726d8c0ce3a4'),
        name: 'Indore Zone',
        zoneName: 'Indore Zone',
        country: 'India',
        serviceLocation: 'Indore, Madhya Pradesh',
        unit: 'kilometer',
        // Indore city and its outskirts
        coordinates: [
            { latitude: 22.6, longitude: 75.75 },
            { latitude: 22.85, longitude: 75.75 },
            { latitude: 22.85, longitude: 76.0 },
            { latitude: 22.6, longitude: 76.0 }
        ],
        centerPoint: { latitude: 22.725, longitude: 75.875 },
        serviceRadius: null,
        isRadiusEnabled: false,
        isActive: true
    },
    {
        _id: new mongoose.Types.ObjectId('6b111c764d37c92b6c13a6b1'),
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
        serviceRadius: null,
        isRadiusEnabled: false,
        isActive: true
    }
];

const run = async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;
    const zones = db.collection('food_zones');
    console.log(`Database: ${db.databaseName}  (${APPLY ? 'APPLY' : 'dry run'})`);

    for (const zone of ZONES) {
        const existing = await zones.findOne({ _id: zone._id });
        const linked = {};
        for (const col of ['food_restaurants', 'food_delivery_partners', 'food_categories']) {
            linked[col] = await db.collection(col).countDocuments({ zoneId: zone._id });
        }
        const links = Object.entries(linked).map(([c, n]) => `${c.replace('food_', '')}: ${n}`).join(', ');

        if (existing) {
            console.log(`  ok       ${zone.name} (${existing.isActive ? 'active' : 'INACTIVE'}) — ${links}`);
            continue;
        }
        console.log(`  missing  ${zone.name} — ${links}`);
        if (APPLY) {
            const now = new Date();
            await zones.insertOne({ ...zone, createdAt: now, updatedAt: now });
            console.log(`  created  ${zone.name}`);
        }
    }

    const others = await zones.find({ _id: { $nin: ZONES.map((z) => z._id) } }).project({ name: 1 }).toArray();
    if (others.length) console.log(`  note: other zones also exist: ${others.map((z) => z.name).join(', ')}`);
    if (!APPLY) console.log('Dry run only. Re-run with --apply to create missing zones.');
    await mongoose.disconnect();
};

run().then(() => process.exit(0)).catch((err) => {
    console.error('ensure-zones failed:', err.message);
    process.exit(1);
});
