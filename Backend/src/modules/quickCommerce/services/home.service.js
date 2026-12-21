import { GroceryBrand, GroceryCategory, GroceryProduct } from '../models/catalog.model.js';
import { GroceryCampaign, GroceryCampaignEntry, GroceryHomeSection } from '../models/marketing.model.js';
import { GroceryOrder } from '../models/order.model.js';
import { GrocerySettings } from '../models/settings.model.js';
import { ORDER_STATUS } from '../constants.js';
import { isId, oid } from '../utils/http.js';
import { SORTS, VISIBLE, productsByIds, sellerCard, servingSellers, toViews } from './catalog.service.js';
import { openCoupons } from './pricing.service.js';
import { getSettings } from './settings.service.js';

const HOME_TILE = 'name slug image icon type parentId';
const CARD_COLOURS = ['#F7E7C6', '#FADCD1', '#D5EDE0', '#D8E8F8', '#EEDBF2', '#D4EFF2'];

/* ---------- the first home page ---------- */

/** A home page made from the shop's own categories. Every part is a normal section the admin can change. */
async function starterSections() {
    const rows = await GroceryCategory.find({ isActive: true, type: { $in: ['category', 'subcategory'] } }).sort({ sortOrder: 1, name: 1 }).lean();
    const top = rows.filter((c) => c.type === 'category');
    const pictured = top.filter((c) => c.image).slice(0, CARD_COLOURS.length);
    const inside = (id) => rows.filter((c) => String(c.parentId) === String(id)).slice(0, 3).map((c) => c.name).join(', ');
    return [
        ...(pictured.length ? [{
            type: 'hero',
            banners: pictured.map((c, i) => ({
                style: 'card', image: c.image, title: c.name, subtitle: inside(c._id), buttonText: 'Shop now',
                backgroundColor: CARD_COLOURS[i], linkType: 'category', linkValue: String(c._id),
            })),
        }] : []),
        { type: 'categories', title: 'Shop by category', layout: 'row' }, // none chosen = all
        { type: 'campaign' },
        { type: 'coupons', title: 'Offers for you' },
        { type: 'again', title: 'Buy again' },
        { type: 'products', title: 'Best deals', sort: 'discount' },
        { type: 'brands', title: 'Shop by brand' },
        { type: 'sellers', title: 'Shops near you' },
        { type: 'products', title: 'Popular near you', layout: 'grid', limit: 20 },
    ].map((section, order) => ({ ...section, order }));
}

/**
 * Saves the first home page, once, as soon as there are categories to show. After that the page
 * belongs to the admin: deleting every section keeps it empty until `again` is asked for.
 */
export async function ensureStarterHome({ again = false } = {}) {
    if (await GroceryHomeSection.exists({ headerId: null })) return false;
    if (!(await GroceryCategory.exists({ type: 'category', isActive: true }))) return false;
    await getSettings();
    if (!again) {
        // Two first visits at once: only the one that sets the mark writes the sections.
        const mine = await GrocerySettings.updateOne({ key: 'grocery', homeCreated: { $ne: true } }, { $set: { homeCreated: true } });
        if (!mine.modifiedCount) return false;
    }
    await GroceryHomeSection.insertMany(await starterSections());
    return true;
}

/* ---------- what each kind of section shows ---------- */

const running = (row, now) => (!row.startsAt || row.startsAt <= now) && (!row.endsAt || row.endsAt > now);
const inOrder = (rows, ids) => {
    const place = new Map(ids.map((id, i) => [String(id), i]));
    return rows.sort((a, b) => place.get(String(a._id)) - place.get(String(b._id)));
};

async function categoriesOf(section) {
    if (section.categoryIds.length) {
        return inOrder(await GroceryCategory.find({ _id: { $in: section.categoryIds }, isActive: true }).select(HOME_TILE).lean(), section.categoryIds);
    }
    return GroceryCategory.find({ type: 'category', isActive: true, ...(section.headerId ? { parentId: section.headerId } : {}) })
        .sort({ sortOrder: 1, name: 1 }).select(HOME_TILE).lean();
}

/** Running sales with the products of shops that deliver here. */
async function campaignsOf(section, sellers) {
    const now = new Date();
    const campaigns = await GroceryCampaign.find({
        status: 'published', startsAt: { $lte: now }, endsAt: { $gt: now }, ...(section.campaignId ? { _id: section.campaignId } : {}),
    }).sort({ endsAt: 1 }).limit(5).lean();
    const filled = await Promise.all(campaigns.map(async (c) => {
        const entries = await GroceryCampaignEntry.find({ campaignId: c._id, status: 'joined' }).select('productIds').lean();
        const products = await GroceryProduct.find({
            ...VISIBLE, _id: { $in: entries.flatMap((e) => e.productIds) }, sellerId: { $in: sellers.map((s) => s._id) }, totalStock: { $gte: 1 },
        }).sort(SORTS.popular).limit(section.limit).lean();
        return {
            _id: c._id, name: c.name, description: c.description, bannerImage: c.bannerImage, discountType: c.discountType,
            discountValue: c.discountValue, maxDiscount: c.maxDiscount, endsAt: c.endsAt, products: await toViews(products, sellers),
        };
    }));
    return filled.filter((c) => c.products.length);
}

/** Brands that have something to sell here. A brand without a logo borrows a product picture. */
async function brandsOf(section, sellers) {
    const [known, stocked] = await Promise.all([
        GroceryBrand.find({ isActive: true, ...(section.brandIds.length ? { _id: { $in: section.brandIds } } : {}) }).select('name key logo').lean(),
        GroceryProduct.aggregate([
            { $match: { ...VISIBLE, sellerId: { $in: sellers.map((s) => s._id) }, totalStock: { $gte: 1 }, brand: { $nin: ['', null] }, ...(section.headerId ? { headerId: section.headerId } : {}) } },
            { $sort: { soldCount: -1, _id: 1 } },
            { $group: { _id: { $toLower: '$brand' }, sold: { $sum: '$soldCount' }, image: { $first: { $arrayElemAt: ['$images', 0] } } } },
        ]),
    ]);
    const stock = new Map(stocked.map((row) => [row._id, row]));
    const here = known.filter((b) => stock.has(b.key));
    if (section.brandIds.length) inOrder(here, section.brandIds);
    else here.sort((a, b) => stock.get(b.key).sold - stock.get(a.key).sold || a.name.localeCompare(b.name));
    return here.slice(0, section.limit).map((b) => ({ _id: b._id, name: b.name, logo: b.logo, image: b.logo || stock.get(b.key).image || '' }));
}

async function productsOf(section, sellers, location) {
    // Picked products first; otherwise the rule (categories, shops, sort order) fills the row.
    if (section.productIds.length) {
        const picked = await productsByIds(section.productIds, location);
        const allowed = new Set(sellers.map((s) => String(s._id)));
        return { products: picked.filter((p) => allowed.has(String(p.seller?._id))).slice(0, section.limit) };
    }
    let sellerIds = sellers.map((s) => s._id);
    if (section.sellerIds.length) {
        const chosen = new Set(section.sellerIds.map(String));
        sellerIds = sellerIds.filter((id) => chosen.has(String(id)));
    }
    const filter = { ...VISIBLE, sellerId: { $in: sellerIds }, totalStock: { $gte: 1 } };
    if (section.categoryIds.length) {
        filter.$or = ['headerId', 'categoryId', 'subcategoryId'].map((level) => ({ [level]: { $in: section.categoryIds } }));
    } else if (section.headerId) filter.headerId = section.headerId;
    if (section.sort === 'discount') filter.discountPercent = { $gte: 1 };
    const products = await GroceryProduct.find(filter).sort(SORTS[section.sort]).limit(section.limit).lean();

    // Where "See all" leads. A list page filters by one category and one shop at most.
    let more = null;
    if (section.categoryIds.length <= 1 && section.sellerIds.length <= 1) {
        const category = section.categoryIds.length ? await GroceryCategory.findById(section.categoryIds[0]).select('type').lean() : null;
        more = {
            title: section.title, sort: section.sort === 'popular' ? '' : section.sort, sellerId: section.sellerIds[0] || '',
            ...(category ? { [`${category.type}Id`]: category._id } : section.headerId ? { headerId: section.headerId } : {}),
        };
    }
    return { products: await toViews(products, sellers), more };
}

/* ---------- the page ---------- */

export async function homePage(headerId, location, sellerId = '') {
    const tab = headerId ? oid(headerId) : null;
    const load = (id) => GroceryHomeSection.find({ headerId: id, isActive: true }).sort({ order: 1, createdAt: 1 }).limit(30).lean();
    if (!tab) await ensureStarterHome();
    const [sellers, own, headers] = await Promise.all([
        servingSellers(location),
        load(tab),
        GroceryCategory.find({ type: 'header', isActive: true }).sort({ sortOrder: 1, name: 1 }).select('name slug image icon headerColor headerTextColor').lean(),
    ]);
    // When the customer has an active cart store, scope product/deal/brand sections to that store
    // while still keeping the "Shops near you" row intact so they can browse or switch stores.
    const scopedId = sellerId && isId(sellerId) ? String(sellerId) : '';
    const scopedSellers = scopedId ? sellers.filter((s) => String(s._id) === scopedId) : sellers;
    const productSellers = scopedSellers.length ? scopedSellers : sellers;
    const activeScopedId = scopedSellers.length ? scopedId : '';
    // A tab the admin has not arranged shows the automatic parts of the home page for that tab only.
    const sections = own.length || !tab ? own : (await load(null))
        .filter((s) => ['categories', 'products', 'brands'].includes(s.type) && !s.categoryIds.length && !s.productIds.length && !s.sellerIds.length && !s.brandIds.length)
        .map((s) => ({ ...s, headerId: tab }));

    const now = new Date();
    const content = {
        hero: async (s) => ({ banners: s.banners.filter((b) => b.isActive && running(b, now)), autoplaySeconds: s.autoplaySeconds }),
        banners: async (s) => ({ banners: s.banners.filter((b) => b.isActive && running(b, now)), autoplaySeconds: s.autoplaySeconds }),
        notice: async (s) => ({ messages: s.messages }),
        categories: async (s) => ({ categories: await categoriesOf(s) }),
        coupons: async (s) => ({ coupons: (await openCoupons()).slice(0, s.limit) }),
        campaign: async (s) => ({ campaigns: await campaignsOf(s, productSellers) }),
        brands: async (s) => ({ brands: await brandsOf(s, productSellers) }),
        sellers: async (s) => {
            const chosen = new Set(s.sellerIds.map(String));
            return { sellers: (chosen.size ? sellers.filter((x) => chosen.has(String(x._id))) : sellers).slice(0, s.limit).map(sellerCard) };
        },
        again: async () => ({}), // personal: the app asks for it when the customer is signed in
        products: (s) => productsOf(activeScopedId && !s.sellerIds.length ? { ...s, sellerIds: [oid(activeScopedId)] } : s, productSellers, location),
        offer: (s) => productsOf(activeScopedId && !s.sellerIds.length ? { ...s, sellerIds: [oid(activeScopedId)] } : s, productSellers, location),
    };
    const filled = await Promise.all(sections.map(async (s) => ({
        _id: s._id, type: s.type, title: s.title, subtitle: s.subtitle, image: s.image, backgroundColor: s.backgroundColor, layout: s.layout, columns: s.columns, limit: s.limit,
        ...(await content[s.type](s)),
    })));
    const LISTS = ['banners', 'messages', 'categories', 'coupons', 'campaigns', 'brands', 'sellers', 'products'];
    const hasContent = (s) => s.type === 'again' || LISTS.some((key) => s[key]?.length) || Boolean(s.image);
    return { serviceable: sellers.length > 0, sellerCount: sellers.length, headers, sections: filled.filter(hasContent) };
}

/** What this customer has bought before, most often first, if it can be delivered now. */
export async function buyAgain(userId, location, sellerId = '') {
    const filter = { userId, status: ORDER_STATUS.DELIVERED, ...(sellerId && isId(sellerId) ? { sellerId: oid(sellerId) } : {}) };
    const orders = await GroceryOrder.find(filter).sort({ createdAt: -1 }).limit(30).select('items.productId').lean();
    const times = new Map();
    for (const id of orders.flatMap((o) => o.items.map((i) => String(i.productId)))) times.set(id, (times.get(id) || 0) + 1);
    const ids = [...times].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([id]) => oid(id));
    return ids.length ? (await productsByIds(ids, location)).filter((p) => p.inStock && (!sellerId || !isId(sellerId) || String(p.seller?._id) === String(sellerId))).slice(0, 20) : [];
}

/** Words that take turns in the search box: the admin's own, or else category names. */
export async function searchHints(settings) {
    if (settings.searchHints?.length) return settings.searchHints;
    return (await GroceryCategory.find({ type: { $in: ['category', 'subcategory'] }, isActive: true }).sort({ type: -1, sortOrder: 1, name: 1 }).select('name').limit(8).lean()).map((c) => c.name);
}
