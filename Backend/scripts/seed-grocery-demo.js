/**
 * Demo grocery shops for testing: 3 in Indore, 2 in Balotra, 1 in Pachpadra, 3 or 4 products each.
 * Products (name, price, pictures) are read from another grocery database; nothing is written there.
 * Only products whose picture really shows them are used: most products in that database share
 * stand-in pictures of other things (a cabbage for every vegetable, a croissant for milk and eggs).
 *
 *   SOURCE_MONGO_URI=...  TARGET_MONGO_URI=...  node scripts/seed-grocery-demo.js            # preview only
 *   SOURCE_MONGO_URI=...  TARGET_MONGO_URI=...  node scripts/seed-grocery-demo.js --write    # add the shops
 *                         TARGET_MONGO_URI=...  node scripts/seed-grocery-demo.js --remove   # take them out again
 *                         TARGET_MONGO_URI=...  node scripts/seed-grocery-demo.js --describe [--write]
 *                                                 # fill in missing descriptions of the demo products
 *
 * Optional: SELLER_PHONES (6 numbers, comma separated). --write also needs SELLER_PASSWORD, the password for the shop logins.
 * Running --write twice is safe: shops and products that already exist are left as they are.
 */
import mongoose from 'mongoose';
import { GroceryBrand, GroceryCategory, GroceryProduct, GroceryStockMovement } from '../src/modules/quickCommerce/models/catalog.model.js';
import { GrocerySeller } from '../src/modules/quickCommerce/models/seller.model.js';

const args = new Set(process.argv.slice(2));
const MODE = args.has('--describe') ? 'describe' : args.has('--remove') ? 'remove' : args.has('--write') ? 'write' : 'preview';
const SOURCE = process.env.SOURCE_MONGO_URI || '';
const TARGET = process.env.TARGET_MONGO_URI || '';
const PASSWORD = process.env.SELLER_PASSWORD || '';
const PHONES = (process.env.SELLER_PHONES || '9000000101,9000000102,9000000103,9000000104,9000000105,9000000106')
    .split(',').map((p) => p.replace(/\D/g, '').slice(-10));

/** Clean tree: header > category > subcategory. Each one shows a picture of one of its own demo products. */
const TREE = [
    { slug: 'grocery', name: 'Grocery', type: 'header', headerColor: '#7a5a12' },
    { slug: 'atta-rice-dal', name: 'Atta, Rice & Dal', type: 'category', parent: 'grocery' },
    { slug: 'besan-flours', name: 'Besan & Flours', type: 'subcategory', parent: 'atta-rice-dal' },
    { slug: 'masala-salt-oil', name: 'Masala, Salt & Oil', type: 'category', parent: 'grocery' },
    { slug: 'salt-sugar', name: 'Salt & Sugar', type: 'subcategory', parent: 'masala-salt-oil' },
    { slug: 'cold-drinks-juices', name: 'Cold Drinks & Juices', type: 'category', parent: 'grocery' },
    { slug: 'soft-drinks', name: 'Soft Drinks', type: 'subcategory', parent: 'cold-drinks-juices' },
    { slug: 'dairy-bread-eggs', name: 'Dairy, Bread & Eggs', type: 'category', parent: 'grocery' },
    { slug: 'lassi-buttermilk', name: 'Lassi & Buttermilk', type: 'subcategory', parent: 'dairy-bread-eggs' },
    { slug: 'chocolates-sweets', name: 'Chocolates & Sweets', type: 'category', parent: 'grocery' },
    { slug: 'chocolates', name: 'Chocolates', type: 'subcategory', parent: 'chocolates-sweets' },
    { slug: 'baby-care', name: 'Baby Care', type: 'category', parent: 'grocery' },
    { slug: 'diapers', name: 'Diapers & Wipes', type: 'subcategory', parent: 'baby-care' },
];

/** Source product name -> where it goes. Each of these has a picture of the product itself (checked by eye). */
const PLACE = {
    'Aashirvaad besan': 'besan-flours', 'Fortune besan': 'besan-flours', 'Rajdhani besan': 'besan-flours',
    'TATA SALT': 'salt-sugar', 'aashirvaad Salt': 'salt-sugar',
    'Fanta Orange Soft Drink': 'soft-drinks', SPRITE: 'soft-drinks',
    'AMUL LASSI': 'lassi-buttermilk',
    'dairy milk': 'chocolates',
    'Jr.sr. baby pants': 'diapers',
};
/** Nicer names for the source products. */
const RENAME = {
    'Aashirvaad besan': 'Aashirvaad Besan', 'Fortune besan': 'Fortune Besan', 'Rajdhani besan': 'Rajdhani Besan',
    'TATA SALT': 'Tata Salt', 'aashirvaad Salt': 'Aashirvaad Salt', 'Fanta Orange Soft Drink': 'Fanta Orange', SPRITE: 'Sprite',
    'AMUL LASSI': 'Amul Lassi', 'dairy milk': 'Cadbury Dairy Milk Silk', 'Jr.sr. baby pants': 'Jr. Sr. Baby Pants',
};

/** Descriptions by the name shown to customers. The source database has none, or typing like "vdsfs", for most. */
const DESCRIBE = {
    'Aashirvaad Besan': 'Fine gram flour made from chana dal, for crisp pakoras, soft cheela and kadhi.\n\nGood for: pakora, bhajiya, kadhi, cheela and besan ladoo\nStorage: Keep in an airtight container in a cool, dry place',
    'Fortune Besan': 'Smooth gram flour from chana dal that mixes easily into batters and doughs.\n\nGood for: pakora, dhokla, gatte, sev and mithai\nStorage: Keep in an airtight container in a cool, dry place',
    'Rajdhani Besan': 'Everyday gram flour from chana dal for snacks, curries and sweets.\n\nGood for: bhajiya, kadhi, missi roti and besan barfi\nStorage: Keep in an airtight container in a cool, dry place',
    'Tata Salt': 'Iodised salt for everyday cooking and seasoning.\n\nGood for: dal, sabzi, dough, salads and pickles\nStorage: Keep dry and close the pack after use',
    'Aashirvaad Salt': 'Iodised table salt that brings out the taste of your daily meals.\n\nGood for: dal, sabzi, roti dough, raita and salads\nStorage: Keep dry and close the pack after use',
    'Fanta Orange': 'Fizzy orange-flavoured soft drink, best served chilled.\n\nGood with: snacks, pizza and party food\nStorage: Keep in a cool place away from sunlight; refrigerate after opening',
    Sprite: 'Clear, fizzy lemon-lime soft drink with a crisp, refreshing taste.\n\nGood with: spicy food and snacks, or in mocktails\nStorage: Keep in a cool place away from sunlight; refrigerate after opening',
    'Amul Lassi': 'Sweet, creamy curd drink, ready to pour. Shake well and serve chilled.\n\nGood with: parathas, lunch or as a summer cooler\nStorage: Follow the pack; refrigerate after opening and finish soon',
    'Cadbury Dairy Milk Silk': 'Smooth, creamy milk chocolate that melts in the mouth. A sweet treat or a small gift.\n\nGood for: gifting, sharing and desserts\nStorage: Keep in a cool, dry place away from sunlight',
    'Jr. Sr. Baby Pants': 'Pull-up diaper pants that are easy to put on and take off an active baby.\n\nHow to use: Pull up like regular pants; tear the sides to remove\nCheck the size and weight range on the pack before buying',
};
/** Empty, or left over from somebody trying out the form. */
const noDescription = (text) => !String(text || '').trim() || /^(best lassi|vdsf\w*)$/i.test(String(text).trim());

/** Fills in demo products without a real description. Text a seller or admin has written stays. */
async function describe(save) {
    const shops = await GrocerySeller.find({ phone: { $in: PHONES } }).select('_id shopName').lean();
    const nameOf = new Map(shops.map((s) => [String(s._id), s.shopName]));
    const products = await GroceryProduct.find({ sellerId: { $in: shops.map((s) => s._id) }, isDeleted: false }).select('name description sellerId').lean();
    let changed = 0;
    for (const p of products) {
        const text = DESCRIBE[p.name];
        if (!text || !noDescription(p.description)) continue;
        // The old text is part of the filter, so an edit made meanwhile is never overwritten.
        if (save) changed += (await GroceryProduct.updateOne({ _id: p._id, description: p.description }, { $set: { description: text } })).modifiedCount;
        console.log(`  ${save ? '+' : '?'} ${p.name} (${nameOf.get(String(p.sellerId))})${p.description ? `, was "${p.description}"` : ''}`);
    }
    console.log(save ? `${changed} descriptions added.` : 'Preview only. Add --write to save.');
}

const SHOPS = [
    {
        shopName: 'Vijay Nagar Fresh Mart', ownerName: 'Vijay Nagar Fresh Mart', radius: 8, lnglat: [75.8937, 22.7533],
        address: { line: 'Scheme No. 54, Vijay Nagar', locality: 'Vijay Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' },
        description: 'Cold drinks, lassi and chocolates.',
        items: ['Fanta Orange Soft Drink', 'SPRITE', 'AMUL LASSI', 'dairy milk'],
    },
    {
        shopName: 'Rajwada Kirana Store', ownerName: 'Rajwada Kirana Store', radius: 8, lnglat: [75.8546, 22.7187],
        address: { line: 'Near Rajwada Palace', locality: 'Rajwada', city: 'Indore', state: 'Madhya Pradesh', pincode: '452002' },
        description: 'Besan, salt and kitchen basics for the whole month.',
        items: ['Aashirvaad besan', 'Fortune besan', 'TATA SALT'],
    },
    {
        shopName: 'Palasia Daily Needs', ownerName: 'Palasia Daily Needs', radius: 8, lnglat: [75.8839, 22.7244],
        address: { line: 'AB Road, New Palasia', locality: 'Palasia', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' },
        description: 'Daily needs for home and baby, delivered fast.',
        items: ['AMUL LASSI', 'Rajdhani besan', 'aashirvaad Salt', 'Jr.sr. baby pants'],
    },
    {
        shopName: 'Balotra Fresh Bazaar', ownerName: 'Balotra Fresh Bazaar', radius: 15, lnglat: [72.24, 25.8324],
        address: { line: 'Station Road', locality: 'Balotra', city: 'Balotra', state: 'Rajasthan', pincode: '344022' },
        description: 'Cold drinks, lassi and chocolates.',
        items: ['Fanta Orange Soft Drink', 'SPRITE', 'AMUL LASSI', 'dairy milk'],
    },
    {
        shopName: 'Balotra Kirana Bhandar', ownerName: 'Balotra Kirana Bhandar', radius: 15, lnglat: [72.244, 25.836],
        address: { line: 'Main Bazaar', locality: 'Balotra', city: 'Balotra', state: 'Rajasthan', pincode: '344022' },
        description: 'Besan and salt at fair prices.',
        items: ['Rajdhani besan', 'Fortune besan', 'aashirvaad Salt'],
    },
    {
        shopName: 'Pachpadra General Store', ownerName: 'Pachpadra General Store', radius: 15, lnglat: [72.2747, 25.9262],
        address: { line: 'Sadar Bazaar', locality: 'Pachpadra', city: 'Pachpadra', state: 'Rajasthan', pincode: '344032' },
        description: 'Kitchen basics, chocolates and baby care.',
        items: ['TATA SALT', 'Aashirvaad besan', 'dairy milk', 'Jr.sr. baby pants'],
    },
].map((shop, i) => ({ ...shop, phone: PHONES[i] }));

/** Written on categories this script creates, so --remove never touches ones made in the admin panel. */
const MARK = 'Added by the grocery demo setup';
const slugify = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const money = (n) => Math.round(Number(n) * 100) / 100;
const hostOf = (uri) => (uri.match(/@([^/?]+)/) || uri.match(/\/\/([^/?]+)/) || [])[1] || '?';

/** One source product -> price options in the SwaadExpress shape, or null if it has no usable price. */
function variantsOf(src) {
    // Some source products keep their prices as mrp/sellingPrice, others as price/salePrice.
    const mrpOf = (x) => Number(x.mrp) || Number(x.price) || 0;
    const sellOf = (x) => Number(x.sellingPrice) || Number(x.salePrice) || Number(x.price) || 0;
    const list = (src.variants || []).filter((v) => sellOf(v) > 0 && mrpOf(v) > 0);
    const rows = list.length
        ? list.map((v) => ({ name: v.name === src.name ? src.weight || '' : v.name || src.weight || '', mrp: mrpOf(v), price: sellOf(v), purchaseRate: v.purchaseRate, sku: v.sku, barcode: v.barcode }))
        : sellOf(src) > 0 && mrpOf(src) > 0
            ? [{ name: src.weight || '', mrp: mrpOf(src), price: sellOf(src), purchaseRate: src.purchaseRate, sku: src.sku }]
            : [];
    return rows.length
        ? rows.map((v) => ({
            name: String(v.name || '').trim().replace(/\bpantes\b/i, 'pants'),
            mrp: money(Math.max(v.mrp, v.price)),
            price: money(v.price),
            purchaseRate: money(v.purchaseRate || 0),
            sku: String(v.sku || '').trim(),
            barcode: String(v.barcode || '').trim(),
            stock: 50,
            lowStockAt: 5,
        }))
        : null;
}

async function readSource() {
    const conn = await mongoose.createConnection(SOURCE, { serverSelectionTimeoutMS: 20000 }).asPromise();
    try {
        const names = Object.keys(PLACE);
        const found = await conn.db.collection('products')
            .find({ name: { $in: names }, status: 'active', approvalStatus: 'approved' })
            .toArray();
        const products = new Map();
        for (const p of found) {
            const variants = variantsOf(p);
            const images = [p.mainImage, ...(p.galleryImages || [])].filter((u) => /^https:\/\//.test(String(u || '')));
            if (!variants || !images.length || products.has(p.name)) continue;
            products.set(p.name, { name: RENAME[p.name] || p.name, description: noDescription(p.description) ? DESCRIBE[RENAME[p.name] || p.name] || '' : p.description, brand: p.brand || '', images, variants, gstRate: Number(p.gstRate) || 0 });
        }
        return { products };
    } finally {
        await conn.close();
    }
}

/** Pictures live on another account's Cloudinary; warn about any that do not load. */
async function checkPictures(urls) {
    const broken = [];
    await Promise.all([...new Set(urls)].map(async (url) => {
        try {
            const res = await fetch(url, { method: 'HEAD' });
            if (!res.ok) broken.push(`${res.status} ${url}`);
        } catch {
            broken.push(`unreachable ${url}`);
        }
    }));
    return broken;
}

async function freeSlug(base) {
    for (let n = 0; ; n += 1) {
        const slug = n ? `${base}-${n + 1}` : base;
        if (!(await GroceryCategory.exists({ slug }))) return slug;
    }
}

/** Reuses a category with the same name, level and parent; otherwise adds one. Keyed by TREE slug. */
/** Picture of the first demo product filed under this node or below it (the source categories' own pictures do not match their names). */
function pictureFor(node, products) {
    const under = (slug) => slug === node.slug || TREE.some((n) => n.slug === slug && n.parent && under(n.parent));
    const item = Object.keys(PLACE).find((name) => under(PLACE[name]) && products.get(name));
    return item ? products.get(item).images[0] : '';
}

async function ensureCategories(products) {
    const ids = {};
    for (const node of TREE) {
        const parentId = node.parent ? ids[node.parent]._id : null;
        const name = new RegExp(`^${node.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
        const existing = await GroceryCategory.findOne({ name, type: node.type, parentId });
        if (existing) {
            // Our own demo categories get their picture corrected; anybody else's are left alone.
            const image = pictureFor(node, products);
            if (existing.description === MARK && image && existing.image !== image) {
                existing.image = image;
                await existing.save();
                console.log(`  ~ picture of ${node.name} corrected`);
            }
            ids[node.slug] = existing;
            continue;
        }
        ids[node.slug] = await GroceryCategory.create({
            name: node.name,
            slug: await freeSlug(node.slug),
            type: node.type,
            parentId,
            image: pictureFor(node, products),
            headerColor: node.headerColor || '',
            sortOrder: TREE.indexOf(node),
            description: MARK,
        });
    }
    return ids;
}

/** Walk up from a subcategory to its header and category. */
function placeOf(subSlug, cats) {
    const sub = cats[subSlug];
    const category = Object.values(cats).find((c) => String(c._id) === String(sub.parentId));
    const header = Object.values(cats).find((c) => String(c._id) === String(category.parentId));
    return { headerId: header._id, categoryId: category._id, subcategoryId: sub._id };
}

async function write(source) {
    const cats = await ensureCategories(source.products);
    for (const shop of SHOPS) {
        let seller = await GrocerySeller.findOne({ phone: shop.phone });
        if (seller && seller.shopName !== shop.shopName) {
            console.log(`  skipped ${shop.shopName}: phone ${shop.phone} already belongs to "${seller.shopName}"`);
            continue;
        }
        if (!seller) {
            seller = await GrocerySeller.create({
                ownerName: shop.ownerName,
                shopName: shop.shopName,
                phone: shop.phone,
                password: PASSWORD,
                description: shop.description,
                coverImage: source.products.get(shop.items[0])?.images[0] || '',
                address: shop.address,
                location: { type: 'Point', coordinates: shop.lnglat },
                serviceRadiusKm: shop.radius,
                status: 'approved',
                reviewedAt: new Date(),
                isActive: true,
                isOpen: true,
            });
            console.log(`  + shop ${shop.shopName} (${shop.address.city}) login ${shop.phone}`);
        } else {
            console.log(`  = shop ${shop.shopName} already there`);
        }
        for (const item of shop.items) {
            const src = source.products.get(item);
            if (!src) continue;
            const slug = `${slugify(src.name)}-${slugify(shop.shopName)}`;
            if (await GroceryProduct.exists({ slug })) continue;
            if (src.brand) {
                await GroceryBrand.updateOne({ key: src.brand.toLowerCase() }, { $setOnInsert: { name: src.brand, key: src.brand.toLowerCase() } }, { upsert: true });
            }
            const product = await GroceryProduct.create({
                sellerId: seller._id,
                name: src.name,
                slug,
                description: src.description,
                brand: src.brand,
                images: src.images,
                ...placeOf(PLACE[item], cats),
                variants: src.variants,
                gstRate: src.gstRate,
                approvalStatus: 'approved',
                approvedAt: new Date(),
            });
            await GroceryStockMovement.insertMany(product.variants.map((v) => ({
                sellerId: seller._id,
                productId: product._id,
                variantId: v._id,
                productName: product.name,
                change: v.stock,
                reason: 'manual',
                note: 'Opening stock',
                byName: 'Setup',
            })));
            console.log(`      + ${src.name} ${product.variants.map((v) => `${v.name} ₹${v.price}`).join(', ')}`);
        }
    }
}

async function remove() {
    const sellers = await GrocerySeller.find({ phone: { $in: SHOPS.map((s) => s.phone) }, shopName: { $in: SHOPS.map((s) => s.shopName) } });
    const ids = sellers.map((s) => s._id);
    const products = await GroceryProduct.deleteMany({ sellerId: { $in: ids } });
    await GroceryStockMovement.deleteMany({ sellerId: { $in: ids } });
    await GrocerySeller.deleteMany({ _id: { $in: ids } });
    // Categories this script made (also by an earlier version of it) go only if nothing else uses them.
    // Repeat so a category goes once its emptied subcategories are gone.
    let categories = 0;
    for (let removed = -1; removed !== 0;) {
        removed = 0;
        for (const cat of await GroceryCategory.find({ description: MARK })) {
            const used = await GroceryProduct.exists({ $or: [{ headerId: cat._id }, { categoryId: cat._id }, { subcategoryId: cat._id }] });
            const hasChildren = await GroceryCategory.exists({ parentId: cat._id });
            if (!used && !hasChildren) {
                await cat.deleteOne();
                removed += 1;
            }
        }
        categories += removed;
    }
    console.log(`Removed ${sellers.length} shops, ${products.deletedCount} products, ${categories} unused categories.`);
}

async function main() {
    if (!TARGET) throw new Error('Set TARGET_MONGO_URI to the database the shops go into.');
    if (!['remove', 'describe'].includes(MODE) && !SOURCE) throw new Error('Set SOURCE_MONGO_URI to the database the products are read from.');
    if (MODE === 'write' && PASSWORD.length < 8) throw new Error('Set SELLER_PASSWORD (8 characters or more) for the shop logins.');
    if (new Set(PHONES).size !== 6 || PHONES.some((p) => p.length !== 10)) throw new Error('SELLER_PHONES needs 6 different 10-digit numbers.');

    console.log(`Mode: ${MODE}. Target database host: ${hostOf(TARGET)}`);
    await mongoose.connect(TARGET, { serverSelectionTimeoutMS: 20000 });
    try {
        if (MODE === 'remove') return await remove();
        if (MODE === 'describe') return await describe(args.has('--write'));

        const source = await readSource();
        const missing = Object.keys(PLACE).filter((n) => !source.products.has(n));
        if (missing.length) console.log(`Not found with a price and picture in the source, will be skipped: ${missing.join(', ')}`);
        const broken = await checkPictures([...source.products.values()].flatMap((p) => p.images));
        if (broken.length) console.log(`Pictures that do not load:\n  ${broken.join('\n  ')}`);

        if (MODE === 'preview') {
            for (const shop of SHOPS) {
                console.log(`${shop.shopName}, ${shop.address.locality}, ${shop.address.city} (radius ${shop.radius} km, login ${shop.phone})`);
                for (const item of shop.items) {
                    const p = source.products.get(item);
                    console.log(p ? `    ${p.name}: ${p.variants.map((v) => `${v.name || 'one size'} ₹${v.price} (MRP ₹${v.mrp})`).join(', ')}` : `    ${item}: not available`);
                }
            }
            console.log('\nPreview only. Run again with --write to add these.');
            return;
        }
        await write(source);
        console.log('Done.');
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
});
