import mongoose from 'mongoose';
import { GroceryOrder } from '../models/order.model.js';
import { ORDER_STATUS, RIDER_ACTIVE_STATUSES, RIDER_ACTIVE_RETURN_STATUSES } from '../constants.js';
import { round2 } from '../../../utils/money.js';

/**
 * What grocery adds to a rider's workload, cash and earnings. The food module calls this so both
 * kinds of order share one order limit and one cash total. With no grocery orders every function
 * returns zero, which leaves the food numbers untouched.
 */
const activeDelivery = { 'dispatch.status': 'accepted', status: { $in: RIDER_ACTIVE_STATUSES } };
const activeReturn = { 'return.dispatch.status': 'accepted', 'return.status': { $in: RIDER_ACTIVE_RETURN_STATUSES } };

export async function countActiveGroceryJobs(partnerId) {
    const [deliveries, returns] = await Promise.all([
        GroceryOrder.countDocuments({ ...activeDelivery, 'dispatch.deliveryPartnerId': partnerId }),
        GroceryOrder.countDocuments({ ...activeReturn, 'return.dispatch.deliveryPartnerId': partnerId }),
    ]);
    return deliveries + returns;
}

/** Map of rider id (string) to active grocery jobs, only for riders who have one. */
export async function getActiveGroceryJobCounts() {
    const group = (match, field) => GroceryOrder.aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
    const rows = await Promise.all([
        group(activeDelivery, 'dispatch.deliveryPartnerId'),
        group(activeReturn, 'return.dispatch.deliveryPartnerId'),
    ]);
    const counts = new Map();
    for (const { _id, count } of rows.flat()) {
        if (_id) counts.set(String(_id), (counts.get(String(_id)) || 0) + count);
    }
    return counts;
}

export async function getGroceryRiderMoney(partnerId) {
    const id = new mongoose.Types.ObjectId(String(partnerId));
    const [deliveries, returns] = await Promise.all([
        GroceryOrder.aggregate([
            { $match: { 'dispatch.deliveryPartnerId': id, status: ORDER_STATUS.DELIVERED } },
            {
                $group: {
                    _id: null,
                    earned: { $sum: '$riderEarning' },
                    cash: { $sum: { $cond: [{ $eq: ['$payment.method', 'cod'] }, '$pricing.payable', 0] } },
                },
            },
        ]),
        GroceryOrder.aggregate([
            { $match: { 'return.dispatch.deliveryPartnerId': id, 'return.riderPayEarned': true } },
            { $group: { _id: null, earned: { $sum: '$return.riderPay' } } },
        ]),
    ]);
    return {
        earned: round2((deliveries[0]?.earned || 0) + (returns[0]?.earned || 0)),
        cashCollected: round2(deliveries[0]?.cash || 0),
    };
}

/**
 * Grocery earnings and finished jobs (deliveries + paid return pickups) in a date range, for the
 * food earnings summary. `range` is { start, end }, or null for all time.
 */
export async function getGroceryRiderEarningsInRange(partnerId, range) {
    const id = new mongoose.Types.ObjectId(String(partnerId));
    const within = range ? { $gte: range.start, $lte: range.end } : null;
    const [deliveries, returns] = await Promise.all([
        GroceryOrder.aggregate([
            { $match: { 'dispatch.deliveryPartnerId': id, status: ORDER_STATUS.DELIVERED, ...(within && { deliveredAt: within }) } },
            { $group: { _id: null, jobs: { $sum: 1 }, earned: { $sum: '$riderEarning' } } },
        ]),
        GroceryOrder.aggregate([
            { $match: { 'return.dispatch.deliveryPartnerId': id, 'return.riderPayEarned': true, ...(within && { 'return.dispatch.reachedDropAt': within }) } },
            { $group: { _id: null, jobs: { $sum: 1 }, earned: { $sum: '$return.riderPay' } } },
        ]),
    ]);
    return {
        earned: round2((deliveries[0]?.earned || 0) + (returns[0]?.earned || 0)),
        jobs: (deliveries[0]?.jobs || 0) + (returns[0]?.jobs || 0),
    };
}
