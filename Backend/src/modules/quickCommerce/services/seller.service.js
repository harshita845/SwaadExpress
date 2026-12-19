import { GrocerySeller, GrocerySellerStaff, GrocerySellerWithdrawal, GroceryStaffActivity, GroceryStaffCash } from '../models/seller.model.js';
import { GroceryOrder } from '../models/order.model.js';
import { GroceryProduct } from '../models/catalog.model.js';
import { GroceryCampaign, GroceryCampaignEntry } from '../models/marketing.model.js';
import { GroceryPosBill } from '../models/pos.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { withTransaction, sessionOpts } from '../../../utils/dbTransaction.js';
import { addMoney, gtMoney, ltMoney, round2, subMoney } from '../../../utils/money.js';
import { OPEN_RETURN_STATUSES, ORDER_STATUS, RETURN_STATUS } from '../constants.js';
import { ConflictError, listPage, must, oid, searchRegex } from '../utils/http.js';
import { dateRange, startOfIstDay } from '../utils/time.js';
import { riderView } from './order.service.js';
import { getSettings } from './settings.service.js';
import { phoneInUse, publicSeller, setStaffPassword } from './sellerAuth.service.js';
import { notifyAdmins } from './notify.service.js';

export async function updateProfile(sellerId, { location, ...data }) {
    const seller = must(await GrocerySeller.findById(sellerId), 'Shop');
    seller.set(data);
    if (location) seller.location = { type: 'Point', coordinates: [location.lng, location.lat] };
    if (seller.status === 'rejected') {
        seller.status = 'pending'; // sent again after corrections
        notifyAdmins({ title: 'Seller applied again', body: seller.shopName });
    }
    await seller.save();
    return publicSeller(seller);
}

/* ---------- orders ---------- */

const RIDER = { path: 'dispatch.deliveryPartnerId', select: 'name phone profilePhoto vehicleType vehicleNumber' };

/** What the shop may see: its own money and the items, not the customer's full bill. */
function sellerOrderView(o) {
    return {
        _id: o._id, orderNumber: o.orderNumber, status: o.status, statusHistory: o.statusHistory, createdAt: o.createdAt, acceptBy: o.sellerDeadlineAt,
        packedAt: o.packedAt, deliveredAt: o.deliveredAt, cancelReason: o.cancelReason, cancelledBy: o.cancelledBy,
        customer: { name: o.address.name, area: [o.address.city, o.address.pincode].filter(Boolean).join(' ') },
        instructions: o.instructions, distanceKm: o.distanceKm, paymentMethod: o.payment.method,
        items: o.items.map(({ couponShare, ...item }) => item),
        subtotal: o.pricing.subtotal, commission: o.commission, earning: o.sellerEarning, reversal: o.sellerReversal, payoutAt: o.sellerPayoutAt,
        rider: riderView(o.dispatch.deliveryPartnerId), riderArrivedAt: o.dispatch.reachedPickupAt,
        return: o.return.status === 'none' ? null : { ...o.return, dispatch: undefined, riderPay: undefined },
    };
}

export async function listOrders(sellerId, query) {
    const filter = { sellerId, status: { $ne: ORDER_STATUS.PAYMENT_PENDING } };
    if (query.status) filter.status = { $in: String(query.status).split(',').filter((s) => s !== ORDER_STATUS.PAYMENT_PENDING) };
    if (query.returns === 'true') filter['return.status'] = query.returnStatus ? { $in: String(query.returnStatus).split(',') } : { $ne: 'none' };
    if (query.q) filter.orderNumber = searchRegex(query.q);
    if (query.from || query.to) {
        const { from, to } = dateRange(query);
        filter.createdAt = { $gte: from, $lte: to };
    }
    const page = await listPage(GroceryOrder, filter, query, { populate: RIDER });
    return { ...page, items: page.items.map(sellerOrderView) };
}

export const getOrder = async (sellerId, orderId) =>
    sellerOrderView(must(await GroceryOrder.findOne({ _id: orderId, sellerId, status: { $ne: ORDER_STATUS.PAYMENT_PENDING } }).populate(RIDER).lean(), 'Order'));

/* ---------- money ---------- */

/** Nothing is stored as a balance: it is added up from orders and withdrawals every time. */
export async function getBalances(sellerId, session = null) {
    const now = new Date();
    const [orders, withdrawals] = await Promise.all([
        GroceryOrder.aggregate([
            { $match: { sellerId: oid(sellerId), status: ORDER_STATUS.DELIVERED } },
            {
                $project: {
                    net: { $subtract: ['$sellerEarning', '$sellerReversal'] },
                    ready: { $and: [{ $lte: ['$sellerPayoutAt', now] }, { $not: [{ $in: ['$return.status', OPEN_RETURN_STATUSES] }] }] },
                },
            },
            { $group: { _id: '$ready', total: { $sum: '$net' } } },
        ]).session(session),
        GrocerySellerWithdrawal.aggregate([
            { $match: { sellerId: oid(sellerId), status: { $in: ['pending', 'approved'] } } },
            { $group: { _id: '$status', total: { $sum: '$amount' } } },
        ]).session(session),
    ]);
    const pick = (rows, key) => round2(rows.find((r) => r._id === key)?.total || 0);
    const cleared = pick(orders, true);
    const onHold = pick(orders, false);
    const withdrawn = pick(withdrawals, 'approved');
    const pending = pick(withdrawals, 'pending');
    return { totalEarned: addMoney(cleared, onHold), onHold, withdrawn, pending, available: Math.max(0, subMoney(cleared, addMoney(withdrawn, pending))) };
}

export async function requestWithdrawal(sellerId, { amount, idempotencyKey }) {
    const settings = await getSettings();
    if (ltMoney(amount, settings.minSellerWithdrawal)) throw new ValidationError(`The smallest withdrawal is ₹${settings.minSellerWithdrawal}`);
    const previous = idempotencyKey && await GrocerySellerWithdrawal.findOne({ sellerId, idempotencyKey }).lean();
    if (previous) return previous;
    const withdrawal = await withTransaction(async (session) => {
        // Both of two requests at once change this row, so the second waits and sees the first.
        const seller = await GrocerySeller.findByIdAndUpdate(sellerId, { $inc: { payoutSeq: 1 } }, { new: true, ...sessionOpts(session) }).lean();
        if (!seller.bank?.accountNumber && !seller.bank?.upiId) throw new ValidationError('Add your bank account or UPI ID first');
        const { available } = await getBalances(sellerId, session);
        if (gtMoney(amount, available)) throw new ValidationError(`You can withdraw up to ₹${available}`);
        const [row] = await GrocerySellerWithdrawal.create([{ sellerId, amount, bank: seller.bank, idempotencyKey }], sessionOpts(session));
        return row.toObject();
    });
    notifyAdmins({ title: 'Seller withdrawal request', body: `₹${withdrawal.amount}` });
    return withdrawal;
}

export const listWithdrawals = (filter, query) => listPage(GrocerySellerWithdrawal, {
    ...filter, ...(query.status ? { status: String(query.status) } : {}),
}, query, filter.sellerId ? {} : { populate: { path: 'sellerId', select: 'shopName ownerName phone' } });

export async function listEarnings(sellerId, query) {
    const { from, to } = dateRange(query);
    const page = await listPage(GroceryOrder, { sellerId, status: ORDER_STATUS.DELIVERED, deliveredAt: { $gte: from, $lte: to } }, query, {
        sort: { deliveredAt: -1 }, select: 'orderNumber deliveredAt pricing.subtotal commission sellerEarning sellerReversal sellerPayoutAt return.status',
    });
    const now = new Date();
    return {
        ...page, from, to,
        items: page.items.map((o) => ({
            _id: o._id, orderNumber: o.orderNumber, deliveredAt: o.deliveredAt, sales: o.pricing.subtotal, commission: o.commission, reversal: o.sellerReversal,
            earning: subMoney(o.sellerEarning, o.sellerReversal), payoutAt: o.sellerPayoutAt,
            state: o.sellerPayoutAt <= now && !OPEN_RETURN_STATUSES.includes(o.return.status) ? 'ready' : 'on_hold',
        })),
    };
}

/* ---------- dashboard ---------- */

export async function waiting(sellerId, permissions) {
    if (!permissions.includes('orders')) return { orders: 0, returns: 0 };
    const [orders, returns] = await Promise.all([
        GroceryOrder.countDocuments({ sellerId, status: ORDER_STATUS.PLACED }),
        GroceryOrder.countDocuments({ sellerId, 'return.status': { $in: [RETURN_STATUS.REQUESTED, RETURN_STATUS.DROPPED] } }),
    ]);
    return { orders, returns };
}

export async function dashboard(sellerId) {
    const today = startOfIstDay();
    const weekAgo = new Date(today.getTime() - 6 * 24 * 3600 * 1000);
    const id = oid(sellerId);
    const [byStatus, todayRow, days, top, productCount, lowStock, outOfStock, counter, balances] = await Promise.all([
        GroceryOrder.aggregate([{ $match: { sellerId: id, status: { $ne: ORDER_STATUS.PAYMENT_PENDING } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
        GroceryOrder.aggregate([
            { $match: { sellerId: id, createdAt: { $gte: today }, status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.PAYMENT_PENDING] } } },
            { $group: { _id: null, orders: { $sum: 1 }, sales: { $sum: '$pricing.subtotal' } } },
        ]),
        GroceryOrder.aggregate([
            { $match: { sellerId: id, status: ORDER_STATUS.DELIVERED, deliveredAt: { $gte: weekAgo } } },
            { $group: { _id: { $dateToString: { date: '$deliveredAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, orders: { $sum: 1 }, sales: { $sum: '$pricing.subtotal' }, earning: { $sum: '$sellerEarning' } } },
            { $sort: { _id: 1 } },
        ]),
        GroceryProduct.find({ sellerId: id, isDeleted: false, soldCount: { $gt: 0 } }).sort({ soldCount: -1 }).limit(5).select('name images soldCount totalStock minPrice').lean(),
        GroceryProduct.countDocuments({ sellerId: id, isDeleted: false }),
        GroceryProduct.countDocuments({
            sellerId: id, isDeleted: false,
            $expr: { $anyElementTrue: { $map: { input: '$variants', as: 'v', in: { $and: [{ $gt: ['$$v.stock', 0] }, { $lte: ['$$v.stock', '$$v.lowStockAt'] }] } } } },
        }),
        GroceryProduct.countDocuments({ sellerId: id, isDeleted: false, totalStock: { $lte: 0 } }),
        GroceryPosBill.aggregate([
            { $match: { sellerId: id, status: 'completed', billedAt: { $gte: today } } }, { $group: { _id: null, bills: { $sum: 1 }, sales: { $sum: '$total' } } },
        ]),
        getBalances(sellerId),
    ]);
    return {
        orders: Object.fromEntries(byStatus.map((r) => [r._id, r.count])),
        today: { orders: todayRow[0]?.orders || 0, sales: round2(todayRow[0]?.sales || 0), counterBills: counter[0]?.bills || 0, counterSales: round2(counter[0]?.sales || 0) },
        last7Days: days.map((d) => ({ date: d._id, orders: d.orders, sales: round2(d.sales), earning: round2(d.earning) })),
        topProducts: top, products: { total: productCount, lowStock, outOfStock }, balances,
    };
}

/* ---------- staff ---------- */

export const listStaff = (sellerId) => GrocerySellerStaff.find({ sellerId }).sort({ createdAt: -1 }).lean();

export async function saveStaff(sellerId, staffId, { password, ...data }) {
    const staff = staffId ? must(await GrocerySellerStaff.findOne({ _id: staffId, sellerId }), 'Staff member') : new GrocerySellerStaff({ sellerId });
    if (!staffId && !password) throw new ValidationError('Set a password for this person');
    if (data.phone && data.phone !== staff.phone && await phoneInUse(data.phone)) throw new ConflictError('This number already has a seller account');
    staff.set(data);
    if (password && staffId) await setStaffPassword(staff, password);
    else {
        if (password) staff.password = password;
        await staff.save();
    }
    const { password: hidden, ...view } = staff.toObject();
    return view;
}

export async function deleteStaff(sellerId, staffId) {
    const removed = await GrocerySellerStaff.deleteOne({ _id: staffId, sellerId });
    must(removed.deletedCount, 'Staff member');
    return { deleted: true };
}

export const staffActivity = (sellerId, query) =>
    listPage(GroceryStaffActivity, { sellerId, ...(query.staffId ? { staffId: oid(query.staffId) } : {}) }, query, { size: 50 });

/** Cash each staff member took at the counter, less what they have handed over. */
export async function staffCash(sellerId) {
    const id = oid(sellerId);
    const [staff, taken, given] = await Promise.all([
        GrocerySellerStaff.find({ sellerId }).select('name phone roleName isActive').lean(),
        GroceryPosBill.aggregate([
            { $match: { sellerId: id, staffId: { $ne: null }, status: 'completed' } }, { $unwind: '$payments' },
            { $match: { 'payments.mode': 'cash' } }, { $group: { _id: '$staffId', total: { $sum: '$payments.amount' } } },
        ]),
        GroceryStaffCash.aggregate([{ $match: { sellerId: id } }, { $group: { _id: '$staffId', total: { $sum: '$amount' } } }]),
    ]);
    const sum = (rows, staffId) => round2(rows.find((r) => String(r._id) === String(staffId))?.total || 0);
    return staff.map((s) => {
        const collected = sum(taken, s._id);
        const handedOver = sum(given, s._id);
        return { ...s, collected, handedOver, withStaff: subMoney(collected, handedOver) };
    });
}

export async function recordStaffCash(sellerId, { staffId, amount, note }) {
    const row = (await staffCash(sellerId)).find((s) => String(s._id) === String(staffId));
    must(row, 'Staff member');
    if (gtMoney(amount, row.withStaff)) throw new ValidationError(`${row.name} is holding ₹${row.withStaff}`);
    return GroceryStaffCash.create({ sellerId, staffId, amount, note });
}

/* ---------- campaigns ---------- */

export async function openCampaigns(sellerId) {
    const campaigns = await GroceryCampaign.find({ status: 'published', endsAt: { $gt: new Date() } }).sort({ startsAt: 1 }).lean();
    const entries = await GroceryCampaignEntry.find({ sellerId, campaignId: { $in: campaigns.map((c) => c._id) } }).lean();
    const byCampaign = new Map(entries.map((e) => [String(e.campaignId), e]));
    return campaigns.map((c) => {
        const entry = byCampaign.get(String(c._id));
        return { ...c, canJoin: c.joinBy > new Date(), entry: entry ? { status: entry.status, productIds: entry.productIds } : null };
    });
}

export async function answerCampaign(sellerId, campaignId, { join, productIds }) {
    const campaign = must(await GroceryCampaign.findOne({ _id: campaignId, status: 'published' }).lean(), 'Campaign');
    // Taking products out stays possible after the closing date; adding does not.
    if (join && campaign.joinBy <= new Date()) throw new ValidationError('The time to join this campaign is over');
    let ids = [];
    if (join) {
        const products = await GroceryProduct.find({ _id: { $in: productIds }, sellerId, isDeleted: false, approvalStatus: 'approved' }).select('headerId categoryId subcategoryId').lean();
        const allowed = new Set(campaign.categoryIds.map(String));
        ids = products.filter((p) => !allowed.size || [p.headerId, p.categoryId, p.subcategoryId].some((id) => id && allowed.has(String(id)))).map((p) => p._id);
        if (!ids.length) throw new ValidationError('Choose products that this campaign allows');
    }
    return GroceryCampaignEntry.findOneAndUpdate(
        { campaignId, sellerId }, { $set: { status: join ? 'joined' : 'declined', productIds: ids } }, { upsert: true, new: true },
    ).lean();
}
