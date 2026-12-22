import { getIO, rooms } from '../../../config/socket.js';
import { notifyOwnerSafely, notifyAdminsSafely } from '../../../core/notifications/firebase.service.js';
import { sendUrgentOrderNotificationToOwner } from '../../../core/notifications/voip.service.js';
import { logger } from '../../../utils/logger.js';
import { GroceryNotification } from '../models/customer.model.js';

/**
 * Live events and pushes. Every event name starts with "grocery_" because delivery and customer
 * apps already on phones read the food event names as food orders.
 */
const ROOM = {
    USER: (id) => rooms.user(id),
    SELLER: (id) => rooms.seller(id),
    DELIVERY_PARTNER: (id) => rooms.delivery(id),
};
const LINK = {
    USER: (orderId) => `/grocery/orders/${orderId}`,
    SELLER: (orderId) => `/seller/orders/${orderId}`,
    DELIVERY_PARTNER: () => '/food/delivery',
};

export function emit(room, event, data) {
    try {
        getIO()?.to(room).emit(event, data);
    } catch (err) {
        logger.warn(`Grocery live event ${event} failed: ${err.message}`);
    }
}

/** Never throws: a failed message must not undo the order change that caused it. */
/**
 * `alert` (rider offers, a shop's new order): the ringing-card fields of orderAlert.service.js. Phones
 * with the native order-alert module then ring until answered, even with the app closed, like food.
 */
export async function notify({ ownerType, ownerId, type = 'grocery_order', title, body = '', orderId = null, data = {}, alert = null }) {
    if (!ownerId) return;
    const payload = { type, title, body, orderId: orderId ? String(orderId) : '', ...data };
    emit(ROOM[ownerType](ownerId), type === 'grocery_order' ? 'grocery_order_update' : type, payload);
    try {
        if (ownerType !== 'DELIVERY_PARTNER') await GroceryNotification.create({ ownerType, ownerId, type, title, body, orderId });
    } catch (err) {
        logger.warn(`Grocery notification not saved: ${err.message}`);
    }
    // The push provider can be slow; nobody waits for it.
    const push = { title, body, data: { ...payload, module: 'grocery', link: orderId ? LINK[ownerType](orderId) : '/' } };
    if (alert) {
        sendUrgentOrderNotificationToOwner({ ownerType, ownerId: String(ownerId), payload: { ...push, sound: 'default', alert } })
            .catch((err) => logger.warn(`Grocery ringing push failed: ${err.message}`));
        return;
    }
    notifyOwnerSafely({ ownerType, ownerId: String(ownerId) }, push);
}

/**
 * The ringing-card fields for a shop's new order ("NEW GROCERY ORDER" in the SwaadExpress Seller
 * app), as buildRestaurantAlertFields does for food. It rings until the shop answers or the
 * answer time runs out (at most 180 seconds, the card's limit).
 */
export function sellerAlertFields(order) {
    const items = order.items || [];
    const summary = items.map((i) => `${i.quantity} x ${[i.name, i.variantName].filter(Boolean).join(', ')}`).join(', ');
    const left = order.sellerDeadlineAt ? Math.round((new Date(order.sellerDeadlineAt).getTime() - Date.now()) / 1000) : 180;
    return {
        orderMongoId: String(order._id),
        alertKind: 'grocery_seller_order',
        ringSeconds: String(Math.min(180, Math.max(10, left))),
        amount: String(order.pricing?.subtotal ?? ''),
        displayOrderId: String(order.orderNumber || ''),
        itemCount: String(items.reduce((n, i) => n + (Number(i.quantity) || 0), 0)),
        itemsSummary: summary.length > 140 ? `${summary.slice(0, 137)}...` : summary,
        customerName: String(order.customer?.name || order.address?.name || ''),
        paymentMethod: String(order.paymentMethod || order.payment?.method || ''),
    };
}

export function notifyAdmins({ type = 'grocery_admin_alert', title, body = '', orderId = null, push = false, ring = false }) {
    const payload = { type, title, body, orderId: orderId ? String(orderId) : '', module: 'grocery', ...(ring ? { ring: true } : {}) };
    emit('admin', type, payload);
    if (push) notifyAdminsSafely({ title, body, data: payload });
}
