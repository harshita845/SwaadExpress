import { GroceryOrder } from '../models/order.model.js';
import { GroceryProduct } from '../models/catalog.model.js';
import { GrocerySeller } from '../models/seller.model.js';
import { FoodDeliveryPartner } from '../../food/delivery/models/deliveryPartner.model.js';
import { getDeliveryPartnerOrderCapacity } from '../../food/delivery/services/deliveryMultiOrderSettings.service.js';
import { getRiderBalances } from '../../../core/payments/payoutBalances.service.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { isPositiveMoney, round2 } from '../../../utils/money.js';
import { ORDER_STATUS, RETURN_STATUS, RIDER_ACTIVE_RETURN_STATUSES, RIDER_ACTIVE_STATUSES } from '../constants.js';
import { ConflictError, listPage, must, oid } from '../utils/http.js';
import { dateRange } from '../utils/time.js';
import { JOBS, acceptOffer, jobOf, jobView } from './dispatch.service.js';
import { OTP_TRIES, emitTracking, moveOrder } from './order.service.js';
import { notify } from './notify.service.js';
import { getSettings } from './settings.service.js';

const mine = (kind, riderId) => ({ [`${jobOf(kind).path}.status`]: 'accepted', [`${jobOf(kind).path}.deliveryPartnerId`]: oid(riderId) });

async function toViews(kind, orders, options) {
    const sellers = await GrocerySeller.find({ _id: { $in: orders.map((o) => o.sellerId) } }).select('shopName phone address location').lean();
    const byId = new Map(sellers.map((s) => [String(s._id), s]));
    return orders.map((order) => jobView(kind, order, byId.get(String(order.sellerId)), options));
}

/** Offers waiting for this rider. The app polls this as well as listening, so none is missed. */
export async function availableJobs(riderId) {
    const rider = await FoodDeliveryPartner.findById(riderId).select('availabilityStatus status').lean();
    const capacity = await getDeliveryPartnerOrderCapacity(oid(riderId));
    if (rider?.availabilityStatus !== 'online' || rider.status !== 'approved' || !capacity.canAcceptMore) return { items: [], capacity };
    const lists = await Promise.all(Object.entries(JOBS).map(async ([kind, job]) => toViews(kind, await GroceryOrder.find({
        ...job.open, [`${job.path}.status`]: 'searching', [`${job.path}.offeredTo`]: oid(riderId),
    }).sort({ createdAt: 1 }).limit(20).lean())));
    return { items: lists.flat(), capacity };
}

export async function activeJobs(riderId) {
    const [deliveries, returns] = await Promise.all([
        GroceryOrder.find({ ...mine('delivery', riderId), status: { $in: RIDER_ACTIVE_STATUSES } }).sort({ 'dispatch.acceptedAt': 1 }).lean(),
        GroceryOrder.find({ ...mine('return', riderId), 'return.status': { $in: RIDER_ACTIVE_RETURN_STATUSES } }).sort({ 'return.dispatch.acceptedAt': 1 }).lean(),
    ]);
    return { items: [...await toViews('delivery', deliveries, { accepted: true }), ...await toViews('return', returns, { accepted: true })] };
}

export async function jobDetail(riderId, kind, orderId) {
    const order = must(await GroceryOrder.findOne({ _id: orderId, ...mine(kind, riderId) }).lean(), 'Order');
    return (await toViews(kind, [order], { accepted: true }))[0];
}

export async function acceptJob(riderId, kind, orderId) {
    await acceptOffer(riderId, kind, orderId);
    return jobDetail(riderId, kind, orderId);
}

const stepFailed = async (riderId, kind, orderId, message) => {
    must(await GroceryOrder.exists({ _id: orderId, ...mine(kind, riderId) }), 'Order');
    throw new ConflictError(message);
};

/** "I have arrived" at the pickup or the drop. Pressing it twice keeps the first time. */
async function markArrived(riderId, kind, orderId, field, stage) {
    const { path } = jobOf(kind);
    const order = await GroceryOrder.findOneAndUpdate(
        { _id: orderId, ...mine(kind, riderId), ...stage, [`${path}.${field}`]: null },
        { $set: { [`${path}.${field}`]: new Date() } },
        { new: true },
    ).lean();
    if (order) emitTracking(orderId, { step: field });
    return { order, view: await jobDetail(riderId, kind, orderId) };
}

export async function reachedPickup(riderId, kind, orderId) {
    const stage = kind === 'delivery'
        ? { status: { $in: [ORDER_STATUS.ACCEPTED, ORDER_STATUS.PACKED] } }
        : { 'return.status': RETURN_STATUS.PICKUP_ASSIGNED };
    const { order, view } = await markArrived(riderId, kind, orderId, 'reachedPickupAt', stage);
    if (order) {
        const [ownerType, ownerId, body] = kind === 'delivery'
            ? ['SELLER', order.sellerId, `The rider is at your shop for ${order.orderNumber}.`]
            : ['USER', order.userId, 'The rider is here to collect your return.'];
        await notify({ ownerType, ownerId, orderId, title: 'Rider has arrived', body });
    }
    return view;
}

export async function reachedDrop(riderId, kind, orderId) {
    const stage = kind === 'delivery' ? { status: ORDER_STATUS.OUT_FOR_DELIVERY } : { 'return.status': RETURN_STATUS.PICKED_UP };
    const { order, view } = await markArrived(riderId, kind, orderId, 'reachedDropAt', stage);
    if (order && kind === 'delivery') {
        await notify({ ownerType: 'USER', ownerId: order.userId, orderId, title: 'Your rider is here', body: `Give the rider your code to receive ${order.orderNumber}.` });
    }
    return view;
}

export async function pickedUp(riderId, orderId) {
    const order = await moveOrder({ _id: orderId, ...mine('delivery', riderId) }, [ORDER_STATUS.PACKED], ORDER_STATUS.OUT_FOR_DELIVERY, {
        set: { 'dispatch.pickedUpAt': new Date() }, byRole: 'DELIVERY_PARTNER',
    });
    if (!order) return stepFailed(riderId, 'delivery', orderId, 'The shop has not marked this order as packed yet');
    const data = { status: ORDER_STATUS.OUT_FOR_DELIVERY };
    emitTracking(orderId, data);
    await notify({ ownerType: 'USER', ownerId: order.userId, orderId, title: 'On the way', body: `${order.orderNumber} has left the shop.`, data });
    await notify({ ownerType: 'SELLER', ownerId: order.sellerId, orderId, title: 'Order picked up', body: order.orderNumber, data });
    return jobDetail(riderId, 'delivery', orderId);
}

/**
 * Checks a customer's code. The try is counted before the code is compared, so sending many
 * guesses at once cannot get past the limit.
 */
export async function checkOtp(filter, otpPath, triesPath, entered) {
    const order = await GroceryOrder.findOneAndUpdate({ ...filter, [triesPath]: { $lt: OTP_TRIES } }, { $inc: { [triesPath]: 1 } }, { new: true })
        .select(`+${otpPath} +${triesPath}`).lean();
    if (!order) throw new ConflictError('Too many wrong codes. Please contact support to finish this order');
    const expected = otpPath.split('.').reduce((value, key) => value?.[key], order);
    if (!expected || String(entered).trim() !== expected) throw new ValidationError('The code is wrong. Ask the customer to check it');
}

async function finishDelivery(filter, byRole, note = '') {
    const settings = await getSettings();
    const now = new Date();
    const current = await GroceryOrder.findOne(filter).select('items payment').lean();
    const returnable = settings.returnsEnabled && current?.items.some((i) => i.isReturnable);
    const order = await moveOrder(filter, [ORDER_STATUS.OUT_FOR_DELIVERY], ORDER_STATUS.DELIVERED, {
        set: {
            deliveredAt: now, dropOtp: '',
            // The shop is paid once the customer can no longer send the goods back.
            sellerPayoutAt: new Date(now.getTime() + (returnable ? settings.returnWindowHours * 3600 * 1000 : 0)),
            ...(current?.payment.method === 'cod' ? { 'payment.status': 'collected' } : {}),
        },
        byRole, note,
    });
    if (!order) return null;
    await GroceryProduct.bulkWrite(order.items.map((item) => ({
        updateOne: { filter: { _id: item.productId }, update: { $inc: { soldCount: item.quantity } } },
    })));
    const data = { status: ORDER_STATUS.DELIVERED };
    emitTracking(order._id, data);
    await notify({ ownerType: 'USER', ownerId: order.userId, orderId: order._id, title: 'Delivered', body: `${order.orderNumber} has been delivered. Enjoy!`, data });
    await notify({ ownerType: 'SELLER', ownerId: order.sellerId, orderId: order._id, title: 'Order delivered', body: order.orderNumber, data });
    return order;
}

export async function deliver(riderId, orderId, { otp, cashCollected }) {
    const filter = { _id: oid(orderId), ...mine('delivery', riderId), status: ORDER_STATUS.OUT_FOR_DELIVERY };
    const order = await GroceryOrder.findOne(filter).select('payment pricing').lean();
    if (!order) return stepFailed(riderId, 'delivery', orderId, 'This order is not out for delivery');
    if (order.payment.method === 'cod' && isPositiveMoney(order.pricing.payable) && !cashCollected) {
        throw new ValidationError(`Collect ₹${order.pricing.payable} in cash first`);
    }
    await checkOtp(filter, 'dropOtp', 'dropOtpAttempts', otp);
    if (!(await finishDelivery(filter, 'DELIVERY_PARTNER'))) throw new ConflictError('This order was just changed. Please refresh');
    return jobDetail(riderId, 'delivery', orderId);
}

/** Admin: finish an order whose customer cannot find the code. */
export async function deliverByAdmin(orderId, note) {
    const order = await finishDelivery({ _id: oid(orderId) }, 'ADMIN', note || 'Completed by admin');
    if (!order) throw new ConflictError('Only an order that is out for delivery can be completed');
    return order;
}

/* ---------- history and earnings ---------- */

export async function jobHistory(riderId, query) {
    const id = oid(riderId);
    const { from, to } = dateRange(query);
    // By the day the job ended, like the earnings, so the list and the total always agree.
    const range = { $gte: from, $lte: to };
    const page = await listPage(GroceryOrder, {
        $or: [
            { 'dispatch.deliveryPartnerId': id, status: ORDER_STATUS.DELIVERED, deliveredAt: range },
            { 'dispatch.deliveryPartnerId': id, status: ORDER_STATUS.CANCELLED, cancelledAt: range },
            { 'return.dispatch.deliveryPartnerId': id, 'return.riderPayEarned': true, 'return.dispatch.reachedDropAt': range },
        ],
    }, query, { populate: { path: 'sellerId', select: 'shopName' } });
    return {
        ...page,
        items: page.items.flatMap((o) => {
            const base = { orderId: o._id, orderNumber: o.orderNumber, shopName: o.sellerId?.shopName || '', area: o.address.city || '' };
            const rows = [];
            if (String(o.dispatch.deliveryPartnerId) === String(id)) {
                const delivered = o.status === ORDER_STATUS.DELIVERED;
                rows.push({ ...base, kind: 'delivery', status: o.status, earning: delivered ? o.riderEarning : 0, tip: delivered ? o.pricing.tip : 0, cash: delivered && o.payment.method === 'cod' ? o.pricing.payable : 0, at: o.deliveredAt || o.cancelledAt });
            }
            if (String(o.return.dispatch?.deliveryPartnerId) === String(id) && o.return.riderPayEarned) {
                rows.push({ ...base, kind: 'return', status: o.return.status, earning: o.return.riderPay, tip: 0, cash: 0, at: o.return.dispatch.reachedDropAt });
            }
            return rows.filter((row) => row.at >= from && row.at <= to);
        }),
    };
}

export async function earnings(riderId, query) {
    const id = oid(riderId);
    const { from, to } = dateRange(query, 7);
    const range = { $gte: from, $lte: to };
    const [deliveries, returns, balances] = await Promise.all([
        GroceryOrder.aggregate([
            { $match: { 'dispatch.deliveryPartnerId': id, status: ORDER_STATUS.DELIVERED, deliveredAt: range } },
            {
                $group: {
                    _id: null, jobs: { $sum: 1 }, earned: { $sum: '$riderEarning' }, tips: { $sum: '$pricing.tip' },
                    cash: { $sum: { $cond: [{ $eq: ['$payment.method', 'cod'] }, '$pricing.payable', 0] } },
                },
            },
        ]),
        GroceryOrder.aggregate([
            { $match: { 'return.dispatch.deliveryPartnerId': id, 'return.riderPayEarned': true, 'return.dispatch.reachedDropAt': range } },
            { $group: { _id: null, jobs: { $sum: 1 }, earned: { $sum: '$return.riderPay' } } },
        ]),
        getRiderBalances(riderId),
    ]);
    const d = deliveries[0] || {};
    const r = returns[0] || {};
    return {
        from, to,
        deliveries: d.jobs || 0, returns: r.jobs || 0, tips: round2(d.tips || 0), cashCollected: round2(d.cash || 0),
        earned: round2((d.earned || 0) + (r.earned || 0)),
        balances, // food and grocery together
    };
}
