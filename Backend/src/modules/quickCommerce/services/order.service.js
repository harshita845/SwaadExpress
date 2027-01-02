import crypto from 'node:crypto';
import { GroceryCheckout, GroceryOrder } from '../models/order.model.js';
import { GroceryCoupon, GroceryCouponUse } from '../models/marketing.model.js';
import { GroceryNotification, GroceryReview, GroceryTicket } from '../models/customer.model.js';
import { recordTransaction } from '../../../core/payments/transaction.service.js';
import { withTransaction, sessionOpts } from '../../../utils/dbTransaction.js';
import { addMoney, isPositiveMoney } from '../../../utils/money.js';
import { logger } from '../../../utils/logger.js';
import { ORDER_STATUS, RETURN_STATUS } from '../constants.js';
import { ConflictError, must, oid } from '../utils/http.js';
import { changeStock } from './stock.service.js';
import { emit, notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';
import { closeOffers, sendOffers } from './dispatch.service.js';
import { cancelNativeOrderAlert } from '../../../core/notifications/orderAlert.service.js';
import { rooms } from '../../../config/socket.js';

const { PLACED, ACCEPTED, PACKED, OUT_FOR_DELIVERY, DELIVERED, CANCELLED } = ORDER_STATUS;
export const newOtp = () => String(crypto.randomInt(1000, 10000));

/** Wrong codes allowed before only an admin can finish the step. */
export const OTP_TRIES = 5;

/**
 * Moves an order from one of `from` to `status` in a single step. Returns null when the order was
 * no longer there, so two people acting at once cannot both succeed.
 */
export function moveOrder(filter, from, status, { set = {}, byRole = 'SYSTEM', note = '', session = null } = {}) {
    return GroceryOrder.findOneAndUpdate(
        { ...filter, status: { $in: from } },
        { $set: { ...set, status }, $push: { statusHistory: { status, at: new Date(), byRole, note } } },
        { new: true, ...sessionOpts(session) },
    ).lean();
}

/** After the shop's own step: its other open phones and tabs show it too, without a message on the screen. */
const tellShop = (order) => emit(rooms.seller(order.sellerId), 'grocery_order_update', { orderId: String(order._id), status: order.status });

/* ---------- cancelling ---------- */

/** Cancels, puts the stock back and refunds to the wallet, all or nothing. Null if it was too late. */
export async function cancelOrderInSession(orderId, { from, byRole, reason, filter = {} }, session) {
    const before = await GroceryOrder.findOne({ _id: orderId, ...filter }).select('status payment dispatch').session(session).lean();
    if (!before) return null;
    const now = new Date();
    const order = await moveOrder({ _id: orderId, ...filter }, from, CANCELLED, {
        set: {
            cancelledAt: now, cancelledBy: byRole, cancelReason: reason, sellerDeadlineAt: null,
            'dispatch.nextAttemptAt': null, 'dispatch.offeredTo': [],
        },
        byRole, note: reason, session,
    });
    if (!order) return null;

    // Goods already on the road come back through the shop's own stock count.
    if (before.status !== OUT_FOR_DELIVERY) {
        for (const item of order.items) {
            await changeStock({
                sellerId: order.sellerId, productId: item.productId, variantId: item.variantId, change: item.quantity,
                reason: 'order_cancelled', referenceId: order._id,
            }, session);
        }
        await GroceryOrder.updateOne({ _id: order._id }, { $set: { stockReleased: true } }, sessionOpts(session));
    }

    const refund = addMoney(order.pricing.walletPaid, order.payment.method === 'online' && order.payment.status === 'paid' ? order.pricing.payable : 0);
    if (isPositiveMoney(refund)) {
        await recordTransaction({
            entityId: order.userId, type: 'credit', amount: refund, category: 'order_refund', module: 'grocery',
            description: `Refund for grocery order ${order.orderNumber}`, idempotencyKey: `grocery_refund:${order._id}`,
            metadata: { groceryOrderId: String(order._id), orderNumber: order.orderNumber }, session,
        });
    }
    await GroceryOrder.updateOne(
        { _id: order._id },
        { $set: { refundedAmount: refund, 'payment.status': isPositiveMoney(refund) ? 'refunded' : 'failed' } },
        sessionOpts(session),
    );

    // Counting on the checkout makes two cancellations at once wait for each other.
    const checkout = await GroceryCheckout.findByIdAndUpdate(order.checkoutId, { $inc: { cancelledOrders: 1 } }, { new: true, ...sessionOpts(session) }).lean();
    if (checkout?.couponId && checkout.cancelledOrders === checkout.orderIds.length) {
        const removed = await GroceryCouponUse.deleteOne({ checkoutId: checkout._id }, sessionOpts(session));
        if (removed.deletedCount) await GroceryCoupon.updateOne({ _id: checkout.couponId }, { $inc: { usedCount: -1 } }, sessionOpts(session));
    }
    return { ...order, refundedAmount: refund, offeredTo: before.dispatch?.offeredTo || [] };
}

export async function cancelOrder(orderId, { from, byRole, reason, filter = {} }) {
    const order = await withTransaction((session) => cancelOrderInSession(orderId, { from, byRole, reason, filter }, session));
    if (!order) {
        must(await GroceryOrder.exists({ _id: orderId, ...filter }), 'Order');
        throw new ConflictError('This order can no longer be cancelled');
    }
    // Phones of the shop still ringing for this order stop (cancelled by the customer, the shop or the timer).
    cancelNativeOrderAlert({ ownerType: 'SELLER', ownerIds: [order.sellerId], orderId: order._id, reason: 'cancelled' });
    const refundText = isPositiveMoney(order.refundedAmount) ? ` ₹${order.refundedAmount} is back in your wallet.` : '';
    const about = { orderId: order._id, data: { status: CANCELLED } };
    if (byRole !== 'USER') {
        await notify({ ...about, ownerType: 'USER', ownerId: order.userId, title: 'Order cancelled', body: `${order.orderNumber}: ${reason}.${refundText}` });
    }
    if (byRole !== 'SELLER') {
        await notify({ ...about, ownerType: 'SELLER', ownerId: order.sellerId, title: 'Order cancelled', body: `${order.orderNumber}: ${reason}` });
    } else tellShop(order);
    if (order.dispatch.deliveryPartnerId) {
        await notify({
            ...about, ownerType: 'DELIVERY_PARTNER', ownerId: order.dispatch.deliveryPartnerId, type: 'grocery_job_cancelled',
            title: 'Grocery order cancelled', body: `${order.orderNumber} was cancelled.`,
        });
    } else closeOffers(order, 'delivery', order.dispatch?.offeredTo || []);
    return order;
}

export const cancelByUser = (userId, orderId, reason) =>
    cancelOrder(orderId, { from: [PLACED], byRole: 'USER', reason: reason || 'Cancelled by customer', filter: { userId: oid(userId) } });
export const cancelBySeller = (sellerId, orderId, reason) =>
    cancelOrder(orderId, { from: [PLACED, ACCEPTED, PACKED], byRole: 'SELLER', reason: reason || 'The shop could not take this order', filter: { sellerId: oid(sellerId) } });
export const cancelByAdmin = (orderId, reason) =>
    cancelOrder(orderId, { from: [PLACED, ACCEPTED, PACKED, OUT_FOR_DELIVERY], byRole: 'ADMIN', reason: reason || 'Cancelled by SwaadExpress' });

/** Permanently removes an order and detaches or cleans up linked admin/customer records. */
export async function deleteOrderByAdmin(orderId) {
    const id = oid(orderId);
    const order = await withTransaction(async (session) => {
        const doc = must(await GroceryOrder.findById(id).session(session).lean(), 'Order');
        await Promise.all([
            GroceryOrder.deleteOne({ _id: doc._id }, sessionOpts(session)),
            GroceryTicket.updateMany({ orderId: doc._id }, { $set: { orderId: null } }, sessionOpts(session)),
            GroceryReview.deleteMany({ orderId: doc._id }, sessionOpts(session)),
            GroceryNotification.deleteMany({ orderId: doc._id }, sessionOpts(session)),
        ]);
        const checkout = await GroceryCheckout.findByIdAndUpdate(
            doc.checkoutId,
            {
                $pull: { orderIds: doc._id },
                ...(doc.status === CANCELLED ? { $inc: { cancelledOrders: -1 } } : {}),
            },
            { new: true, ...sessionOpts(session) },
        ).lean();
        if (checkout && !checkout.orderIds?.length) {
            await Promise.all([
                GroceryCheckout.deleteOne({ _id: checkout._id }, sessionOpts(session)),
                GroceryCouponUse.deleteOne({ checkoutId: checkout._id }, sessionOpts(session)),
            ]);
        } else if (checkout && checkout.cancelledOrders < 0) {
            await GroceryCheckout.updateOne({ _id: checkout._id }, { $set: { cancelledOrders: 0 } }, sessionOpts(session));
        }
        return doc;
    });

    cancelNativeOrderAlert({ ownerType: 'SELLER', ownerIds: [order.sellerId], orderId: order._id, reason: 'deleted' });
    closeOffers(order, 'delivery', order.dispatch?.offeredTo || []);
    closeOffers(order, 'return', order.return?.dispatch?.offeredTo || []);
    const payload = { orderId: String(order._id), deleted: true };
    emit('admin', 'grocery_event', { type: 'order_deleted', ...payload });
    if (order.sellerId) emit(rooms.seller(order.sellerId), 'grocery_order_update', payload);
    if (order.userId) emit(rooms.user(order.userId), 'grocery_order_update', payload);
    if (order.dispatch?.deliveryPartnerId) emit(rooms.delivery(order.dispatch.deliveryPartnerId), 'grocery_job_cancelled', payload);
    return { deleted: true, orderId: String(order._id) };
}

/* ---------- the shop's steps ---------- */

export async function acceptOrder(sellerId, orderId) {
    const now = new Date();
    const order = await moveOrder({ _id: orderId, sellerId: oid(sellerId) }, [PLACED], ACCEPTED, {
        set: { acceptedAt: now, sellerDeadlineAt: null, 'dispatch.status': 'searching', 'dispatch.attempt': 0, 'dispatch.nextAttemptAt': now, dropOtp: newOtp() },
        byRole: 'SELLER',
    });
    if (!order) {
        must(await GroceryOrder.exists({ _id: orderId, sellerId }), 'Order');
        throw new ConflictError('This order is no longer waiting for you');
    }
    // Other phones of the same shop stop ringing.
    cancelNativeOrderAlert({ ownerType: 'SELLER', ownerIds: [order.sellerId], orderId: order._id, reason: 'accepted' });
    tellShop(order);
    await notify({ ownerType: 'USER', ownerId: order.userId, orderId, title: 'Order accepted', body: `The shop is packing ${order.orderNumber}.`, data: { status: ACCEPTED } });
    // The timer would pick it up anyway; doing it now saves the rider a few seconds.
    sendOffers('delivery', order._id).catch((err) => logger.warn(`Grocery offers failed for ${order._id}: ${err.message}`));
    return order;
}

export async function packOrder(sellerId, orderId) {
    const order = await moveOrder({ _id: orderId, sellerId: oid(sellerId) }, [ACCEPTED], PACKED, { set: { packedAt: new Date() }, byRole: 'SELLER' });
    if (!order) {
        must(await GroceryOrder.exists({ _id: orderId, sellerId }), 'Order');
        throw new ConflictError('Only an accepted order can be marked as packed');
    }
    tellShop(order);
    const data = { status: PACKED };
    await notify({ ownerType: 'USER', ownerId: order.userId, orderId, title: 'Order packed', body: `${order.orderNumber} is packed and ready for the rider.`, data });
    if (order.dispatch.deliveryPartnerId) {
        await notify({ ownerType: 'DELIVERY_PARTNER', ownerId: order.dispatch.deliveryPartnerId, orderId, type: 'grocery_job_update', title: 'Order is packed', body: `${order.orderNumber} is ready to pick up.`, data });
    }
    return order;
}

/** Job: cancels orders the shop did not answer in time. */
export async function sweepSellerDeadlines() {
    const late = await GroceryOrder.find({ status: PLACED, sellerDeadlineAt: { $lte: new Date() } }).select('_id').limit(100).lean();
    for (const { _id } of late) {
        try {
            const order = await cancelOrder(_id, { from: [PLACED], byRole: 'SYSTEM', reason: 'The shop did not respond in time', filter: { sellerDeadlineAt: { $lte: new Date() } } });
            notifyAdmins({ title: 'Shop missed an order', body: `${order.orderNumber} was cancelled because the shop did not respond.`, orderId: _id });
        } catch (err) {
            // Accepted at the last second: nothing to do.
            if (!(err instanceof ConflictError) && err.statusCode !== 404) logger.error(`Grocery auto-cancel failed for ${_id}: ${err.message}`);
        }
    }
}

/* ---------- what customers see ---------- */

const RIDER_FIELDS = 'name phone profilePhoto vehicleType vehicleNumber lastLat lastLng';
export const riderView = (rider) => (rider ? {
    _id: rider._id, name: rider.name, phone: rider.phone, photo: rider.profilePhoto || '', vehicleType: rider.vehicleType || '',
    vehicleNumber: rider.vehicleNumber || '', lat: rider.lastLat ?? null, lng: rider.lastLng ?? null,
} : null);

export async function listUserOrders(userId, { items, ...page }) {
    const orders = await GroceryOrder.populate(items, { path: 'sellerId', select: 'shopName logo' });
    return {
        ...page,
        items: orders.map((o) => ({
            _id: o._id, orderNumber: o.orderNumber, status: o.status, createdAt: o.createdAt, deliveredAt: o.deliveredAt,
            total: o.pricing.total, seller: o.sellerId, returnStatus: o.return.status,
            items: o.items.map(({ productId, variantId, name, variantName, image, quantity, price }) => ({ productId, variantId, name, variantName, image, quantity, price })),
        })),
    };
}

export async function getUserOrder(userId, orderId) {
    const order = must(
        await GroceryOrder.findOne({ _id: orderId, userId }).select('+dropOtp +return.otp')
            .populate('sellerId', 'shopName logo phone location address deletedAt')
            .populate('dispatch.deliveryPartnerId', RIDER_FIELDS)
            .populate('return.dispatch.deliveryPartnerId', RIDER_FIELDS)
            .lean(),
        'Order',
    );
    const settings = await getSettings();
    const windowEnds = order.deliveredAt ? new Date(order.deliveredAt.getTime() + settings.returnWindowHours * 3600 * 1000) : null;
    const reviewed = await GroceryReview.find({ userId, productId: { $in: order.items.map((i) => i.productId) } }).select('productId').lean();
    const done = new Set(reviewed.map((r) => String(r.productId)));
    const riderOnTheWay = [ACCEPTED, PACKED, OUT_FOR_DELIVERY].includes(order.status);
    const returning = [RETURN_STATUS.PICKUP_ASSIGNED].includes(order.return.status);
    return {
        _id: order._id, orderNumber: order.orderNumber, checkoutId: order.checkoutId, status: order.status, statusHistory: order.statusHistory,
        createdAt: order.createdAt, acceptBy: order.sellerDeadlineAt, deliveredAt: order.deliveredAt, cancelReason: order.cancelReason, cancelledBy: order.cancelledBy,
        etaLabel: settings.etaLabel,
        seller: { _id: order.sellerId._id, shopName: order.sellerId.shopName, logo: order.sellerId.logo, phone: order.sellerId.deletedAt ? '' : order.sellerId.phone, location: order.sellerId.deletedAt ? null : order.sellerId.location },
        address: order.address, instructions: order.instructions, pricing: order.pricing, payment: order.payment, refundedAmount: order.refundedAmount,
        items: order.items.map(({ commission, sellerEarning, ...item }) => ({ ...item, canReview: order.status === DELIVERED && !done.has(String(item.productId)) })),
        rider: riderOnTheWay ? riderView(order.dispatch.deliveryPartnerId) : null,
        // Shown once the rider has the goods, so the code is not shared by mistake earlier.
        deliveryOtp: order.status === OUT_FOR_DELIVERY ? order.dropOtp : '',
        canCancel: order.status === PLACED,
        canReturn: settings.returnsEnabled && order.status === DELIVERED && order.return.status === RETURN_STATUS.NONE
            && windowEnds > new Date() && order.items.some((i) => i.isReturnable),
        returnWindowEndsAt: windowEnds,
        return: order.return.status === RETURN_STATUS.NONE ? null : {
            status: order.return.status, items: order.return.items, reason: order.return.reason, images: order.return.images,
            refundAmount: order.return.refundAmount, note: order.return.note, requestedAt: order.return.requestedAt, refundedAt: order.return.refundedAt,
            rider: returning ? riderView(order.return.dispatch.deliveryPartnerId) : null,
            otp: returning ? order.return.otp : '',
        },
    };
}

/** Sends everyone on the tracking page a status change. */
export const emitTracking = (orderId, data) => emit(rooms.tracking(orderId), 'grocery_tracking', { orderId: String(orderId), ...data });
