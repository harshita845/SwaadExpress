import { GroceryOrder } from '../models/order.model.js';
import { recordTransaction } from '../../../core/payments/transaction.service.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { withTransaction, sessionOpts } from '../../../utils/dbTransaction.js';
import { addMoney, fromPaise, isPositiveMoney, subMoney, toPaise } from '../../../utils/money.js';
import { logger } from '../../../utils/logger.js';
import { ORDER_STATUS, RETURN_STATUS } from '../constants.js';
import { ConflictError, must, oid } from '../utils/http.js';
import { changeStock } from './stock.service.js';
import { checkOtp, jobDetail } from './delivery.service.js';
import { sendOffers } from './dispatch.service.js';
import { newOtp } from './order.service.js';
import { notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';

const R = RETURN_STATUS;
/** A shop that says nothing about returned goods has accepted them after this long. */
const SHOP_CHECK_HOURS = 24;

const share = (amount, part, whole) => fromPaise(Math.round((toPaise(amount) * part) / whole));

const moveReturn = (filter, from, set, session = null) => GroceryOrder.findOneAndUpdate(
    { ...filter, 'return.status': { $in: from } }, { $set: set }, { new: true, ...sessionOpts(session) },
).lean();

const tell = (order, title, body, ...owners) => Promise.all(owners.map((ownerType) => notify({
    ownerType, ownerId: ownerType === 'USER' ? order.userId : order.sellerId, orderId: order._id, title, body: `${order.orderNumber}: ${body}`,
    data: { returnStatus: order.return.status },
})));

export async function requestReturn(userId, orderId, { items, reason, images }) {
    const order = must(await GroceryOrder.findOne({ _id: orderId, userId }).lean(), 'Order');
    const settings = await getSettings();
    if (order.status !== ORDER_STATUS.DELIVERED) throw new ValidationError('Only a delivered order can be returned');
    if (!settings.returnsEnabled || Date.now() > order.deliveredAt.getTime() + settings.returnWindowHours * 3600 * 1000) {
        throw new ValidationError('The return period for this order is over');
    }
    const seen = new Set();
    const rows = items.map(({ itemId, quantity }) => {
        const item = order.items.find((i) => String(i._id) === String(itemId));
        if (!item || seen.has(String(itemId))) throw new ValidationError('Choose items from this order');
        seen.add(String(itemId));
        if (!item.isReturnable) throw new ValidationError(`${item.name} cannot be returned`);
        if (quantity > item.quantity) throw new ValidationError(`You bought ${item.quantity} of ${item.name}`);
        // The refund is what was paid for the item: its price less its part of the coupon.
        return { itemId: item._id, quantity, refund: share(subMoney(item.lineTotal, item.couponShare), quantity, item.quantity) };
    });
    const updated = await moveReturn({ _id: order._id, userId: oid(userId) }, [R.NONE], {
        'return.status': R.REQUESTED, 'return.items': rows, 'return.reason': reason, 'return.images': images,
        'return.refundAmount': addMoney(0, ...rows.map((r) => r.refund)), 'return.riderPay': settings.returnPickupPay, 'return.requestedAt': new Date(),
    });
    if (!updated) throw new ConflictError('A return was already requested for this order');
    await tell(updated, 'Return requested', reason, 'SELLER');
    notifyAdmins({ title: 'Grocery return requested', body: `${order.orderNumber}: ${reason}`, orderId: order._id });
    return updated.return;
}

export async function approveReturn(orderId, filter = {}) {
    const order = await moveReturn({ _id: orderId, ...filter }, [R.REQUESTED], {
        'return.status': R.APPROVED, 'return.decidedAt': new Date(), 'return.otp': newOtp(),
        'return.dispatch.status': 'searching', 'return.dispatch.attempt': 0, 'return.dispatch.nextAttemptAt': new Date(),
    });
    if (!order) throw new ConflictError('This return is not waiting for an answer');
    await tell(order, 'Return approved', 'A rider will come to collect the items.', 'USER');
    sendOffers('return', order._id).catch((err) => logger.warn(`Return offers failed for ${order._id}: ${err.message}`));
    return order;
}

export async function rejectReturn(orderId, note, filter = {}) {
    const order = await moveReturn({ _id: orderId, ...filter }, [R.REQUESTED], {
        'return.status': R.REJECTED, 'return.decidedAt': new Date(), 'return.note': note,
    });
    if (!order) throw new ConflictError('This return is not waiting for an answer');
    await tell(order, 'Return not accepted', note, 'USER');
    return order;
}

/* ---------- rider ---------- */

const withRider = (riderId, orderId) => ({ _id: oid(orderId), 'return.dispatch.status': 'accepted', 'return.dispatch.deliveryPartnerId': oid(riderId) });

export async function collectReturn(riderId, orderId, { otp }) {
    const filter = { ...withRider(riderId, orderId), 'return.status': R.PICKUP_ASSIGNED };
    if (!(await GroceryOrder.exists(filter))) throw new ConflictError('This return is not waiting for pickup');
    await checkOtp(filter, 'return.otp', 'return.otpAttempts', otp);
    const order = await moveReturn(withRider(riderId, orderId), [R.PICKUP_ASSIGNED], {
        'return.status': R.PICKED_UP, 'return.dispatch.pickedUpAt': new Date(), 'return.otp': '',
    });
    if (!order) throw new ConflictError('This return was just changed. Please refresh');
    await tell(order, 'Return picked up', 'The rider has the items.', 'USER', 'SELLER');
    return jobDetail(riderId, 'return', orderId);
}

export async function dropReturn(riderId, orderId) {
    const now = new Date();
    const order = await moveReturn(withRider(riderId, orderId), [R.PICKED_UP], {
        'return.status': R.DROPPED, 'return.riderPayEarned': true, 'return.dispatch.reachedDropAt': now,
    });
    if (!order) throw new ConflictError('Collect the items from the customer first');
    await tell(order, 'Returned items are at your shop', `Check them within ${SHOP_CHECK_HOURS} hours.`, 'SELLER');
    return jobDetail(riderId, 'return', orderId);
}

/* ---------- the shop's check and the refund ---------- */

/** Refund to the wallet, take back the shop's earning and restock what can be sold again. */
export async function completeReturn(orderId, { restock = [], byRole, from = [R.DROPPED], filter = {}, by = {} }) {
    const result = await withTransaction(async (session) => {
        const now = new Date();
        const order = await moveReturn({ _id: orderId, ...filter }, from, { 'return.status': R.REFUNDED, 'return.refundedAt': now }, session);
        if (!order) return null;
        const wanted = new Map(restock.map((r) => [String(r.itemId), r.quantity]));
        let reversal = 0;
        const rows = [];
        for (const row of order.return.items) {
            const item = order.items.find((i) => String(i._id) === String(row.itemId));
            reversal = addMoney(reversal, share(item.sellerEarning, row.quantity, item.quantity));
            const back = Math.min(row.quantity, wanted.get(String(row.itemId)) || 0);
            rows.push({ ...row, restockQuantity: back });
            if (back > 0) {
                await changeStock({
                    sellerId: order.sellerId, productId: item.productId, variantId: item.variantId, change: back, reason: 'return', referenceId: order._id, by,
                }, session);
            }
        }
        if (isPositiveMoney(order.return.refundAmount)) {
            await recordTransaction({
                entityId: order.userId, type: 'credit', amount: order.return.refundAmount, category: 'order_refund', module: 'grocery',
                description: `Refund for items returned from ${order.orderNumber}`, idempotencyKey: `grocery_return:${order._id}`,
                metadata: { groceryOrderId: String(order._id), orderNumber: order.orderNumber }, session,
            });
        }
        return GroceryOrder.findByIdAndUpdate(order._id, {
            $set: { 'return.items': rows, sellerReversal: reversal, refundedAmount: addMoney(order.refundedAmount, order.return.refundAmount) },
        }, { new: true, ...sessionOpts(session) }).lean();
    });
    if (!result) throw new ConflictError('This return is not ready to be refunded');
    await tell(result, 'Refund added to your wallet', `₹${result.return.refundAmount} for your returned items.`, 'USER');
    if (byRole !== 'SELLER') await tell(result, 'Return completed', 'The customer has been refunded.', 'SELLER');
    return result;
}

export async function disputeReturn(sellerId, orderId, note) {
    const order = await moveReturn({ _id: orderId, sellerId: oid(sellerId) }, [R.DROPPED], { 'return.status': R.DISPUTED, 'return.note': note });
    if (!order) throw new ConflictError('Only items waiting for your check can be disputed');
    notifyAdmins({ title: 'Shop disputes a return', body: `${order.orderNumber}: ${note}`, orderId: order._id, push: true });
    return order;
}

/** Admin: decides a disputed return, or closes one that is stuck. */
export async function settleReturn(orderId, { refund, note }) {
    if (refund) return completeReturn(orderId, { byRole: 'ADMIN', from: [R.REQUESTED, R.APPROVED, R.DROPPED, R.DISPUTED] });
    const order = await moveReturn({ _id: orderId }, [R.REQUESTED, R.APPROVED, R.DROPPED, R.DISPUTED], { 'return.status': R.REJECTED, 'return.note': note, 'return.decidedAt': new Date() });
    if (!order) throw new ConflictError('This return cannot be closed right now');
    await tell(order, 'Return not accepted', note || 'The return was not accepted.', 'USER', 'SELLER');
    return order;
}

/** Job: refunds returns the shop received but never checked. */
export async function sweepReturns() {
    const before = new Date(Date.now() - SHOP_CHECK_HOURS * 3600 * 1000);
    const waiting = await GroceryOrder.find({ 'return.status': R.DROPPED, 'return.dispatch.reachedDropAt': { $lte: before } }).select('_id').limit(50).lean();
    for (const { _id } of waiting) {
        try {
            await completeReturn(_id, { byRole: 'SYSTEM' });
        } catch (err) {
            if (!(err instanceof ConflictError)) logger.error(`Return refund failed for ${_id}: ${err.message}`);
        }
    }
}
