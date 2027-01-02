import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { GrocerySeller, GrocerySellerStaff, GrocerySellerWithdrawal, GroceryStaffActivity, GroceryStaffCash } from '../models/seller.model.js';
import { GroceryOrder } from '../models/order.model.js';
import { GroceryProduct, GroceryStockMovement } from '../models/catalog.model.js';
import { GroceryCart, GroceryNotification, GroceryReview, GroceryTicket, GroceryWishlist } from '../models/customer.model.js';
import { GroceryCampaign, GroceryCampaignEntry } from '../models/marketing.model.js';
import {
    GroceryCounter, GroceryPosBill, GroceryPosParty, GroceryPosPartyEntry, GroceryPosPurchase, GroceryPosSettings,
} from '../models/pos.model.js';
import { AccountDeletion } from '../../food/admin/models/accountDeletion.model.js';
import { FoodRefreshToken } from '../../../core/refreshTokens/refreshToken.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { withTransaction, sessionOpts } from '../../../utils/dbTransaction.js';
import { round2 } from '../../../utils/money.js';
import { OPEN_RETURN_STATUSES, ORDER_STATUS } from '../constants.js';
import { ConflictError, must } from '../utils/http.js';
import { getBalances } from './seller.service.js';
import { notifyAdmins } from './notify.service.js';

const SMALLEST_PAYOUT = 1;

/** Customers, riders and refunds still need the shop for these orders. */
async function refuseUnfinishedOrders(sellerId, session) {
    const count = (filter) => GroceryOrder.countDocuments({ sellerId, ...filter }).session(session);
    const running = await count({ status: { $nin: [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED] } });
    if (running) throw new ConflictError(`${running} order(s) are still running. Finish or cancel them first`);
    const returns = await count({ 'return.status': { $in: OPEN_RETURN_STATUSES } });
    if (returns) throw new ConflictError(`${returns} return(s) are still open. Finish them first`);
    const last = await GroceryOrder.findOne({ sellerId, status: ORDER_STATUS.DELIVERED, sellerPayoutAt: { $gt: new Date() } })
        .sort({ sellerPayoutAt: -1 }).select('sellerPayoutAt').session(session).lean();
    if (last) {
        const when = last.sellerPayoutAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
        throw new ConflictError(`Customers can still return items from recent orders. The account can be deleted after ${when}`);
    }
}

/**
 * Deletes a seller's account, asked for by the owner in the app or by an admin.
 * - Money still owed becomes a last payout request, which keeps its own copy of the bank details.
 * - Orders and payouts stay for the accounts. They point at the seller row, so a shop that has any
 *   keeps an empty row without personal details; any other shop's row is removed.
 * - Everything else of the shop is removed.
 * Products are deleted in the same transaction: a checkout that is taking stock at this moment
 * collides with it, and the second of the two sees what the first did.
 */
export async function deleteSellerAccount(sellerId) {
    const unusablePassword = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const result = await withTransaction(async (session) => {
        const opts = sessionOpts(session);
        // Same row a withdrawal changes, so the two cannot run at once.
        const seller = must(await GrocerySeller.findOneAndUpdate({ _id: sellerId, deletedAt: null }, { $inc: { payoutSeq: 1 } }, { new: true, ...opts }).lean(), 'Seller');
        const mine = { sellerId: seller._id };
        await refuseUnfinishedOrders(seller._id, session);

        const balances = await getBalances(seller._id, session);
        const finalPayout = balances.available >= SMALLEST_PAYOUT ? balances.available : 0;
        if (finalPayout) {
            if (!seller.bank?.accountNumber && !seller.bank?.upiId) {
                throw new ValidationError(`₹${finalPayout} still has to be paid to this shop. Add a bank account or UPI ID first`);
            }
            await GrocerySellerWithdrawal.create([{
                ...mine, amount: finalPayout, bank: seller.bank, idempotencyKey: 'account-deleted', note: `Last payout of ${seller.shopName} (${seller.phone}), account deleted`,
            }], opts);
        }

        const [sales] = await GroceryOrder.aggregate([
            { $match: { ...mine, status: ORDER_STATUS.DELIVERED } },
            { $group: { _id: null, total: { $sum: '$pricing.subtotal' }, commission: { $sum: '$commission' } } },
        ]).session(session);
        const orderCount = await GroceryOrder.countDocuments(mine).session(session);
        await AccountDeletion.create([{
            accountType: 'SELLER', originalId: seller._id, phone: seller.phone, name: seller.shopName, email: seller.email,
            financialSnapshot: {
                totalOrderAmount: round2(sales?.total || 0), totalCommissionPaid: round2(sales?.commission || 0), totalEarnings: balances.totalEarned,
                walletBalance: balances.available, pendingWithdrawals: round2(balances.pending + finalPayout),
            },
            orderCount,
        }], opts);

        const staff = await GrocerySellerStaff.find(mine).select('_id').session(session).lean();
        const products = await GroceryProduct.find(mine).select('_id').session(session).lean();
        const productIds = products.map((p) => p._id);
        await FoodRefreshToken.deleteMany({ userId: { $in: [seller._id, ...staff.map((s) => s._id)] } }, opts);
        for (const Model of [
            GrocerySellerStaff, GroceryStaffActivity, GroceryStaffCash, GroceryProduct, GroceryStockMovement, GroceryCampaignEntry, GroceryReview,
            GroceryPosBill, GroceryPosParty, GroceryPosPartyEntry, GroceryPosPurchase, GroceryPosSettings,
        ]) await Model.deleteMany(mine, opts);
        await GroceryCounter.deleteMany({ _id: { $regex: `^${seller._id}:` } }, opts);
        await GroceryNotification.deleteMany({ ownerType: 'SELLER', ownerId: seller._id }, opts);
        await GroceryTicket.deleteMany({ ownerType: 'SELLER', ownerId: seller._id }, opts);
        await GroceryCampaign.updateMany({ sellerIds: seller._id }, { $pull: { sellerIds: seller._id } }, opts);
        await GroceryCart.updateMany({ storeId: seller._id }, { $set: { items: [], storeId: null } }, opts);
        if (productIds.length) {
            await GroceryCart.updateMany({ 'items.productId': { $in: productIds } }, { $pull: { items: { productId: { $in: productIds } } } }, opts);
            await GroceryWishlist.updateMany({ productIds: { $in: productIds } }, { $pull: { productIds: { $in: productIds } } }, opts);
        }

        const keepsRow = orderCount > 0 || Boolean(await GrocerySellerWithdrawal.exists(mine).session(session));
        if (!keepsRow) await GrocerySeller.deleteOne({ _id: seller._id }, opts);
        else {
            await GrocerySeller.replaceOne({ _id: seller._id }, {
                ownerName: 'Deleted', shopName: 'Deleted shop', phone: `deleted-${seller._id}`, // phone is unique, and the number is free again
                location: { type: 'Point', coordinates: [0, 0] }, password: unusablePassword, sessionsValidFrom: new Date(),
                status: seller.status, isActive: false, isOpen: false, payoutSeq: seller.payoutSeq, createdAt: seller.createdAt, deletedAt: new Date(),
            }, opts);
        }
        return { shopName: seller.shopName, finalPayout };
    });
    notifyAdmins({
        title: 'Seller account deleted', push: true,
        body: `${result.shopName} deleted its account.${result.finalPayout ? ` Last payout to send: ₹${result.finalPayout}` : ''}`,
    });
    return { deleted: true, finalPayout: result.finalPayout };
}

/** The owner types the password again: a phone left unlocked on the counter must not be enough. */
export async function deleteOwnAccount(sellerId, { password }) {
    const seller = await GrocerySeller.findById(sellerId).select('+password');
    if (!seller || !(await seller.comparePassword(password))) throw new ValidationError('The password is wrong');
    return deleteSellerAccount(sellerId);
}
