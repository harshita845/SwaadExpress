import { verifyAccessToken } from '../../../core/auth/token.util.js';
import { FoodAdmin } from '../../../core/admin/admin.model.js';
import { AuthError, ForbiddenError } from '../../../core/auth/errors.js';
import { apiRateLimiter } from '../../../middleware/rateLimit.js';
import { logger } from '../../../utils/logger.js';
import { GrocerySeller, GrocerySellerStaff, GroceryStaffActivity } from '../models/seller.model.js';
import { ADMIN_PERMISSIONS, ADMIN_SHARED_READS, SELLER_ROLE, SELLER_STAFF_ROLE, STAFF_PERMISSIONS } from '../constants.js';
import { getSettings } from '../services/settings.service.js';
import { mw, must } from '../utils/http.js';

/**
 * Signs in a seller or one of their staff. The account is read on every request, so switching it
 * off, removing a permission or changing the password takes effect at once.
 */
const readSeller = mw(async (req) => {
    const header = req.headers.authorization || '';
    let token;
    try {
        token = verifyAccessToken(header.startsWith('Bearer ') ? header.slice(7) : '');
    } catch {
        throw new AuthError('Please log in again');
    }
    if (![SELLER_ROLE, SELLER_STAFF_ROLE].includes(token.role)) throw new ForbiddenError('Seller access only');
    const isOwner = token.role === SELLER_ROLE;
    const account = await (isOwner ? GrocerySeller : GrocerySellerStaff).findById(token.userId).lean();
    const seller = isOwner ? account : account && await GrocerySeller.findById(account.sellerId).lean();
    if (!account?.isActive || !seller?.isActive) throw new AuthError('This account is switched off');
    if (account.sessionsValidFrom && token.iat < Math.floor(account.sessionsValidFrom.getTime() / 1000)) throw new AuthError('Please log in again');

    req.user = { userId: token.userId, role: token.role };
    req.shop = {
        sellerId: seller._id, seller, role: token.role, accountId: account._id, isOwner,
        staffId: isOwner ? null : account._id,
        by: { id: account._id, name: isOwner ? seller.ownerName : account.name },
        permissions: isOwner ? STAFF_PERMISSIONS : account.permissions,
    };
    if (!isOwner && req.method !== 'GET') {
        GroceryStaffActivity.create({ sellerId: seller._id, staffId: account._id, staffName: account.name, method: req.method, path: req.originalUrl.split('?')[0] })
            .catch((err) => logger.warn(`Staff activity not saved: ${err.message}`));
    }
});
export const sellerAuth = [readSeller, apiRateLimiter];

export const ownerOnly = mw(async (req) => {
    if (!req.shop.isOwner) throw new ForbiddenError('Only the shop owner can do this');
});
export const approvedOnly = mw(async (req) => {
    if (req.shop.seller.status !== 'approved') throw new ForbiddenError('Your shop is waiting for approval');
});
/** Staff need one of these permissions; the owner always passes. */
export const can = (...permissions) => mw(async (req) => {
    if (!permissions.some((p) => req.shop.permissions.includes(p))) throw new ForbiddenError('You do not have access to this');
});

/** Runs after the shared admin login check. Sub-admins need the permission for the part they open. */
export const groceryAdmin = mw(async (req) => {
    if (req.user.role !== 'SUB_ADMIN') return;
    const admin = await FoodAdmin.findById(req.user.userId).select('isActive accessibleModules').lean();
    const allowed = admin?.isActive ? (admin.accessibleModules || []).filter((name) => ADMIN_PERMISSIONS[name]) : [];
    const [section, ...rest] = req.path.split('/').filter(Boolean);
    const sharedRead = req.method === 'GET' && !rest.length && ADMIN_SHARED_READS.includes(section);
    if (!allowed.length || !(sharedRead || allowed.some((name) => ADMIN_PERMISSIONS[name].includes(section)))) {
        throw new ForbiddenError('You do not have access to this part of grocery');
    }
});

/** Lets an admin open a shop's counter pages as if they were its owner. */
export const adminAsShop = mw(async (req) => {
    const seller = must(await GrocerySeller.findById(req.params.sellerId).lean(), 'Shop');
    req.shop = {
        sellerId: seller._id, seller, role: 'ADMIN', accountId: null, isOwner: true, staffId: null,
        by: { id: req.user.userId, name: 'SwaadExpress admin' }, permissions: STAFF_PERMISSIONS,
    };
});

/** Customers cannot use grocery while the admin has switched it off. */
export const groceryOn = mw(async () => {
    if (!(await getSettings()).isEnabled) throw new ForbiddenError('Grocery is not available right now');
});
