/** Shared grocery constants. Amounts are rupees (2 decimals) unless a name ends in Paise. */

export const ORDER_STATUS = Object.freeze({
    PAYMENT_PENDING: 'payment_pending',
    PLACED: 'placed',
    ACCEPTED: 'accepted',
    PACKED: 'packed',
    OUT_FOR_DELIVERY: 'out_for_delivery',
    DELIVERED: 'delivered',
    CANCELLED: 'cancelled',
});
export const ORDER_STATUSES = Object.values(ORDER_STATUS);

/** Order statuses in which an assigned rider is busy with the order. */
export const RIDER_ACTIVE_STATUSES = [ORDER_STATUS.ACCEPTED, ORDER_STATUS.PACKED, ORDER_STATUS.OUT_FOR_DELIVERY];

export const RETURN_STATUS = Object.freeze({
    NONE: 'none',
    REQUESTED: 'requested',
    APPROVED: 'approved', // looking for a rider
    REJECTED: 'rejected',
    PICKUP_ASSIGNED: 'pickup_assigned',
    PICKED_UP: 'picked_up',
    DROPPED: 'dropped', // handed to the store, waiting for the store's check
    DISPUTED: 'disputed', // the store refused the goods, admin decides
    REFUNDED: 'refunded',
});
export const RETURN_STATUSES = Object.values(RETURN_STATUS);
export const RIDER_ACTIVE_RETURN_STATUSES = [RETURN_STATUS.PICKUP_ASSIGNED, RETURN_STATUS.PICKED_UP];
/** While a return is open the seller's earning for the order stays on hold. */
export const OPEN_RETURN_STATUSES = [
    RETURN_STATUS.REQUESTED, RETURN_STATUS.APPROVED, RETURN_STATUS.PICKUP_ASSIGNED,
    RETURN_STATUS.PICKED_UP, RETURN_STATUS.DROPPED, RETURN_STATUS.DISPUTED,
];

export const SELLER_ROLE = 'SELLER';
export const SELLER_STAFF_ROLE = 'SELLER_STAFF';

export const STAFF_PERMISSIONS = ['orders', 'products', 'stock', 'pos', 'parties', 'reports', 'finance', 'campaigns'];

/** Same road-distance approximation the food module uses when no map lookup is made. */
export const ROAD_DISTANCE_FACTOR = 1.35;

/**
 * What a sub-admin can be given. The names are stored in the admin's accessibleModules next to the
 * food ones, so they all start with "Grocery". Each lists the first part of the admin paths it opens.
 */
export const ADMIN_PERMISSIONS = Object.freeze({
    'Grocery Dashboard': ['dashboard'],
    'Grocery Orders': ['orders'],
    'Grocery Sellers': ['sellers'],
    'Grocery Payouts': ['withdrawals'],
    'Grocery Catalog': ['categories', 'brands', 'products'],
    'Grocery Marketing': ['coupons', 'campaigns', 'sections'],
    'Grocery Support': ['reviews', 'tickets'],
    'Grocery Reports': ['reports'],
    'Grocery Settings': ['settings'],
});
/** Lists that fill the pickers and filters of other pages: readable with any grocery permission. */
export const ADMIN_SHARED_READS = ['waiting', 'categories', 'brands', 'products', 'sellers'];
