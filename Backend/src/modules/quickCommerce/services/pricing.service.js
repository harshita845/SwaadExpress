import { GroceryProduct } from '../models/catalog.model.js';
import { GrocerySeller } from '../models/seller.model.js';
import { GroceryCoupon, GroceryCouponUse } from '../models/marketing.model.js';
import { GroceryOrder } from '../models/order.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { getBalance } from '../../../core/payments/transaction.service.js';
import { addMoney, subMoney, percentOf, round2, toPaise, fromPaise, gtMoney, gteMoney, ltMoney } from '../../../utils/money.js';
import { haversineMeters } from '../../../utils/geo.js';
import { ORDER_STATUS, ROAD_DISTANCE_FACTOR } from '../constants.js';
import { isSellerOpen } from '../utils/time.js';
import { campaignsFor, categoryMap, commissionFor, salePrice } from './catalog.service.js';
import { getSettings } from './settings.service.js';

export const straightKm = (a, b) => {
    const meters = haversineMeters(a.lat, a.lng, b.lat, b.lng);
    return meters === null ? null : meters / 1000;
};
export const sellerPoint = (seller) => ({ lat: seller.location.coordinates[1], lng: seller.location.coordinates[0] });

const RUPEE = 100; // paise

/**
 * Splits an amount over weights; the parts always add up to the whole. Whole rupee weights give
 * whole rupee parts, so a rider is never asked to collect paise in cash.
 */
export function splitMoney(amount, weights) {
    const whole = toPaise(amount);
    const parts = weights.map(toPaise);
    const total = parts.reduce((sum, w) => sum + w, 0);
    if (total <= 0) return weights.map((_, i) => (i === 0 ? fromPaise(whole) : 0));
    const unit = [whole, ...parts].every((n) => n % RUPEE === 0) ? RUPEE : 1;
    const shares = parts.map((w) => (whole * w) / total / unit);
    const units = shares.map(Math.floor);
    let left = whole / unit - units.reduce((sum, n) => sum + n, 0);
    // What rounding down left over goes to the parts that lost the most by it.
    const order = shares.map((share, i) => [share - units[i], i]).sort((x, y) => y[0] - x[0]);
    for (const [, i] of order) {
        if (left <= 0) break;
        units[i] += 1;
        left -= 1;
    }
    return units.map((n) => fromPaise(n * unit));
}

const deliveryFeeFor = (settings, distanceKm, subtotal) => {
    if (settings.freeDeliveryAbove > 0 && gteMoney(subtotal, settings.freeDeliveryAbove)) return 0;
    if (settings.deliveryMode === 'fixed') return round2(settings.fixedDeliveryFee);
    return Math.round(settings.baseDeliveryFee + Math.max(0, distanceKm - settings.baseDistanceKm) * settings.perKmFee);
};
const riderPayFor = (settings, distanceKm) =>
    round2(settings.riderBasePay + Math.max(0, distanceKm - settings.riderBaseKm) * settings.riderPerKm);

const handlingFeeFor = (settings, lines, categories) => {
    if (settings.handlingFeeStrategy === 'none') return 0;
    const byHeader = new Map();
    for (const line of lines) {
        const key = String(line.product.headerId);
        byHeader.set(key, addMoney(byHeader.get(key) || 0, line.lineTotal));
    }
    const fees = [...byHeader].map(([headerId, amount]) => {
        const header = categories.get(headerId);
        if (header?.handlingFeeType === 'fixed') return round2(header.handlingFeeValue);
        if (header?.handlingFeeType === 'percent') return Math.round(percentOf(amount, header.handlingFeeValue));
        return 0;
    });
    return settings.handlingFeeStrategy === 'sum' ? addMoney(0, ...fees) : Math.max(0, ...fees);
};

/** Reads the cart rows against today's products. Rows that cannot be bought go to `issues`. */
async function readLines(items, address) {
    const products = await GroceryProduct.find({ _id: { $in: items.map((i) => i.productId) }, isDeleted: false }).lean();
    const sellers = await GrocerySeller.find({ _id: { $in: products.map((p) => p.sellerId) } }).lean();
    const productById = new Map(products.map((p) => [String(p._id), p]));
    const sellerById = new Map(sellers.map((s) => [String(s._id), s]));
    const campaigns = await campaignsFor(products.map((p) => p._id));

    const lines = [];
    const issues = [];
    for (const item of items) {
        const product = productById.get(String(item.productId));
        const variant = product?.variants.find((v) => String(v._id) === String(item.variantId));
        const seller = product && sellerById.get(String(product.sellerId));
        const row = {
            productId: item.productId, variantId: item.variantId, quantity: item.quantity,
            name: product?.name || 'Item', variantName: variant?.name || '', image: product?.images?.[0] || '',
            sellerId: product?.sellerId || null, shopName: seller?.shopName || '',
        };
        let problem = null;
        const distanceKm = seller && address ? straightKm(sellerPoint(seller), address) : null;
        if (!product || !variant || !product.isActive || product.approvalStatus !== 'approved') problem = 'no longer available';
        else if (!seller || seller.status !== 'approved' || !seller.isActive) problem = 'no longer available';
        else if (!isSellerOpen(seller)) problem = `${seller.shopName} is closed right now`;
        else if (address && (distanceKm === null || distanceKm > seller.serviceRadiusKm)) problem = `${seller.shopName} does not deliver to this address`;
        else if (variant.stock < 1) problem = 'out of stock';
        else if (variant.stock < item.quantity) problem = `only ${Math.floor(variant.stock)} left`;
        else if (item.quantity > product.maxPerOrder) problem = `you can order up to ${product.maxPerOrder}`;

        if (variant) {
            const { price, campaign } = salePrice(variant.price, campaigns.get(String(product._id)));
            Object.assign(row, {
                mrp: variant.mrp, price, campaignId: campaign?._id || null, lineTotal: round2(price * item.quantity),
                maxQuantity: Math.max(0, Math.min(Math.floor(variant.stock), product.maxPerOrder)),
            });
        }
        if (problem) issues.push({ ...row, problem });
        else lines.push({ ...row, product, seller, distanceKm: (distanceKm || 0) * ROAD_DISTANCE_FACTOR });
    }
    return { lines, issues };
}

/** Validates a coupon for this customer and cart. Throws with the reason when it cannot be used. */
async function readCoupon(code, userId, lines) {
    const coupon = await GroceryCoupon.findOne({ code: String(code).trim().toUpperCase() }).lean();
    const now = new Date();
    if (!coupon || !coupon.isActive || coupon.startsAt > now) throw new ValidationError('This coupon is not valid');
    if (coupon.endsAt <= now) throw new ValidationError('This coupon has expired');
    if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) throw new ValidationError('This coupon is fully used');

    const only = new Set(coupon.categoryIds.map(String));
    const eligible = lines.filter(({ product }) => !only.size
        || [product.headerId, product.categoryId, product.subcategoryId].some((id) => id && only.has(String(id))));
    if (!eligible.length) throw new ValidationError('This coupon does not apply to the items in your cart');
    const subtotal = addMoney(0, ...eligible.map((l) => l.lineTotal));
    if (ltMoney(subtotal, coupon.minOrder)) throw new ValidationError(`Add ₹${subMoney(coupon.minOrder, subtotal)} more to use this coupon`);

    if (coupon.perUserLimit > 0) {
        const used = await GroceryCouponUse.countDocuments({ couponId: coupon._id, userId });
        if (used >= coupon.perUserLimit) throw new ValidationError('You have already used this coupon');
    }
    if (coupon.firstOrderOnly && await GroceryOrder.exists({ userId, status: { $ne: ORDER_STATUS.CANCELLED } })) {
        throw new ValidationError('This coupon is for your first grocery order only');
    }
    return { coupon, eligible, subtotal };
}

const cap = (amount, ...limits) => limits.reduce((value, limit) => (gtMoney(value, limit) ? limit : value), amount);

/**
 * The one place a grocery bill is calculated; the cart screen and checkout both use it.
 * Items are grouped by shop because each shop packs, ships and is paid separately.
 */
export async function buildQuote({ userId, items, address = null, couponCode = '', tip = 0, useWallet = false, strictCoupon = false }) {
    const settings = await getSettings();
    const [{ lines, issues }, categories] = await Promise.all([readLines(items, address), categoryMap()]);

    const groups = new Map();
    for (const line of lines) {
        const key = String(line.seller._id);
        groups.set(key, [...(groups.get(key) || []), line]);
    }
    const shops = [...groups.values()].map((shopLines) => {
        const subtotal = addMoney(0, ...shopLines.map((l) => l.lineTotal));
        const { seller, distanceKm } = shopLines[0];
        for (const line of shopLines) {
            line.commission = commissionFor(line.product, line.quantity, line.lineTotal, categories);
            line.sellerEarning = subMoney(line.lineTotal, line.commission);
            line.couponShare = 0;
        }
        return {
            seller, lines: shopLines, distanceKm: Math.round(distanceKm * 100) / 100, subtotal,
            deliveryFee: address ? deliveryFeeFor(settings, distanceKm, subtotal) : 0,
            handlingFee: handlingFeeFor(settings, shopLines, categories),
            platformFee: round2(settings.platformFee),
            riderPay: riderPayFor(settings, distanceKm),
            couponDiscount: 0,
        };
    });

    let coupon = null;
    let couponError = '';
    if (couponCode && lines.length) {
        try {
            const found = await readCoupon(couponCode, userId, lines);
            coupon = found.coupon;
            if (coupon.type === 'free_delivery') {
                const fees = shops.map((s) => s.deliveryFee);
                const all = addMoney(0, ...fees);
                const discount = coupon.maxDiscount > 0 ? cap(all, coupon.maxDiscount) : all;
                splitMoney(discount, fees).forEach((part, i) => { shops[i].couponDiscount = part; });
            } else {
                let discount = coupon.type === 'percent' ? Math.round(percentOf(found.subtotal, coupon.value)) : round2(coupon.value);
                if (coupon.maxDiscount > 0) discount = cap(discount, coupon.maxDiscount);
                discount = cap(discount, found.subtotal);
                const eligible = new Set(found.eligible);
                const perShop = shops.map((shop) => shop.lines.filter((l) => eligible.has(l)));
                const worth = perShop.map((shopLines) => addMoney(0, ...shopLines.map((l) => l.lineTotal)));
                splitMoney(discount, worth).forEach((part, i) => {
                    shops[i].couponDiscount = part;
                    const parts = splitMoney(part, perShop[i].map((l) => l.lineTotal));
                    perShop[i].forEach((line, n) => { line.couponShare = parts[n]; });
                });
            }
        } catch (err) {
            if (strictCoupon || !(err instanceof ValidationError)) throw err;
            couponError = err.message;
        }
    }

    const tips = splitMoney(tip, shops.map(() => 1));
    shops.forEach((shop, i) => {
        shop.tip = tips[i];
        shop.total = subMoney(addMoney(shop.subtotal, shop.deliveryFee, shop.handlingFee, shop.platformFee, shop.tip), shop.couponDiscount);
    });

    const walletBalance = settings.walletEnabled && userId ? (await getBalance(userId)).balance : 0;
    let walletLeft = useWallet ? walletBalance : 0;
    for (const shop of shops) {
        shop.walletPaid = cap(shop.total, walletLeft);
        const rest = subMoney(shop.total, shop.walletPaid);
        // Paise stay in the wallet instead of being collected in cash.
        if (rest > 0 && Number.isInteger(shop.total)) shop.walletPaid = subMoney(shop.total, Math.ceil(rest));
        walletLeft = subMoney(walletLeft, shop.walletPaid);
        shop.payable = subMoney(shop.total, shop.walletPaid);
    }

    const sum = (key) => addMoney(0, ...shops.map((s) => s[key]));
    const totals = Object.fromEntries(
        ['subtotal', 'couponDiscount', 'deliveryFee', 'handlingFee', 'platformFee', 'tip', 'total', 'walletPaid', 'payable'].map((key) => [key, sum(key)]),
    );
    totals.mrpTotal = addMoney(0, ...lines.map((l) => round2(Math.max(l.mrp, l.price) * l.quantity)));
    totals.savings = addMoney(subMoney(totals.mrpTotal, totals.subtotal), totals.couponDiscount);
    return { settings, shops, issues, coupon, couponError, totals, walletBalance };
}

/** The quote without anything only the server should know (commission, purchase rates). */
export function quoteView({ settings, shops, issues, coupon, couponError, totals, walletBalance }) {
    const active = shops[0]
        ? { sellerId: shops[0].seller._id, shopName: shops[0].seller.shopName }
        : (() => {
            const first = issues.find((i) => i.sellerId);
            return first ? { sellerId: first.sellerId, shopName: first.shopName || '' } : null;
        })();
    return {
        etaLabel: settings.etaLabel,
        store: active,
        shops: shops.map((shop) => ({
            sellerId: shop.seller._id,
            shopName: shop.seller.shopName,
            distanceKm: shop.distanceKm,
            items: shop.lines.map(({ product, seller, commission, sellerEarning, distanceKm, ...line }) => line),
            ...Object.fromEntries(['subtotal', 'couponDiscount', 'deliveryFee', 'handlingFee', 'platformFee', 'tip', 'total', 'walletPaid', 'payable'].map((k) => [k, shop[k]])),
        })),
        issues,
        coupon: coupon ? { code: coupon.code, title: coupon.title, type: coupon.type, discount: totals.couponDiscount } : null,
        couponError,
        totals,
        walletBalance,
        minOrderValue: settings.minOrderValue,
        belowMinimum: ltMoney(totals.subtotal, settings.minOrderValue),
    };
}

const couponView = ({ code, title, description, type, value, maxDiscount, minOrder, endsAt, categoryIds, firstOrderOnly }) =>
    ({ code, title, description, type, value, maxDiscount, minOrder, endsAt, categoryIds, firstOrderOnly });
async function runningCoupons() {
    const now = new Date();
    const coupons = await GroceryCoupon.find({ isActive: true, isHidden: false, startsAt: { $lte: now }, endsAt: { $gt: now } }).sort({ createdAt: -1 }).limit(50).lean();
    return coupons.filter((c) => c.usageLimit === 0 || c.usedCount < c.usageLimit);
}

/** Coupons anyone may see, for the home page. */
export const openCoupons = async () => (await runningCoupons()).map(couponView);

/** Coupons worth showing this customer. */
export async function listCoupons(userId) {
    const [coupons, uses, hasOrdered] = await Promise.all([
        runningCoupons(),
        GroceryCouponUse.find({ userId }).select('couponId').lean(),
        GroceryOrder.exists({ userId, status: { $ne: ORDER_STATUS.CANCELLED } }),
    ]);
    const used = (id) => uses.filter((u) => String(u.couponId) === String(id)).length;
    return coupons.filter((c) => (c.perUserLimit === 0 || used(c._id) < c.perUserLimit) && !(c.firstOrderOnly && hasOrdered)).map(couponView);
}
