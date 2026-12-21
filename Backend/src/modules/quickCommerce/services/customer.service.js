import { GroceryCart, GroceryNotification, GroceryReview, GroceryTicket, GroceryWishlist } from '../models/customer.model.js';
import { GroceryProduct } from '../models/catalog.model.js';
import { GrocerySeller } from '../models/seller.model.js';
import { GroceryOrder } from '../models/order.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { ORDER_STATUS } from '../constants.js';
import { ConflictError, listPage, must, oid } from '../utils/http.js';
import { buildQuote, quoteView } from './pricing.service.js';
import { productsByIds } from './catalog.service.js';
import { notify, notifyAdmins } from './notify.service.js';

/* ---------- cart ---------- */

const MAX_CART_ROWS = 60;

export class DifferentStoreError extends Error {
    constructor({ currentStoreId, currentStoreName, productStoreId, productStoreName }) {
        const label = currentStoreName || 'another store';
        super(`Your cart already contains items from ${label}. You can only order products from one store at a time.`);
        this.name = 'DifferentStoreError';
        this.statusCode = 409;
        this.code = 'DIFFERENT_STORE';
        this.exposeCode = true;
        this.details = {
            currentStoreId: currentStoreId ? String(currentStoreId) : null,
            currentStoreName: label,
            productStoreId: productStoreId ? String(productStoreId) : null,
            productStoreName: productStoreName || '',
        };
    }
}

/** Resolves the store owning the cart; safely derives it from items for legacy carts without storeId. */
async function resolveCartStore(cart) {
    if (!cart?.items?.length) return null;
    let storeId = cart.storeId || null;
    if (!storeId) {
        const productIds = cart.items.map((i) => i.productId);
        const products = await GroceryProduct.find({ _id: { $in: productIds } }).select('sellerId').lean();
        const sellerByProduct = new Map(products.map((p) => [String(p._id), p.sellerId]));
        for (const item of cart.items) {
            const sid = sellerByProduct.get(String(item.productId));
            if (sid) {
                storeId = sid;
                break;
            }
        }
    }
    if (!storeId) return null;
    const seller = await GrocerySeller.findById(storeId).select('shopName').lean();
    return { storeId, shopName: seller?.shopName || '' };
}

/** Returns the active store id locking this user's grocery cart, or null if empty. */
export async function activeCartStoreId(userId) {
    const cart = await GroceryCart.findOne({ userId }).select('storeId items.productId').lean();
    const resolved = await resolveCartStore(cart);
    return resolved?.storeId || null;
}

export async function cartView(userId, options = {}) {
    const cart = await GroceryCart.findOne({ userId }).lean();
    return quoteView(await buildQuote({ userId, items: cart?.items || [], ...options }));
}

/** Sets a quantity; 0 removes the row. Enforces one store per grocery cart atomically. */
export async function setCartItem(userId, { productId, variantId, quantity }) {
    let product = null;
    if (quantity > 0) {
        product = await GroceryProduct.findOne({ _id: productId, 'variants._id': variantId, isDeleted: false, isActive: true, approvalStatus: 'approved' }).select('variants maxPerOrder name sellerId').lean();
        if (!product) throw new ValidationError('This product is no longer available');
        if (quantity > product.maxPerOrder) throw new ValidationError(`You can order up to ${product.maxPerOrder}`);
        const { stock } = product.variants.find((v) => String(v._id) === String(variantId));
        if (stock < quantity) throw new ValidationError(stock < 1 ? `${product.name} is out of stock` : `Only ${Math.floor(stock)} left`);

        const existingCart = await GroceryCart.findOne({ userId: oid(userId) }).select('storeId items.productId').lean();
        const existingStore = await resolveCartStore(existingCart);
        if (existingStore) {
            if (!existingCart.storeId) {
                await GroceryCart.updateOne({ _id: existingCart._id, storeId: null }, { $set: { storeId: existingStore.storeId } });
            }
            if (String(existingStore.storeId) !== String(product.sellerId)) {
                const productSeller = await GrocerySeller.findById(product.sellerId).select('shopName').lean();
                throw new DifferentStoreError({
                    currentStoreId: existingStore.storeId,
                    currentStoreName: existingStore.shopName,
                    productStoreId: product.sellerId,
                    productStoreName: productSeller?.shopName || '',
                });
            }
        }
    }
    const row = { productId: oid(productId), variantId: oid(variantId) };
    const others = {
        $filter: {
            input: { $ifNull: ['$items', []] }, as: 'i',
            cond: { $not: [{ $and: [{ $eq: ['$$i.productId', row.productId] }, { $eq: ['$$i.variantId', row.variantId] }] }] },
        },
    };
    // Keep the row in its place when it exists, otherwise add it at the end.
    const next = quantity === 0 ? others : {
        $cond: [
            { $in: [row.variantId, { $ifNull: ['$items.variantId', []] }] },
            { $map: { input: '$items', as: 'i', in: { $cond: [{ $eq: ['$$i.variantId', row.variantId] }, { ...row, quantity }, '$$i'] } } },
            { $concatArrays: [{ $ifNull: ['$items', []] }, [{ ...row, quantity }]] },
        ],
    };
    const filter = quantity > 0
        ? {
            userId: oid(userId),
            $or: [{ items: { $size: 0 } }, { items: { $exists: false } }, { storeId: product.sellerId }],
        }
        : { userId: oid(userId) };
    const setStage = quantity > 0
        ? { items: { $slice: [next, MAX_CART_ROWS] }, storeId: product.sellerId, updatedAt: '$$NOW' }
        : { items: { $slice: [next, MAX_CART_ROWS] }, storeId: { $cond: [{ $eq: [{ $size: others }, 0] }, null, '$storeId'] }, updatedAt: '$$NOW' };

    const save = () => GroceryCart.findOneAndUpdate(filter, [{ $set: setStage }], { upsert: true, new: true }).lean();
    try {
        await save();
    } catch (err) {
        if (err?.code !== 11000) throw err;
        // Another tap populated or created the cart at the same moment; verify it still matches this store.
        if (quantity > 0) {
            const latestCart = await GroceryCart.findOne({ userId: oid(userId) }).select('storeId items.productId').lean();
            const latestStore = await resolveCartStore(latestCart);
            if (latestStore && String(latestStore.storeId) !== String(product.sellerId)) {
                const productSeller = await GrocerySeller.findById(product.sellerId).select('shopName').lean();
                throw new DifferentStoreError({
                    currentStoreId: latestStore.storeId,
                    currentStoreName: latestStore.shopName,
                    productStoreId: product.sellerId,
                    productStoreName: productSeller?.shopName || '',
                });
            }
        }
        await save();
    }
    return cartView(userId);
}

export async function clearCart(userId) {
    await GroceryCart.updateOne({ userId }, { $set: { items: [], storeId: null } });
    return cartView(userId);
}

/** Puts a past order's items back in the cart, as far as they can still be bought. */
export async function reorder(userId, orderId) {
    const order = must(await GroceryOrder.findOne({ _id: orderId, userId }).select('items').lean(), 'Order');
    const skipped = [];
    for (const item of order.items) {
        try {
            await setCartItem(userId, item);
        } catch (err) {
            if (err?.code === 'DIFFERENT_STORE') throw err;
            if (!(err instanceof ValidationError)) throw err;
            skipped.push(item.name);
        }
    }
    return { cart: await cartView(userId), skipped };
}

/* ---------- wishlist ---------- */

export async function getWishlist(userId, location) {
    const list = await GroceryWishlist.findOne({ userId }).lean();
    const ids = list?.productIds || [];
    return { productIds: ids, items: ids.length ? await productsByIds(ids, location, { onlyServing: false }) : [] };
}
export async function setWishlist(userId, productId, wanted) {
    if (wanted) must(await GroceryProduct.exists({ _id: productId, isDeleted: false }), 'Product');
    await GroceryWishlist.updateOne({ userId }, wanted ? { $addToSet: { productIds: productId } } : { $pull: { productIds: productId } }, { upsert: wanted });
    return { productId, wanted };
}

/* ---------- reviews ---------- */

export async function addReview(userId, { orderId, productId, rating, comment, images }) {
    const order = must(await GroceryOrder.findOne({ _id: orderId, userId, status: ORDER_STATUS.DELIVERED, 'items.productId': productId }).select('sellerId').lean(), 'Delivered order');
    try {
        return await GroceryReview.create({ userId, orderId, productId, sellerId: order.sellerId, rating, comment, images });
    } catch (err) {
        if (err?.code === 11000) throw new ConflictError('You have already reviewed this product');
        throw err;
    }
}

/** Averages are counted again from the approved reviews, so they can never drift. */
async function refreshRatings({ productId, sellerId }) {
    const average = async (match) => {
        const [row] = await GroceryReview.aggregate([{ $match: { ...match, status: 'approved' } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
        return { ratingAverage: Math.round((row?.average || 0) * 10) / 10, ratingCount: row?.count || 0 };
    };
    await GroceryProduct.updateOne({ _id: productId }, { $set: await average({ productId }) });
    await GrocerySeller.updateOne({ _id: sellerId }, { $set: await average({ sellerId }) });
}

export async function moderateReview(reviewId, status) {
    const review = must(await GroceryReview.findByIdAndUpdate(reviewId, { $set: { status } }, { new: true }).lean(), 'Review');
    await refreshRatings(review);
    return review;
}
export const listReviews = (filter, query) => listPage(GroceryReview, {
    ...filter, ...(query.status ? { status: String(query.status) } : {}), ...(query.productId ? { productId: oid(query.productId) } : {}),
}, query, { populate: [{ path: 'productId', select: 'name images' }, { path: 'userId', select: 'name' }, { path: 'sellerId', select: 'shopName' }] });

/* ---------- support tickets ---------- */

export async function openTicket(ownerType, ownerId, { subject, category, text, image, orderId }) {
    if (orderId) {
        must(await GroceryOrder.exists({ _id: orderId, [ownerType === 'USER' ? 'userId' : 'sellerId']: ownerId }), 'Order');
    }
    const ticket = await GroceryTicket.create({ ownerType, ownerId, orderId, subject, category, messages: [{ from: 'OWNER', text, image }] });
    notifyAdmins({ title: 'New grocery support ticket', body: subject });
    return ticket.toObject();
}
/** One ticket of a customer or a shop: { ownerType, ownerId }. */
export const getOwnTicket = async (owner, ticketId) => must(await GroceryTicket.findOne({ _id: ticketId, ...owner }).lean(), 'Ticket');
export const listTickets = (filter, query) => listPage(GroceryTicket, { ...filter, ...(query.status ? { status: String(query.status) } : {}) }, query, { sort: { lastMessageAt: -1 } });

export async function replyTicket(ticketId, { text, image }, owner = null) {
    const ticket = must(await GroceryTicket.findOneAndUpdate(
        { _id: ticketId, ...(owner || {}), status: { $ne: 'closed' } },
        {
            $push: { messages: { from: owner ? 'OWNER' : 'ADMIN', text, image, at: new Date() } },
            $set: { lastMessageAt: new Date(), ...(owner ? {} : { status: 'in_progress' }) },
        },
        { new: true },
    ).lean(), 'Open ticket');
    if (owner) notifyAdmins({ title: 'Reply on a support ticket', body: ticket.subject });
    else await notify({ ownerType: ticket.ownerType, ownerId: ticket.ownerId, type: 'grocery_ticket', title: 'Support replied', body: ticket.subject });
    return ticket;
}

/* ---------- notifications ---------- */

export async function listNotifications(ownerType, ownerId, query) {
    const filter = { ownerType, ownerId };
    const [page, unread] = await Promise.all([listPage(GroceryNotification, filter, query), GroceryNotification.countDocuments({ ...filter, isRead: false })]);
    return { ...page, unread };
}
export async function readNotifications(ownerType, ownerId, ids = null) {
    await GroceryNotification.updateMany({ ownerType, ownerId, isRead: false, ...(ids?.length ? { _id: { $in: ids } } : {}) }, { $set: { isRead: true } });
    return { read: true };
}
