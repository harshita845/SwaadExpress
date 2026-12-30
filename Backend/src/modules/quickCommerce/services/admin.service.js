import { GrocerySeller, GrocerySellerStaff, GrocerySellerWithdrawal, GroceryStaffActivity, GroceryStaffCash } from '../models/seller.model.js';
import { GroceryCheckout, GroceryOrder } from '../models/order.model.js';
import { GroceryBrand, GroceryProduct, GroceryStockMovement } from '../models/catalog.model.js';
import { GroceryCart, GroceryNotification, GroceryReview, GroceryTicket } from '../models/customer.model.js';
import { GroceryCampaign, GroceryCampaignEntry, GroceryHomeSection } from '../models/marketing.model.js';
import { FoodDeliveryPartner } from '../../food/delivery/models/deliveryPartner.model.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { getCapacityFullDeliveryPartnerIds } from '../../food/orders/services/order-dispatch.service.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { round2 } from '../../../utils/money.js';
import { ORDER_STATUS } from '../constants.js';
import { ConflictError, idList, listPage, must, oid, searchRegex } from '../utils/http.js';
import { dateRange, startOfIstDay } from '../utils/time.js';
import { sellerPoint, straightKm } from './pricing.service.js';
import { jobOf } from './dispatch.service.js';
import { listTickets } from './customer.service.js';
import { getBalances } from './seller.service.js';
import { phoneInUse, publicSeller } from './sellerAuth.service.js';
import { notify } from './notify.service.js';

/* ---------- sellers ---------- */

const HIDDEN = '-fcmTokens -fcmTokenMobile -pushDevices -payoutSeq';

export function listSellers(query) {
    const filter = {};
    if (query.status) filter.status = String(query.status);
    if (query.isActive) filter.isActive = query.isActive === 'true';
    if (query.ids) filter._id = { $in: idList(query.ids) };
    if (query.q) {
        const q = searchRegex(query.q);
        filter.$or = [{ shopName: q }, { ownerName: q }, { phone: q }];
    }
    // Bank details and documents are only on the seller's own page: this list also fills pickers.
    return listPage(GrocerySeller, filter, query, { select: `${HIDDEN} -bank -documents` });
}

export async function sellerDetail(sellerId) {
    const seller = must(await GrocerySeller.findById(sellerId).select(HIDDEN).lean(), 'Seller');
    const [balances, productCount, orders] = await Promise.all([
        getBalances(sellerId),
        GroceryProduct.countDocuments({ sellerId, isDeleted: false }),
        GroceryOrder.aggregate([
            { $match: { sellerId: oid(sellerId), status: { $ne: ORDER_STATUS.PAYMENT_PENDING } } },
            { $group: { _id: '$status', count: { $sum: 1 }, sales: { $sum: '$pricing.subtotal' } } },
        ]),
    ]);
    return { seller, balances, productCount, orders: orders.map((o) => ({ status: o._id, count: o.count, sales: round2(o.sales) })) };
}

export async function createSeller({ location, ...data }, adminId) {
    if (await phoneInUse(data.phone)) throw new ConflictError('This number already has a seller account');
    const seller = await GrocerySeller.create({
        ...data, location: { type: 'Point', coordinates: [location.lng, location.lat] }, status: 'approved', reviewedAt: new Date(), reviewedBy: adminId,
    });
    return publicSeller(seller);
}

export async function updateSeller(sellerId, { location, ...changes }) {
    if (changes.phone) {
        const current = must(await GrocerySeller.findById(sellerId).select('phone').lean(), 'Seller');
        if (changes.phone !== current.phone && await phoneInUse(changes.phone)) {
            throw new ConflictError('Another account already uses this mobile number');
        }
    }
    const set = { ...changes, ...(location ? { location: { type: 'Point', coordinates: [location.lng, location.lat] } } : {}) };
    return must(await GrocerySeller.findByIdAndUpdate(sellerId, { $set: set }, { new: true, runValidators: true }).select(HIDDEN).lean(), 'Seller');
}

export async function deleteSeller(sellerId) {
    const seller = must(await GrocerySeller.findById(sellerId).select('_id').lean(), 'Seller');
    const [hasOrders, hasWithdrawals] = await Promise.all([
        GroceryOrder.exists({ sellerId: seller._id }),
        GrocerySellerWithdrawal.exists({ sellerId: seller._id }),
    ]);
    if (hasOrders || hasWithdrawals) {
        throw new ValidationError('This seller has orders or payouts and cannot be deleted. Switch the seller off instead.');
    }
    await Promise.all([
        GrocerySeller.deleteOne({ _id: seller._id }),
        GrocerySellerStaff.deleteMany({ sellerId: seller._id }),
        GroceryStaffActivity.deleteMany({ sellerId: seller._id }),
        GroceryStaffCash.deleteMany({ sellerId: seller._id }),
        GroceryProduct.deleteMany({ sellerId: seller._id }),
        GroceryStockMovement.deleteMany({ sellerId: seller._id }),
        GroceryCampaignEntry.deleteMany({ sellerId: seller._id }),
        GroceryCampaign.updateMany({ sellerIds: seller._id }, { $pull: { sellerIds: seller._id } }),
        GroceryNotification.deleteMany({ ownerType: 'SELLER', ownerId: seller._id }),
        GroceryReview.deleteMany({ sellerId: seller._id }),
        GroceryTicket.deleteMany({ sellerId: seller._id }),
        GroceryCart.updateMany({ 'items.sellerId': seller._id }, { $pull: { items: { sellerId: seller._id } } }),
    ]);
    return { deleted: true };
}

export async function reviewSeller(sellerId, { status, reason }, adminId) {
    if (status === 'rejected' && !reason) throw new ValidationError('Tell the seller why');
    const seller = must(await GrocerySeller.findByIdAndUpdate(sellerId, {
        $set: { status, rejectionReason: status === 'rejected' ? reason : '', reviewedAt: new Date(), reviewedBy: adminId },
    }, { new: true }).select(HIDDEN).lean(), 'Seller');
    await notify({
        ownerType: 'SELLER', ownerId: seller._id, type: 'grocery_account', title: status === 'approved' ? 'Your shop is approved' : 'Your shop was not approved',
        body: status === 'approved' ? 'You can now add products and take orders.' : reason,
    });
    return seller;
}

export async function processWithdrawal(withdrawalId, { status, reference, note }, adminId) {
    if (status === 'approved' && !reference) throw new ValidationError('Enter the payment reference');
    const row = await GrocerySellerWithdrawal.findOneAndUpdate(
        { _id: withdrawalId, status: 'pending' },
        { $set: { status, reference: reference || '', note: note || '', processedBy: adminId, processedAt: new Date() } },
        { new: true },
    ).lean();
    if (!row) throw new ConflictError('This request was already handled');
    await notify({
        ownerType: 'SELLER', ownerId: row.sellerId, type: 'grocery_withdrawal', title: status === 'approved' ? 'Withdrawal paid' : 'Withdrawal not approved',
        body: status === 'approved' ? `₹${row.amount} has been sent. Reference: ${reference}` : note || `₹${row.amount} is back in your balance.`,
    });
    return row;
}

/* ---------- orders ---------- */

const PEOPLE = [
    { path: 'userId', select: 'name phone' },
    { path: 'sellerId', select: 'shopName phone' },
    { path: 'dispatch.deliveryPartnerId', select: 'name phone' },
];

/** Accepted by the shop, still looking for a rider. A cancelled order keeps its old search state. */
const NO_RIDER = { status: { $in: [ORDER_STATUS.ACCEPTED, ORDER_STATUS.PACKED] }, 'dispatch.status': 'searching' };

export async function listOrders(query) {
    const filter = {};
    if (query.status) filter.status = { $in: String(query.status).split(',') };
    if (query.sellerId) filter.sellerId = oid(query.sellerId);
    if (query.userId) filter.userId = oid(query.userId);
    if (query.deliveryPartnerId) filter['dispatch.deliveryPartnerId'] = oid(query.deliveryPartnerId);
    if (query.paymentMethod) filter['payment.method'] = String(query.paymentMethod);
    if (query.returnStatus) filter['return.status'] = { $in: String(query.returnStatus).split(',') };
    if (query.returns === 'true' && !query.returnStatus) filter['return.status'] = { $ne: 'none' };
    if (query.unassigned === 'true') Object.assign(filter, NO_RIDER);
    if (query.from || query.to) {
        const { from, to } = dateRange(query);
        filter.createdAt = { $gte: from, $lte: to };
    }
    if (query.q) {
        const q = searchRegex(query.q);
        const users = await FoodUser.find({ $or: [{ phone: q }, { name: q }] }).select('_id').limit(100).lean();
        filter.$or = [{ orderNumber: q }, { 'address.phone': q }, { userId: { $in: users.map((u) => u._id) } }];
    }
    return listPage(GroceryOrder, filter, query, { populate: PEOPLE });
}

export async function orderDetail(orderId) {
    const order = must(await GroceryOrder.findById(orderId).populate([...PEOPLE, { path: 'return.dispatch.deliveryPartnerId', select: 'name phone' }]).lean(), 'Order');
    const checkout = await GroceryCheckout.findById(order.checkoutId).lean();
    return { order, checkout };
}

/** Online riders for assigning by hand, nearest to the pickup first. */
export async function ridersForOrder(orderId, kind) {
    jobOf(kind);
    const order = must(await GroceryOrder.findById(orderId).select('sellerId address').lean(), 'Order');
    const seller = must(await GrocerySeller.findById(order.sellerId).select('location').lean(), 'Seller');
    const point = kind === 'return' ? order.address : sellerPoint(seller);
    const [full, riders] = await Promise.all([
        getCapacityFullDeliveryPartnerIds(),
        FoodDeliveryPartner.find({ status: 'approved', availabilityStatus: 'online' }).select('name phone vehicleType vehicleNumber lastLat lastLng').limit(500).lean(),
    ]);
    return riders.map(({ lastLat, lastLng, ...rider }) => {
        const km = lastLat == null || lastLng == null ? null : straightKm(point, { lat: lastLat, lng: lastLng });
        return { ...rider, distanceKm: km === null ? null : Math.round(km * 10) / 10, isFull: full.has(String(rider._id)) };
    }).sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
}

/* ---------- dashboard and reports ---------- */

/** What the platform keeps is worked out from the delivered orders themselves. */
const moneyGroup = {
    orders: { $sum: 1 },
    sales: { $sum: '$pricing.subtotal' },
    customerPaid: { $sum: '$pricing.total' },
    couponCost: { $sum: '$pricing.couponDiscount' },
    commission: { $sum: '$commission' },
    fees: { $sum: { $add: ['$pricing.deliveryFee', '$pricing.handlingFee', '$pricing.platformFee'] } },
    tips: { $sum: '$pricing.tip' },
    sellerPay: { $sum: { $subtract: ['$sellerEarning', '$sellerReversal'] } },
    riderPay: { $sum: { $add: ['$riderEarning', { $cond: ['$return.riderPayEarned', '$return.riderPay', 0] }] } },
    returnRefunds: { $sum: { $cond: [{ $eq: ['$return.status', 'refunded'] }, '$return.refundAmount', 0] } },
};
const finishMoney = (row = {}) => {
    const out = Object.fromEntries(Object.keys(moneyGroup).map((key) => [key, key === 'orders' ? row.orders || 0 : round2(row[key] || 0)]));
    return { ...out, platformProfit: round2(out.customerPaid - out.returnRefunds - out.sellerPay - out.riderPay) };
};

export async function salesReport(query) {
    const { from, to } = dateRange(query);
    const match = { status: ORDER_STATUS.DELIVERED, deliveredAt: { $gte: from, $lte: to }, ...(query.sellerId ? { sellerId: oid(query.sellerId) } : {}) };
    const [total, days, sellers] = await Promise.all([
        GroceryOrder.aggregate([{ $match: match }, { $group: { _id: null, ...moneyGroup } }]),
        GroceryOrder.aggregate([
            { $match: match }, { $group: { _id: { $dateToString: { date: '$deliveredAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, ...moneyGroup } }, { $sort: { _id: 1 } },
        ]),
        GroceryOrder.aggregate([
            { $match: match }, { $group: { _id: '$sellerId', ...moneyGroup } }, { $sort: { sales: -1 } }, { $limit: 200 },
            { $lookup: { from: GrocerySeller.collection.name, localField: '_id', foreignField: '_id', as: 'seller' } },
        ]),
    ]);
    return {
        from, to, summary: finishMoney(total[0]),
        days: days.map((d) => ({ date: d._id, ...finishMoney(d) })),
        sellers: sellers.map((s) => ({ sellerId: s._id, shopName: s.seller[0]?.shopName || '', ...finishMoney(s) })),
    };
}

/** Everything that is waiting for an admin; also the numbers on the menu. */
export async function waiting() {
    const [products, sellers, withdrawals, reviews, tickets, returns, unassigned] = await Promise.all([
        GroceryProduct.countDocuments({ isDeleted: false, approvalStatus: 'pending' }),
        GrocerySeller.countDocuments({ status: 'pending' }),
        GrocerySellerWithdrawal.aggregate([{ $match: { status: 'pending' } }, { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
        GroceryReview.countDocuments({ status: 'pending' }),
        GroceryTicket.countDocuments({ status: { $ne: 'closed' } }),
        GroceryOrder.countDocuments({ 'return.status': { $in: ['requested', 'disputed'] } }),
        GroceryOrder.countDocuments(NO_RIDER),
    ]);
    return {
        products, sellers, withdrawals: withdrawals[0]?.count || 0, withdrawalAmount: round2(withdrawals[0]?.amount || 0), reviews, tickets, returns, unassigned,
    };
}

export async function dashboard(query) {
    const today = startOfIstDay();
    const [report, byStatus, todayOrders, sellerCount, productCount, open, latest] = await Promise.all([
        salesReport(query),
        GroceryOrder.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        GroceryOrder.countDocuments({ createdAt: { $gte: today }, status: { $ne: ORDER_STATUS.PAYMENT_PENDING } }),
        GrocerySeller.countDocuments({ status: 'approved' }),
        GroceryProduct.countDocuments({ isDeleted: false }),
        waiting(),
        GroceryOrder.find({ status: { $ne: ORDER_STATUS.PAYMENT_PENDING } }).sort({ createdAt: -1 }).limit(10)
            .select('orderNumber status pricing.total createdAt sellerId userId').populate(PEOPLE.slice(0, 2)).lean(),
    ]);
    return { ...report, todayOrders, orders: Object.fromEntries(byStatus.map((r) => [r._id, r.count])), sellerCount, productCount, waiting: open, latest };
}

/* ---------- support ---------- */

/** Tickets with the name and number of whoever opened them. */
async function withOwners(tickets) {
    const ids = (type) => tickets.filter((t) => t.ownerType === type).map((t) => t.ownerId);
    const [users, sellers] = await Promise.all([
        FoodUser.find({ _id: { $in: ids('USER') } }).select('name phone').lean(),
        GrocerySeller.find({ _id: { $in: ids('SELLER') } }).select('shopName phone').lean(),
    ]);
    const people = new Map([...users, ...sellers].map((p) => [String(p._id), { name: p.shopName || p.name || '', phone: p.phone }]));
    return tickets.map((t) => ({ ...t, owner: people.get(String(t.ownerId)) || null }));
}

export async function tickets(query) {
    const page = await listTickets(query.ownerType ? { ownerType: String(query.ownerType) } : {}, query);
    return { ...page, items: await withOwners(page.items) };
}

export async function ticketDetail(ticketId) {
    const ticket = must(await GroceryTicket.findById(ticketId).populate({ path: 'orderId', select: 'orderNumber' }).lean(), 'Ticket');
    return (await withOwners([ticket]))[0];
}

/* ---------- small lists ---------- */

export async function saveBrand(brandId, { name, ...rest }) {
    const fields = { ...rest, ...(name ? { name, key: name.toLowerCase() } : {}) };
    if (!brandId) return (await GroceryBrand.create(fields)).toObject();
    const before = must(await GroceryBrand.findByIdAndUpdate(brandId, { $set: fields }).lean(), 'Brand');
    if (name && name !== before.name) await GroceryProduct.updateMany({ brand: before.name }, { $set: { brand: name } });
    return { ...before, ...fields };
}

export async function deleteBrand(brandId) {
    const brand = must(await GroceryBrand.findById(brandId).lean(), 'Brand');
    const used = await GroceryProduct.exists({ isDeleted: false, brand: brand.name });
    if (used) throw new ValidationError('Products still use this brand. Remove it from those products first, or hide the brand.');
    await Promise.all([
        GroceryBrand.deleteOne({ _id: brand._id }),
        GroceryHomeSection.updateMany({ brandIds: brand._id }, { $pull: { brandIds: brand._id } }),
    ]);
    return { deleted: true };
}

export const campaignEntries = (campaignId, query) => listPage(GroceryCampaignEntry, { campaignId: oid(campaignId) }, query, {
    populate: [{ path: 'sellerId', select: 'shopName phone' }, { path: 'productIds', select: 'name minPrice images' }],
});
