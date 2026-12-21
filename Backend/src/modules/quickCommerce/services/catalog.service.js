import { GroceryCategory, GroceryBrand, GroceryProduct } from '../models/catalog.model.js';
import { GrocerySeller } from '../models/seller.model.js';
import { GroceryCampaign, GroceryCampaignEntry } from '../models/marketing.model.js';
import { GroceryReview } from '../models/customer.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { percentOf, round2, subMoney, gtMoney, ltMoney } from '../../../utils/money.js';
import { isSellerOpen } from '../utils/time.js';
import { idList, isId, listPage, must, oid, paging, searchRegex, slugify } from '../utils/http.js';
import { correctWords, searchWords, wordRegex } from '../utils/search.js';

/* ---------- who can deliver here ---------- */

export function readLocation(req) {
    const lat = Number(req.query.lat ?? req.headers['x-user-lat'] ?? NaN);
    const lng = Number(req.query.lng ?? req.headers['x-user-lng'] ?? NaN);
    const valid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return valid ? { lat, lng } : null;
}

const SELLER_CARD = {
    shopName: 1, logo: 1, coverImage: 1, description: 1, ratingAverage: 1, ratingCount: 1, location: 1,
    'address.locality': 1, 'address.city': 1, serviceRadiusKm: 1, isOpen: 1, useHours: 1, hours: 1, holiday: 1,
};
const MAX_RADIUS_KM = 100;

/**
 * Open shops whose service radius covers the customer, nearest first. Without a location every
 * open shop is returned, so people can browse before they share it; checkout always needs one.
 */
export async function servingSellers(location) {
    const usable = { status: 'approved', isActive: true, isOpen: true };
    const sellers = location
        ? await GrocerySeller.aggregate([
            {
                $geoNear: {
                    near: { type: 'Point', coordinates: [location.lng, location.lat] },
                    distanceField: 'distanceMeters',
                    maxDistance: MAX_RADIUS_KM * 1000,
                    query: usable,
                    spherical: true,
                },
            },
            { $match: { $expr: { $lte: ['$distanceMeters', { $multiply: ['$serviceRadiusKm', 1000] }] } } },
            { $project: { ...SELLER_CARD, distanceMeters: 1 } },
        ])
        : await GrocerySeller.find(usable).select(SELLER_CARD).limit(500).lean();
    return sellers.filter((seller) => isSellerOpen(seller));
}

export const sellerCard = (seller) => ({
    _id: seller._id,
    shopName: seller.shopName,
    logo: seller.logo,
    coverImage: seller.coverImage,
    description: seller.description,
    ratingAverage: seller.ratingAverage,
    ratingCount: seller.ratingCount,
    locality: seller.address?.locality || '',
    city: seller.address?.city || '',
    distanceKm: seller.distanceMeters === undefined ? null : Math.round(seller.distanceMeters / 100) / 10,
    isOpen: isSellerOpen(seller),
});

/* ---------- campaign prices ---------- */

const discountOff = (price, campaign) => {
    let off = campaign.discountType === 'percent' ? percentOf(price, campaign.discountValue) : round2(campaign.discountValue);
    if (campaign.maxDiscount > 0 && gtMoney(off, campaign.maxDiscount)) off = campaign.maxDiscount;
    return gtMoney(off, price) ? price : off;
};

/** Map of product id to the running campaigns its seller has put it in. */
export async function campaignsFor(productIds, now = new Date()) {
    const byProduct = new Map();
    if (!productIds.length) return byProduct;
    const entries = await GroceryCampaignEntry.find({ status: 'joined', productIds: { $in: productIds } }).lean();
    if (!entries.length) return byProduct;
    const campaigns = await GroceryCampaign.find({
        _id: { $in: entries.map((e) => e.campaignId) }, status: 'published', startsAt: { $lte: now }, endsAt: { $gt: now },
    }).lean();
    const live = new Map(campaigns.map((c) => [String(c._id), c]));
    for (const entry of entries) {
        const campaign = live.get(String(entry.campaignId));
        if (!campaign) continue;
        for (const id of entry.productIds) {
            const key = String(id);
            byProduct.set(key, [...(byProduct.get(key) || []), campaign]);
        }
    }
    return byProduct;
}

/** Best price across the running campaigns. */
export function salePrice(price, campaigns = []) {
    let best = { price, campaign: null };
    for (const campaign of campaigns) {
        const reduced = subMoney(price, discountOff(price, campaign));
        if (ltMoney(reduced, best.price)) best = { price: reduced, campaign };
    }
    return best;
}

/* ---------- products as customers see them ---------- */

/** First line of the description, cut at a word, for product cards. */
export function summaryOf(description, max = 110) {
    const line = String(description || '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
    return line.length <= max ? line : `${line.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

/** Leaves out purchase rates, wholesale prices and the exact stock count. */
function productView(product, campaigns, seller, { full = false } = {}) {
    const variants = product.variants.map((variant) => {
        const { price, campaign } = salePrice(variant.price, campaigns);
        return {
            _id: variant._id,
            name: variant.name,
            mrp: variant.mrp,
            price,
            campaignId: campaign?._id || null,
            discountPercent: variant.mrp > price ? Math.round(((variant.mrp - price) / variant.mrp) * 100) : 0,
            maxQuantity: Math.max(0, Math.min(Math.floor(variant.stock), product.maxPerOrder)),
            inStock: variant.stock >= 1,
        };
    });
    const view = {
        _id: product._id,
        name: product.name,
        slug: product.slug,
        brand: product.brand,
        summary: summaryOf(product.description),
        image: product.images[0] || '',
        headerId: product.headerId,
        categoryId: product.categoryId,
        subcategoryId: product.subcategoryId,
        variants,
        inStock: variants.some((v) => v.inStock),
        ratingAverage: product.ratingAverage,
        ratingCount: product.ratingCount,
        seller: seller ? { _id: seller._id, shopName: seller.shopName } : { _id: product.sellerId },
    };
    if (!full) return view;
    return {
        ...view,
        images: product.images,
        description: product.description,
        tags: product.tags,
        isReturnable: product.isReturnable,
        ...(product.showDates ? { manufacturedAt: product.manufacturedAt, expiresAt: product.expiresAt } : {}),
    };
}

export const VISIBLE = { isActive: true, isDeleted: false, approvalStatus: 'approved' };

export async function toViews(products, sellers) {
    const campaigns = await campaignsFor(products.map((p) => p._id));
    const byId = new Map(sellers.map((s) => [String(s._id), s]));
    return products.map((p) => productView(p, campaigns.get(String(p._id)), byId.get(String(p.sellerId))));
}

export const SORTS = {
    popular: { soldCount: -1 },
    newest: { createdAt: -1 },
    price_low: { minPrice: 1 },
    price_high: { minPrice: -1 },
    discount: { discountPercent: -1 },
    rating: { ratingAverage: -1, ratingCount: -1 },
};

export async function listProducts(query, location) {
    const sellers = await servingSellers(location);
    let sellerIds = sellers.map((s) => s._id);
    if (query.sellerId) sellerIds = sellerIds.filter((id) => String(id) === String(query.sellerId));
    const filter = { ...VISIBLE, sellerId: { $in: sellerIds } };

    for (const level of ['headerId', 'categoryId', 'subcategoryId']) {
        if (query[level]) filter[level] = oid(query[level]);
    }
    if (query.ids) filter._id = { $in: idList(query.ids) };
    if (query.campaignId) {
        const entries = await GroceryCampaignEntry.find({ campaignId: oid(query.campaignId), status: 'joined' }).select('productIds').lean();
        filter._id = { $in: entries.flatMap((e) => e.productIds) };
    }
    if (query.brand) filter.brand = new RegExp(`^${searchRegex(query.brand).source}$`, 'i');
    if (query.inStock === 'true') filter.totalStock = { $gte: 1 };
    const minPrice = Number(query.minPrice);
    const maxPrice = Number(query.maxPrice);
    if (minPrice > 0) filter.minPrice = { $gte: minPrice };
    if (maxPrice > 0) filter.minPrice = { ...filter.minPrice, $lte: maxPrice };
    const search = String(query.q || '').trim() ? await searchFilter(query.q, filter) : null;
    if (search) filter.$and = search.and;

    const page = await listPage(GroceryProduct, filter, query, { sort: SORTS[query.sort] || SORTS.popular, max: 60 });
    return { ...page, ...(search?.note ? { note: search.note } : {}), items: await toViews(page.items, sellers) };
}

/**
 * Every typed word has to match, so "amul lassi" finds lassi by Amul. The narrowest way that finds
 * something wins: the product and its subcategory, then its category, then the tab and the
 * description, and last the nearest spelling. `note` tells the customer when it was not exact.
 */
async function searchFilter(q, base) {
    const words = searchWords(q);
    if (!words.length) return { and: [{ _id: null }] };
    const categories = await GroceryCategory.find({ isActive: true }).select('name type').lean();
    const build = (list, wide) => list.map((word) => {
        const regex = wordRegex(word);
        const ids = (type) => categories.filter((c) => c.type === type && regex.test(c.name)).map((c) => c._id);
        return { $or: [
            { name: regex }, { brand: regex }, { tags: regex }, { subcategoryId: { $in: ids('subcategory') } },
            ...(wide > 0 ? [{ categoryId: { $in: ids('category') } }] : []),
            ...(wide > 1 ? [{ headerId: { $in: ids('header') } }, { description: regex }] : []),
        ] };
    });
    const narrowest = async (list) => {
        for (const wide of [0, 1, 2]) {
            const and = build(list, wide);
            if (await GroceryProduct.exists({ ...base, $and: and })) return { and, wide };
        }
        return null;
    };

    const found = await narrowest(words);
    if (found) {
        const from = found.wide === 1 ? categories.filter((c) => c.type === 'category' && words.some((w) => wordRegex(w).test(c.name))).map((c) => c.name) : [];
        return { and: found.and, note: from.length ? `Showing items from ${from.slice(0, 2).join(' and ')}` : '' };
    }
    const products = await GroceryProduct.find(base).select('name brand tags').limit(3000).lean();
    const fixed = correctWords(words, [...categories.map((c) => c.name), ...products.flatMap((p) => [p.name, p.brand, ...(p.tags || [])])]);
    const near = fixed && await narrowest(fixed);
    return near ? { and: near.and, note: `Showing results for "${fixed.join(' ')}"` } : { and: build(words, 0) };
}

export async function productDetail(idOrSlug, location) {
    const key = isId(idOrSlug) ? { _id: idOrSlug } : { slug: String(idOrSlug).toLowerCase() };
    const product = must(await GroceryProduct.findOne({ ...key, ...VISIBLE }).lean(), 'Product');
    const seller = must(await GrocerySeller.findOne({ _id: product.sellerId, status: 'approved', isActive: true }).select(SELLER_CARD).lean(), 'Product');
    const sellers = await servingSellers(location);
    // "You may also like" must only show products from the same store.
    const sameCategory = await GroceryProduct.find({
        ...VISIBLE, categoryId: product.categoryId, _id: { $ne: product._id }, sellerId: product.sellerId, totalStock: { $gte: 1 },
    }).sort({ soldCount: -1 }).limit(12).lean();
    const similar = sameCategory.length >= 12
        ? sameCategory
        : [
            ...sameCategory,
            ...await GroceryProduct.find({
                ...VISIBLE,
                _id: { $nin: [product._id, ...sameCategory.map((p) => p._id)] },
                sellerId: product.sellerId,
                totalStock: { $gte: 1 },
            }).sort({ soldCount: -1 }).limit(12 - sameCategory.length).lean(),
        ];
    const campaigns = await campaignsFor([product._id]);
    const serving = sellers.find((s) => String(s._id) === String(seller._id));
    return {
        product: { ...productView(product, campaigns.get(String(product._id)), seller, { full: true }), deliverable: Boolean(serving) },
        seller: sellerCard(serving || seller),
        similar: await toViews(similar, [serving || seller]),
        reviews: await productReviews(product._id, { limit: 5 }),
    };
}

export async function productReviews(productId, query) {
    const page = await listPage(GroceryReview, { productId: oid(productId), status: 'approved' }, query, {
        populate: { path: 'userId', select: 'name' }, max: 50, size: 10,
    });
    return {
        ...page,
        items: page.items.map((r) => ({
            _id: r._id, rating: r.rating, comment: r.comment, images: r.images, createdAt: r.createdAt,
            userName: String(r.userId?.name || 'Customer').split(' ')[0],
        })),
    };
}

/** Products by id for wishlist rows and home rows, in the order of the ids. */
export async function productsByIds(ids, location, { onlyServing = true } = {}) {
    const sellers = await servingSellers(location);
    const filter = { ...VISIBLE, _id: { $in: ids } };
    if (onlyServing) filter.sellerId = { $in: sellers.map((s) => s._id) };
    const views = await toViews(await GroceryProduct.find(filter).lean(), sellers);
    const order = new Map(ids.map((id, index) => [String(id), index]));
    return views.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
}

/* ---------- categories ---------- */

export async function categoryTree({ activeOnly = true } = {}) {
    const rows = await GroceryCategory.find(activeOnly ? { isActive: true } : {}).sort({ sortOrder: 1, name: 1 }).lean();
    const childrenOf = new Map();
    for (const row of rows) {
        const key = String(row.parentId || '');
        childrenOf.set(key, [...(childrenOf.get(key) || []), row]);
    }
    const build = (row) => ({
        _id: row._id, name: row.name, slug: row.slug, type: row.type, parentId: row.parentId, image: row.image, icon: row.icon,
        headerColor: row.headerColor, headerTextColor: row.headerTextColor, sortOrder: row.sortOrder,
        ...(activeOnly ? {} : {
            description: row.description, isActive: row.isActive, commissionType: row.commissionType,
            commissionValue: row.commissionValue, handlingFeeType: row.handlingFeeType, handlingFeeValue: row.handlingFeeValue,
        }),
        children: (childrenOf.get(String(row._id)) || []).map(build),
    });
    return (childrenOf.get('') || []).filter((row) => row.type === 'header').map(build);
}

const PARENT_TYPE = { category: 'header', subcategory: 'category' };

export async function saveCategory(id, data) {
    const doc = id ? must(await GroceryCategory.findById(id), 'Category') : new GroceryCategory();
    if (id && data.type && data.type !== doc.type) throw new ValidationError('The category level cannot be changed');
    doc.set(data);
    if (doc.type === 'header') doc.parentId = null;
    else {
        const parent = doc.parentId && (await GroceryCategory.findById(doc.parentId).lean());
        if (parent?.type !== PARENT_TYPE[doc.type]) throw new ValidationError(`Choose a ${PARENT_TYPE[doc.type]} this belongs to`);
    }
    if (doc.commissionType === 'percent' && doc.commissionValue > 100) throw new ValidationError('Commission cannot be more than 100%');
    if (doc.handlingFeeType === 'percent' && doc.handlingFeeValue > 100) throw new ValidationError('Handling fee cannot be more than 100%');
    if (doc.isNew) doc.slug = await freeSlug(GroceryCategory, doc.name);
    const moved = !doc.isNew && doc.type === 'category' && doc.isModified('parentId');
    await doc.save();
    // Products store their top level too, so moving a category has to move them.
    if (moved) await GroceryProduct.updateMany({ categoryId: doc._id }, { $set: { headerId: doc.parentId } });
    return doc.toObject();
}

export async function deleteCategory(id) {
    const category = must(await GroceryCategory.findById(id), 'Category');
    if (await GroceryCategory.exists({ parentId: category._id })) throw new ValidationError('Delete or move the categories inside this one first');
    const used = await GroceryProduct.exists({ isDeleted: false, $or: [{ headerId: category._id }, { categoryId: category._id }, { subcategoryId: category._id }] });
    if (used) throw new ValidationError('Products still use this category. Move them first, or switch the category off');
    await category.deleteOne();
    return { deleted: true };
}

export async function freeSlug(Model, name) {
    const base = slugify(name);
    if (!(await Model.exists({ slug: base }))) return base;
    return `${base}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** Category rows keyed by id, used to work out commission and handling fees. */
export async function categoryMap() {
    const rows = await GroceryCategory.find().select('type parentId name commissionType commissionValue handlingFeeType handlingFeeValue').lean();
    return new Map(rows.map((row) => [String(row._id), row]));
}

/** The most specific level that sets its own commission wins. */
export function commissionFor(product, quantity, lineTotal, categories) {
    for (const id of [product.subcategoryId, product.categoryId, product.headerId]) {
        const category = id && categories.get(String(id));
        if (!category || category.commissionType === 'inherit') continue;
        const amount = category.commissionType === 'percent'
            ? percentOf(lineTotal, category.commissionValue)
            : round2(category.commissionValue * quantity);
        return gtMoney(amount, lineTotal) ? lineTotal : amount;
    }
    return 0;
}

/* ---------- brands ---------- */

/** Keeps the brand list in step with what sellers type. Returns the stored spelling. */
export async function ensureBrand(name, sellerId = null) {
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!clean) return '';
    const brand = await GroceryBrand.findOneAndUpdate(
        { key: clean.toLowerCase() },
        { $setOnInsert: { name: clean, key: clean.toLowerCase(), createdBySeller: sellerId } },
        { upsert: true, new: true },
    ).lean();
    return brand.name;
}

/* ---------- search suggestions ---------- */

export async function searchSuggestions(q, location, sellerId = '') {
    const text = String(q || '').trim();
    if (text.length < 2) return { products: [], categories: [], brands: [] };
    const words = searchWords(text);
    if (!words.length) return { products: [], categories: [], brands: [] };
    const named = { isActive: true, $and: words.map((word) => ({ name: wordRegex(word) })) };
    const [products, categories, brands] = await Promise.all([
        listProducts({ q: text, limit: 8, ...(sellerId && isId(sellerId) ? { sellerId } : {}) }, location),
        GroceryCategory.find(named).select('name slug type image parentId').limit(5).lean(),
        GroceryBrand.find(named).select('name logo').limit(5).lean(),
    ]);
    return { products: products.items, categories, brands };
}

export async function listServingSellers(location, query) {
    const { page, limit, skip } = paging(query, { max: 50 });
    const regex = query.q ? searchRegex(query.q) : null;
    const all = (await servingSellers(location)).filter((s) => !regex || regex.test(s.shopName));
    return { items: all.slice(skip, skip + limit).map(sellerCard), total: all.length, page, limit, totalPages: Math.ceil(all.length / limit) };
}
