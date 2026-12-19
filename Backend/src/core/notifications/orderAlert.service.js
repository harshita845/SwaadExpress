/**
 * Ringing order alerts for the native Android apps (SwaadExpress Restaurant / SwaadExpress Delivery).
 *
 * Devices whose app has the native order-alert module register with `nativeAlert: true`
 * (POST /fcm-tokens/device/save). For those devices a new order is sent as a high-priority
 * DATA-ONLY FCM message: Android then hands it to the app even when the app is closed, and the app
 * rings in a loop and shows the "NEW FOOD ORDER" / "NEW FOOD DELIVERY" card until the order is
 * accepted, rejected, taken by someone else, cancelled, or its window runs out.
 *
 * A normal notification message is never shown by the app's own code while it is closed (Android
 * shows it once, with one sound), which is why these devices get data-only messages. Older app
 * builds, the web panels and iOS keep receiving the usual notification messages.
 *
 * "Stop ringing" is a data-only `order_alert_cancel` message to the same devices.
 */
import { logger } from '../../utils/logger.js';
import { sendPushNotification } from './firebase.service.js';

export const RESTAURANT_RING_SECONDS = 180; // mobile-restaurant ACCEPT_WINDOW_SECONDS
export const DELIVERY_RING_SECONDS = 60; // mobile-delivery OFFER_WINDOW_MS

const str = (v) => String(v ?? '').trim();
const money = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '';
};

/** Android FCM tokens of devices that run the native order-alert module. */
export const nativeAlertTokensOf = (pushDevices = []) => [
    ...new Set(
        (Array.isArray(pushDevices) ? pushDevices : [])
            .filter((d) => d?.nativeAlert && d?.fcmToken && d?.devicePlatform !== 'ios' && d?.pushPlatform !== 'web')
            .map((d) => str(d.fcmToken))
            .filter(Boolean),
    ),
];

const haversineKm = (lat1, lng1, lat2, lng2) => {
    const vals = [lat1, lng1, lat2, lng2].map(Number);
    if (vals.some((v) => !Number.isFinite(v))) return null;
    const [a1, o1, a2, o2] = vals;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(a2 - a1);
    const dLng = toRad(o2 - o1);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
};

/** Card fields for the restaurant's "NEW FOOD ORDER" alert. */
export const buildRestaurantAlertFields = (orderDoc) => {
    const order = orderDoc?.toObject ? orderDoc.toObject() : orderDoc || {};
    const items = Array.isArray(order.items) ? order.items : [];
    const itemCount = items.reduce((sum, it) => sum + (Number(it?.quantity) || 1), 0);
    const summary = items
        .map((it) => `${Number(it?.quantity) || 1} x ${str(it?.name || it?.itemName || it?.title || 'Item')}`)
        .join(', ');
    return {
        alertKind: 'restaurant_order',
        ringSeconds: String(RESTAURANT_RING_SECONDS),
        amount: money(order?.pricing?.total ?? order?.total ?? order?.orderAmount),
        displayOrderId: str(order.order_id || order.orderId || order._id),
        itemCount: String(itemCount || items.length || 0),
        itemsSummary: summary.length > 140 ? `${summary.slice(0, 137)}...` : summary,
        customerName: str(order.customerName || order?.deliveryAddress?.fullName || order?.deliveryAddress?.name || order?.userId?.name),
        paymentMethod: str(order?.payment?.method || order?.paymentMethod).toLowerCase(),
    };
};

/** Card fields for the rider's "NEW FOOD DELIVERY" alert, from buildDeliverySocketPayload(). */
export const buildDeliveryAlertFields = (payload = {}) => {
    const dropKm =
        Number(payload?.dropDistanceKm) ||
        haversineKm(payload.restaurantLat, payload.restaurantLng, payload.customerLat, payload.customerLng);
    const method = str(payload.paymentMethod || payload?.payment?.method).toLowerCase();
    const earning = Number(payload.riderEarning) || Number(payload.earnings) || Number(payload.deliveryFee) || 0;
    return {
        alertKind: 'delivery_offer',
        ringSeconds: String(DELIVERY_RING_SECONDS),
        amount: money(earning),
        displayOrderId: str(payload.orderId),
        dropKm: dropKm != null && Number.isFinite(dropKm) ? (Math.round(dropKm * 10) / 10).toFixed(1) : '',
        collectCash: method === 'cash' || method === 'cod' ? '1' : '0',
        orderAmount: money(payload.total ?? payload.orderAmount),
        pickupName: str(payload.restaurantName),
        pickupAddress: str(payload.restaurantAddress).slice(0, 160),
        dropAddress: str(payload.customerAddress).slice(0, 160),
    };
};

/**
 * Sends a ringing alert (data-only, high priority, expires with the alert window) to the given
 * native-alert tokens. `payload` is the usual {title, body, data}; `alert` the card fields.
 */
export const sendNativeOrderAlert = async (tokens, payload = {}, alert = {}) => {
    if (!tokens?.length) return { successCount: 0, failureCount: 0, results: [] };
    const ttlSeconds = Number(alert.ringSeconds) || RESTAURANT_RING_SECONDS;
    return sendPushNotification(tokens, {
        title: payload.title,
        body: payload.body,
        androidDataOnly: true,
        androidTtlSeconds: ttlSeconds,
        data: {
            ...(payload.data || {}),
            ...alert,
            alert: 'ring',
            sentAt: String(Date.now()),
        },
    });
};

/**
 * Tells native-alert devices of these owners to stop ringing for an order (accepted elsewhere,
 * rejected, taken by another rider, cancelled). Best effort; never throws.
 */
export const cancelNativeOrderAlert = async ({ ownerType, ownerIds = [], orderId, reason = '' } = {}) => {
    try {
        const ids = [...new Set((ownerIds || []).map((id) => str(id)).filter(Boolean))];
        if (!ids.length || !orderId) return;
        const { FoodRestaurant } = await import('../../modules/food/restaurant/models/restaurant.model.js');
        const { FoodDeliveryPartner } = await import('../../modules/food/delivery/models/deliveryPartner.model.js');
        const { GrocerySeller } = await import('../../modules/quickCommerce/models/seller.model.js');
        const model = ownerType === 'RESTAURANT' ? FoodRestaurant : ownerType === 'SELLER' ? GrocerySeller : FoodDeliveryPartner;
        const docs = await model.find({ _id: { $in: ids } }).select('pushDevices').lean();
        const tokens = [...new Set(docs.flatMap((d) => nativeAlertTokensOf(d.pushDevices)))];
        if (!tokens.length) return;
        await sendPushNotification(tokens, {
            title: 'Order update',
            androidDataOnly: true,
            androidTtlSeconds: RESTAURANT_RING_SECONDS,
            data: { type: 'order_alert_cancel', orderId: str(orderId), reason: str(reason) },
        });
        logger.info(`[OrderAlert] cancel sent for order ${orderId} to ${tokens.length} ${ownerType} device(s) (${reason})`);
    } catch (error) {
        logger.warn(`[OrderAlert] cancel failed for order ${orderId}: ${error?.message || error}`);
    }
};
