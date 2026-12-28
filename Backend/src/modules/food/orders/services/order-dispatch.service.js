import { getActiveGroceryJobCounts } from '../../../quickCommerce/adapters/riderLoad.js';
import mongoose from 'mongoose';
import { buildDeliveryAlertFields, cancelNativeOrderAlert } from '../../../../core/notifications/orderAlert.service.js';
import { FoodOrder, FoodSettings } from '../models/order.model.js';
import { FoodRestaurant } from '../../restaurant/models/restaurant.model.js';
import { FoodDeliveryPartner } from '../../delivery/models/deliveryPartner.model.js';
import { FoodDeliveryCashDeposit } from '../../delivery/models/foodDeliveryCashDeposit.model.js';
import { FoodDeliveryCashLimit } from '../../admin/models/deliveryCashLimit.model.js';
import { FoodFeeSettings } from '../../admin/models/feeSettings.model.js';
import { getDeliveryMultiOrderSettings, ACTIVE_DELIVERY_ORDER_STATUSES } from '../../delivery/services/deliveryMultiOrderSettings.service.js';
import { FoodZone } from '../../admin/models/zone.model.js';
import { ValidationError, NotFoundError } from '../../../../core/auth/errors.js';
import { logger } from '../../../../utils/logger.js';
import { sendVoipPushNotification } from '../../../../core/notifications/voip.service.js';
import { config } from '../../../../config/env.js';
import { getIO, rooms } from '../../../../config/socket.js';
import { addOrderJob, cancelDispatchTimeoutJob } from '../../../../queues/producers/order.producer.js';
import {
  buildDeliverySocketPayload,
  buildOrderIdentityFilter,
  haversineKm,
  notifyOwnerSafely,
  notifyOwnersSafely,
  notifyOwnersUrgentlySafely,
} from './order.helpers.js';
import {
  publishDeliveryOfferToFirebase,
  removeDeliveryOffersForPartners,
  clearDeliveryOffersForOrder,
} from './order-dispatch.firebase.js';

function isPointInPolygon(lat, lng, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].longitude;
    const yi = polygon[i].latitude;
    const xj = polygon[j].longitude;
    const yj = polygon[j].latitude;
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Rider id -> food and grocery orders the rider is delivering now. Riders without an order are not in it. */
async function getActiveOrderCounts() {
  const [activeCounts, groceryCounts] = await Promise.all([
    FoodOrder.aggregate([
    { $match: {
    'dispatch.status': 'accepted',
    'dispatch.deliveryPartnerId': { $ne: null },
      orderStatus: { $in: ACTIVE_DELIVERY_ORDER_STATUSES },
    } },
    { $group: { _id: '$dispatch.deliveryPartnerId', count: { $sum: 1 } } },
    ]),
    getActiveGroceryJobCounts(),
  ]);
  // Food and grocery orders share one limit per rider.
  const counts = new Map(groceryCounts);
  for (const { _id, count } of activeCounts) {
    counts.set(String(_id), (counts.get(String(_id)) || 0) + count);
  }
  return counts;
}

/** Riders with at least one order, and those of them who can't take another. */
export async function getRiderLoad() {
  const [settings, counts] = await Promise.all([getDeliveryMultiOrderSettings(), getActiveOrderCounts()]);
  const effectiveLimit = settings.enabled ? settings.maxConcurrentOrders : 1;
  return {
    busy: new Set(counts.keys()),
    full: new Set([...counts].filter(([, count]) => count >= effectiveLimit).map(([id]) => id)),
  };
}

export async function getCapacityFullDeliveryPartnerIds() {
  return (await getRiderLoad()).full;
}

function upsertPartnerOffer(order, entry) {
  if (!order.dispatch.offeredTo) order.dispatch.offeredTo = [];
  const partnerIdStr = String(entry.partnerId);
  const existing = order.dispatch.offeredTo.find(
    (offer) => String(offer.partnerId) === partnerIdStr,
  );
  if (existing) {
    existing.action = 'offered';
    existing.at = entry.at || new Date();
    existing.allowOverLimit = Boolean(entry.allowOverLimit);
    existing.requiredCashForOrder = Number(entry.requiredCashForOrder || 0);
    return;
  }
  order.dispatch.offeredTo.push(entry);
}

async function filterPartnersByCashLimit(partners = [], options = {}) {
  // Since we are removing cash limit checks, we simply map partners to ensure they have expected shape.
  // We allow all partners to bypass cash limit.
  if (!Array.isArray(partners) || partners.length === 0) return [];
  
  return partners.map((p) => ({
    ...p,
    availableCashLimit: Number.MAX_SAFE_INTEGER,
    allowOverLimit: true,
    requiredCashForOrder: 0,
  }));
}

async function listNearbyOnlineDeliveryPartners(
  restaurantId,
  {
    maxKm = 15,
    limit = null,
    requiredAmount = 0,
    allowOverLimitFallback = true,
    zoneOnly = true,
  } = {},
) {
  const rId = (restaurantId?._id || restaurantId).toString();
  const restaurant = await FoodRestaurant.findById(rId)
    .select('location zoneId')
    .lean();

  if (!restaurant?.location?.coordinates?.length) {
    logger.warn(`listNearbyOnlineDeliveryPartners: Restaurant ${rId} has no location coordinates. Skipping dispatch.`);
    return { restaurant: null, partners: [] };
  }

  let zonePolygon = null;
  if (zoneOnly && restaurant.zoneId) {
    const zoneDoc = await FoodZone.findById(restaurant.zoneId)
      .select('coordinates isActive')
      .lean();
    if (
      zoneDoc?.isActive !== false &&
      Array.isArray(zoneDoc?.coordinates) &&
      zoneDoc.coordinates.length >= 3
    ) {
      zonePolygon = zoneDoc.coordinates;
    }
  }

  const [rLng, rLat] = restaurant.location.coordinates;
  const { busy: busyIds, full: capacityFullIds } = await getRiderLoad();
  const allOnline = await FoodDeliveryPartner.find({
    availabilityStatus: 'online',
    status: 'approved',
  })
    .select('_id status lastLat lastLng lastLocationAt name')
    .lean();

  const radiusEligible = [];
  const zoneEligible = [];

  for (const p of allOnline) {
    if (capacityFullIds.has(String(p._id))) continue;

    const hasCoords = p.lastLat != null && p.lastLng != null;

    if (hasCoords) {
      const d = haversineKm(rLat, rLng, p.lastLat, p.lastLng);
      if (!Number.isFinite(d) || d > maxKm) continue;

      const entry = {
        partnerId: p._id,
        distanceKm: d,
        busy: busyIds.has(String(p._id)),
        status: p.status,
        locationUnknown: false,
      };
      radiusEligible.push(entry);

      if (!zonePolygon || isPointInPolygon(p.lastLat, p.lastLng, zonePolygon)) {
        zoneEligible.push(entry);
      }
      continue;
    }

    // Riders without saved GPS still receive offers — location is tracked live in Firebase.
    const entry = {
      partnerId: p._id,
      distanceKm: null,
      busy: busyIds.has(String(p._id)),
      status: p.status,
      locationUnknown: true,
    };
    radiusEligible.push(entry);
    zoneEligible.push(entry);
  }

  let scored = radiusEligible;
  if (zoneOnly && zonePolygon) {
    scored = zoneEligible.length > 0 ? zoneEligible : radiusEligible;
    if (zoneEligible.length === 0 && radiusEligible.length > 0) {
      logger.info(
        `[Dispatch] Zone polygon matched 0 riders for restaurant ${rId}; falling back to ${radiusEligible.length} radius-eligible riders`,
      );
    }
  }

  scored.sort((a, b) => {
    if (a.distanceKm == null && b.distanceKm == null) return 0;
    if (a.distanceKm == null) return 1;
    if (b.distanceKm == null) return -1;
    return a.distanceKm - b.distanceKm;
  });

  const picked = Number.isFinite(limit) && limit > 0
    ? scored.slice(0, limit)
    : scored;

  if (picked.length === 0) {
    logger.warn(
      `[Dispatch] No eligible riders for restaurant ${rId}: online=${allOnline.length}, busy=${capacityFullIds.size}, radiusKm=${maxKm}, zoneFilter=${Boolean(zonePolygon && zoneOnly)}`,
    );
    return { partners: [] };
  }

  const cashEligibleFinal = await filterPartnersByCashLimit(picked, {
    requiredAmount,
    allowOverLimitFallback,
  });

  return { partners: cashEligibleFinal };
}

async function notifyDeliveryPartnerOffer({
  partner,
  order,
  payload,
  attempt,
  maxKm,
  offeredAt,
  io,
}) {
  const eventPayload = {
    ...payload,
    pickupDistanceKm: partner.distanceKm ?? null,
    locationUnknown: Boolean(partner.locationUnknown),
    attempt,
    maxKm,
  };

  const firebaseOk = await publishDeliveryOfferToFirebase(
    partner.partnerId,
    order._id.toString(),
    {
      ...eventPayload,
      type: 'new_order_available',
      offeredAt,
      channel: 'firebase',
    },
  );

  if (!firebaseOk) {
    const roomName = rooms.delivery(partner.partnerId);
    if (io) {
      io.to(roomName).emit('new_order_available', {
        ...eventPayload,
        channel: 'socket_fallback',
      });
      logger.info(
        `[Dispatch] Firebase unavailable — socket fallback for partner ${partner.partnerId} order ${order._id}`,
      );
      return { firebase: false, socket: true };
    }

    logger.warn(
      `[Dispatch] Offer delivery failed for partner ${partner.partnerId} order ${order._id} (Firebase and socket unavailable)`,
    );
    return { firebase: false, socket: false };
  }

  return { firebase: true, socket: false };
}

export async function getDispatchSettings() {
  return { dispatchMode: "auto" };
}

export async function updateDispatchSettings(dispatchMode, adminId) {
  // Always set to auto
  await FoodSettings.findOneAndUpdate(
    { key: "dispatch" },
    {
      $set: {
        dispatchMode: "auto",
        updatedBy: { role: "ADMIN", adminId, at: new Date() },
      },
    },
    { upsert: true, new: true },
  );
  return getDispatchSettings();
}

const DISPATCHABLE_STATUSES = ['confirmed', 'preparing', 'ready_for_pickup', 'ready', 'picked_up'];

async function getRadiusTiers() {
  const feeSettings = await FoodFeeSettings.findOne({ isActive: true }).lean();
  const tiers = feeSettings?.dispatchRadiusTiers || [];
  return tiers.length ? tiers : [2, 4, 6, 8, 10, 15]; // Exact tiers requested: 2, 4, 6, 8, 10, 15
}

/** Takes an offer off the phones of these riders: in the app, in the list, and the ringing card. */
async function takeBackOffers(order, partnerIds, { claimedBy, reason }) {
  if (!partnerIds.length) return;
  const orderMongoId = String(order._id);
  await removeDeliveryOffersForPartners(partnerIds, orderMongoId);
  const io = getIO();
  for (const partnerId of partnerIds) {
    io?.to(rooms.delivery(partnerId)).emit('order_claimed', {
      orderId: order.order_id || order.orderId || orderMongoId,
      orderMongoId,
      claimedBy,
    });
  }
  void cancelNativeOrderAlert({ ownerType: 'DELIVERY_PARTNER', ownerIds: partnerIds, orderId: orderMongoId, reason });
}

/**
 * Looks for a rider, circle by circle, one round a minute:
 * - in the first round riders without an order are asked first; from the second round everyone with a free slot;
 * - a rider who passed is not asked again until the search starts over;
 * - a circle nobody can be asked in is skipped.
 * `newRidersOnly`: somebody came online, leave the others' running offers alone.
 * `whenNobodyLeft`: only go on if no rider still has the offer.
 */
export async function tryAutoAssign(orderId, options = {}) {
  let attempt = options.attempt || 1;
  const lockTimeout = 60000; // 60 seconds lock interval

  const order = await FoodOrder.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(orderId),
      orderStatus: { $in: DISPATCHABLE_STATUSES },
      $or: [
        { 'dispatch.status': 'unassigned' },
        {
          'dispatch.status': 'assigned',
          'dispatch.acceptedAt': { $exists: false },
          'dispatch.assignedAt': { $lt: new Date(Date.now() - lockTimeout) }
        }
      ],
      'dispatch.dispatchingAt': { $exists: false }
    },
    {
      $set: { 'dispatch.dispatchingAt': new Date() }
    },
    { new: true }
  ).populate(['restaurantId', 'userId']);

  if (!order) {
    logger.info(`tryAutoAssign: Skip for ${orderId} (not dispatchable, already dispatching, accepted, or multi-attempt lock active).`);
    return null;
  }

  try {
    const paymentMethod = String(order.payment?.method || 'cash').toLowerCase();
    const isCashOrder = paymentMethod === 'cash';
    const requiredAmount = isCashOrder ? Number(order?.pricing?.total || 0) : 0;

    const offersWith = (action) => new Set(
      (order.dispatch.offeredTo || []).filter((offer) => offer.action === action).map((offer) => String(offer.partnerId)),
    );
    const openOffers = offersWith('offered');
    if (options.whenNobodyLeft && openOffers.size) return order;

    // RADIUS EXPANSION LOGIC
    const radiusTiers = await getRadiusTiers();

    // CYCLE RESTART LOGIC: If we exceeded the maximum tiers, restart the cycle from 2km
    const startsOver = attempt > radiusTiers.length;
    if (startsOver) {
      logger.info(`[Dispatch] Order ${order._id}: All ${radiusTiers.length} tiers exhausted (attempt was ${attempt}). Restarting cycle from 2km.`);
      attempt = 1;
      order.dispatch.offeredTo = []; // Clear history so all riders get a fresh chance
      order.dispatch.dispatchAttempt = 1;
      await order.save();
    }

    const passed = offersWith('rejected');
    const askable = (partner) => {
      const id = String(partner.partnerId);
      return !passed.has(id) && !(options.newRidersOnly && openOffers.has(id));
    };
    const firstRound = !order.dispatch.offeredTo?.length && !startsOver && !options.blastAll;

    let maxKm;
    let eligible = [];
    for (;;) {
      maxKm = options.blastAll ? radiusTiers[radiusTiers.length - 1] : radiusTiers[attempt - 1];
      logger.info(`[Dispatch] Order ${order._id} attempt=${attempt} maxKm=${maxKm}`);
      const { partners } = await listNearbyOnlineDeliveryPartners(order.restaurantId, {
        maxKm,
        requiredAmount: 0,
        allowOverLimitFallback: true,
      });
      eligible = partners.filter(askable);
      if (options.newRidersOnly && openOffers.size && !eligible.length) return order; // the round goes on
      if (eligible.length || options.blastAll || attempt >= radiusTiers.length) break;
      attempt += 1;
    }
    if (firstRound || options.newRidersOnly) {
      const free = eligible.filter((partner) => !partner.busy);
      if (free.length) eligible = free;
    }
    order.dispatch.dispatchAttempt = attempt;

    if (eligible.length === 0) {
      logger.info(`[Dispatch] No eligible partners in ${maxKm}km for order ${order._id} (Attempt ${attempt}). Advancing to next tier.`);
      
      // No new riders in this radius. Advance to the next tier immediately.
      order.dispatch.status = 'unassigned';
      order.dispatch.deliveryPartnerId = null;
      await order.save();

      // Re-queue to check the next tier after a short delay (60s)
      await addOrderJob({
        action: 'DISPATCH_TIMEOUT_CHECK',
        orderMongoId: order._id.toString(),
        orderId: order._id.toString(),
        attempt: attempt + 1
      }, { delay: 60000 });

      return order;
    }

    const io = getIO();
    const payload = buildDeliverySocketPayload(order, order.restaurantId);

    logger.info(`[DeliveryPopupServer] dispatch start order=${order.order_id || order._id} attempt=${attempt} riders=${eligible.length} maxKm=${maxKm} ioAvailable=${Boolean(io)} dispatchStatus=${order.dispatch?.status || 'unassigned'}`);

    // Record or refresh the offers before anyone hears of them: a rider who answers at once must find theirs.
    for (const p of eligible) {
      upsertPartnerOffer(order, {
        partnerId: p.partnerId,
        at: new Date(),
        action: 'offered',
        allowOverLimit: Boolean(p.allowOverLimit),
        requiredCashForOrder: Number(p.requiredCashForOrder || requiredAmount || 0),
      });
    }
    order.dispatch.status = 'unassigned';
    order.dispatch.deliveryPartnerId = null;
    order.markModified('dispatch.offeredTo');
    await order.save();

    // Broadcast to ALL eligible riders in this tier (Firebase first, socket fallback).
    logger.info(`[PM2 LOG] [Dispatch] Broadcasting order ${order._id} to ${eligible.length} riders at ${maxKm}km.`);
    const offeredAt = Date.now();
    await Promise.all(eligible.map(async (p) => {
      const roomName = rooms.delivery(p.partnerId);
      const eventPayload = {
        ...payload,
        pickupDistanceKm: p.distanceKm,
        offeredAt,
        isResend: Boolean(options.isResend),
      };

      logger.info(`[DeliveryPopupServer] dispatch target order=${order.order_id || order._id} rider=${String(p.partnerId)} room=${roomName} distanceKm=${Number(p.distanceKm || 0).toFixed(2)}`);

      // 1. Firebase RTDB (Primary Frontend Channel)
      const fbSuccess = await publishDeliveryOfferToFirebase(
        p.partnerId,
        order._id.toString(),
        eventPayload,
      );
      if (fbSuccess) {
        logger.info(`[PM2 LOG] [Firebase DB] Published order ${order._id} to rider ${p.partnerId}`);
      } else {
        logger.warn(`[PM2 LOG] [Firebase DB] Failed to publish order ${order._id} to rider ${p.partnerId}`);
      }

      // 2. Socket.IO (Fallback)
      if (io) {
        io.to(roomName).emit('new_order_available', eventPayload);
        logger.info(`[PM2 LOG] [Socket.IO] Emitted order ${order._id} to room ${roomName}`);
      }
    }));

    // FCM Push for background/closed apps
    const notifyList = eligible.map(p => ({
      ownerType: 'DELIVERY_PARTNER',
      ownerId: p.partnerId,
    }));
    logger.info(`[FCM-Dispatch] Sending new_order push to ${notifyList.length} delivery partner(s) for order ${order._id}: [${notifyList.map(n => n.ownerId).join(', ')}]`);
    try {
      const fcmResults = await notifyOwnersUrgentlySafely(
        notifyList,
        {
          title: '🚴 New Order Nearby!',
          body: `Order #${order.order_id || order._id} is waiting. Be the first to accept!`,
          sound: 'default',
          data: {
            type: 'new_order',
            orderId: order._id.toString(),
            orderMongoId: order._id?.toString?.() || '',
            link: `/delivery/orders/${order._id?.toString?.() || ''}`,
          },
          // Native app card: NEW FOOD DELIVERY, earning, drop km, collect cash, pickup, drop.
          alert: buildDeliveryAlertFields(payload),
        },
      );
      logger.info(`[FCM-Dispatch] new_order push results for order ${order._id}: ${JSON.stringify(fcmResults?.map?.(r => ({ success: r?.successCount, fail: r?.failureCount })) || 'void')}`);
    } catch (err) {
      logger.warn(`Push notifications failed for batch: ${err.message}`);
    }

    // Answers may come in while the messages are still going out: no phone may ring for an offer that is gone.
    const current = await FoodOrder.findById(order._id).select('orderStatus dispatch').lean();
    const isOpen = current?.dispatch?.status === 'unassigned' && DISPATCHABLE_STATUSES.includes(current.orderStatus);
    const takenBy = String(current?.dispatch?.deliveryPartnerId || '');
    const stillAsked = new Set(
      (isOpen ? current.dispatch.offeredTo : []).filter((offer) => offer.action === 'offered').map((offer) => String(offer.partnerId)),
    );
    const late = eligible.map((p) => String(p.partnerId)).filter((id) => id !== takenBy && !stillAsked.has(id));
    await takeBackOffers(order, late, isOpen
      ? { claimedBy: 'shared', reason: 'closed' }
      : { claimedBy: takenBy || 'cancelled', reason: 'claimed' });
    if (!isOpen) return order;

    // Re-check in 60s if no one accepts
    await addOrderJob({
      action: 'DISPATCH_TIMEOUT_CHECK',
      orderMongoId: order._id.toString(),
      orderId: order._id.toString(),
      attempt: attempt + 1
    }, { delay: 60000 });

    return order;
  } finally {
    await FoodOrder.findByIdAndUpdate(orderId, {
      $unset: { 'dispatch.dispatchingAt': '' },
    });
  }
}

/** Everyone who was asked has passed: ask the next riders now instead of when the minute is over. */
export async function continueSearchWhenNobodyLeft(orderId) {
  const radiusTiers = await getRadiusTiers();
  for (let i = 0; i < 20; i += 1) {
    const order = await FoodOrder.findById(orderId).select('dispatch').lean();
    if (order?.dispatch?.status !== 'unassigned') return;
    if ((order.dispatch.offeredTo || []).some((offer) => offer.action === 'offered')) return;
    if (!order.dispatch.dispatchingAt) {
      const attempt = Number(order.dispatch.dispatchAttempt || 1) + 1;
      // After the widest circle the running timer starts the search over and asks everyone again.
      if (attempt <= radiusTiers.length) await tryAutoAssign(orderId, { attempt, whenNobodyLeft: true });
      return;
    }
    // This round's messages are still going out.
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

/**
 * A rider has just taken an order. Their other open offers go to riders who have none yet, so orders that
 * come in together are spread. They keep an offer no free rider has; at their limit they keep none.
 * The next round asks them again.
 */
export async function releaseOtherOffers(riderId) {
  const rider = String(riderId);
  const [{ busy, full }, online] = await Promise.all([
    getRiderLoad(),
    FoodDeliveryPartner.distinct('_id', { availabilityStatus: 'online', status: 'approved' }),
  ]);
  const free = new Set(online.map(String).filter((id) => id !== rider && !busy.has(id)));
  const letsGo = (otherIds) => full.has(rider) || otherIds.some((id) => free.has(String(id)));

  const partnerId = new mongoose.Types.ObjectId(rider);
  const openToRider = {
    'dispatch.status': 'unassigned',
    orderStatus: { $in: DISPATCHABLE_STATUSES },
    'dispatch.offeredTo': { $elemMatch: { partnerId, action: 'offered' } },
  };
  const orders = await FoodOrder.find(openToRider).select('order_id orderId dispatch.offeredTo').lean();
  await Promise.all(orders.map(async (order) => {
    const others = order.dispatch.offeredTo
      .filter((offer) => offer.action === 'offered' && String(offer.partnerId) !== rider)
      .map((offer) => offer.partnerId);
    if (!letsGo(others)) return;
    const released = await FoodOrder.updateOne(
      { _id: order._id, ...openToRider },
      { $set: { 'dispatch.offeredTo.$[offer].action': 'timeout' } },
      { arrayFilters: [{ 'offer.partnerId': partnerId, 'offer.action': 'offered' }] },
    );
    if (!released.modifiedCount) return;
    await takeBackOffers(order, [rider], { claimedBy: 'shared', reason: 'closed' });
    if (!others.length) await continueSearchWhenNobodyLeft(order._id);
  }));

  // Loaded on use: grocery dispatch itself uses this file.
  const { releaseGroceryOffers } = await import('../../../quickCommerce/services/dispatch.service.js');
  await releaseGroceryOffers(rider, letsGo);
}

export async function processDispatchTimeout(orderId, partnerId, options = {}) {
  const order = await FoodOrder.findById(orderId);
  if (!order) return;

  if (order.dispatch?.status === 'accepted') {
    return; // Already accepted, stop hunting.
  }

  const stillAssigned = order.dispatch?.status === 'assigned' &&
    String(order.dispatch?.deliveryPartnerId) === String(partnerId) &&
    !order.dispatch?.acceptedAt;

  if (stillAssigned) {
    logger.info(`[Dispatch] Timeout for assigned partner ${partnerId} on order ${orderId}. Moving to next tier.`);
    const offer = order.dispatch.offeredTo.find(
      o => String(o.partnerId) === String(partnerId) && o.action === 'offered'
    );
    if (offer) offer.action = 'timeout';
    
    order.dispatch.status = 'unassigned';
    order.dispatch.deliveryPartnerId = null;
    await order.save();
    
    await removeDeliveryOffersForPartners([partnerId], orderId);
    logger.info(`[PM2 LOG] [Firebase DB] Removed timed-out offer from rider ${partnerId}`);

    const attempt = options.attempt || (order.dispatch?.offeredTo?.length || 0) + 1;
    await tryAutoAssign(orderId, { attempt });

  } else if (order.dispatch?.status === 'unassigned') {
    // Broadcast timeout: Mark ALL currently 'offered' riders as 'timeout'
    let updated = false;
    const timeoutPartnerIds = [];

    for (const entry of (order.dispatch?.offeredTo || [])) {
      if (entry.action === 'offered') {
        entry.action = 'timeout';
        timeoutPartnerIds.push(entry.partnerId.toString());
        updated = true;
      }
    }
    
    if (updated) {
      logger.info(`[PM2 LOG] [Dispatch] Marked broadcasted offers as timeout for order ${orderId}. Advancing cycle.`);
      await order.save();

      // Remove from Firebase RTDB so the frontend popup closes if it hasn't already
      if (timeoutPartnerIds.length > 0) {
        await removeDeliveryOffersForPartners(timeoutPartnerIds, orderId);
        logger.info(`[PM2 LOG] [Firebase DB] Cleaned up offers for ${timeoutPartnerIds.length} timed-out riders.`);
      }
    }

    const attempt = options.attempt || 1;
    await tryAutoAssign(orderId, { attempt });
  }
}


async function resendDeliveryNotificationForOrder(order, options = {}) {
  const activeStatuses = ['confirmed', 'preparing', 'ready_for_pickup'];
  if (!activeStatuses.includes(order.orderStatus)) {
    throw new ValidationError(`Cannot resend notification for order in status: ${order.orderStatus}`);
  }

  if (order.dispatch?.status === 'accepted' && order.dispatch?.deliveryPartnerId) {
    throw new ValidationError('A delivery partner has already accepted this order.');
  }

  const radiusTiers = await getRadiusTiers();
  const maxZoneRadius = radiusTiers[radiusTiers.length - 1];

  const paymentMethod = String(order.payment?.method || 'cash').toLowerCase();
  const requiredAmount = paymentMethod === 'cash' ? Number(order?.pricing?.total || 0) : 0;
  const preview = await listNearbyOnlineDeliveryPartners(order.restaurantId, {
    maxKm: maxZoneRadius,
    requiredAmount,
    allowOverLimitFallback: true,
    zoneOnly: true,
  });
  const shortlistedCount = Array.isArray(preview?.partners) ? preview.partners.length : 0;

  await clearDeliveryOffersForOrder(order, { includeAssignedPartner: true });
  const voipToken = String(options?.voipToken || '').trim();
  await resetDispatchForFreshHunt(order._id);

  let dispatchResult = await tryAutoAssign(order._id, {
    attempt: 1,
    blastAll: true,
    isResend: true,
  });

  if (!dispatchResult) {
    logger.warn(`[Dispatch] Resend retry for order ${order._id} after clearing dispatch lock`);
    await FoodOrder.findByIdAndUpdate(order._id, {
      $unset: { 'dispatch.dispatchingAt': '' },
    });
    dispatchResult = await tryAutoAssign(order._id, {
      attempt: 1,
      blastAll: true,
      isResend: true,
    });
  }

  if (!dispatchResult && shortlistedCount > 0) {
    logger.error(
      `[Dispatch] Resend failed to broadcast order ${order._id} despite ${shortlistedCount} shortlisted partners`,
    );
  }

  const refreshed = await FoodOrder.findById(order._id)
    .select('dispatch.offeredTo dispatch.status dispatch.deliveryPartnerId')
    .lean();
  const notifiedCount = Array.isArray(refreshed?.dispatch?.offeredTo)
    ? refreshed.dispatch.offeredTo.filter((entry) => entry?.action === 'offered').length
    : 0;
  const notifiedPartnerIds = Array.isArray(refreshed?.dispatch?.offeredTo)
    ? refreshed.dispatch.offeredTo
        .filter((entry) => entry?.action === 'offered' && entry?.partnerId)
        .map((entry) => String(entry.partnerId))
    : [];
  const io = getIO();
  const connectedSocketCount = io
    ? notifiedPartnerIds.reduce((count, pid) => {
        const roomName = rooms.delivery(pid);
        const roomSize = io?.sockets?.adapter?.rooms?.get(roomName)?.size || 0;
        return count + roomSize;
      }, 0)
    : 0;

  return {
    success: true,
    notifiedCount,
    shortlistedCount,
    requiredAmount,
    connectedSocketCount,
    searchRadiusKm: maxZoneRadius,
    dispatchStatus: refreshed?.dispatch?.status || 'unassigned',
  };
}

export async function resendDeliveryNotificationRestaurant(orderId, restaurantId, options = {}) {
  const identity = buildOrderIdentityFilter(orderId);
  const order = await FoodOrder.findOne({
    ...identity,
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  });

  if (!order) throw new NotFoundError('Order not found');
  return resendDeliveryNotificationForOrder(order, options);
}

export async function resendDeliveryNotificationAdmin(orderId, options = {}) {
  const identity = buildOrderIdentityFilter(orderId);
  const order = await FoodOrder.findOne(identity);
  if (!order) throw new NotFoundError('Order not found');
  return resendDeliveryNotificationForOrder(order, options);
}

/** Cancel any queued dispatch timeout job for an order. */
export async function cancelPendingDispatchJob(orderId) {
  await cancelDispatchTimeoutJob(String(orderId));
}

/** Reset dispatch hunt state when restaurant first accepts an order. */
export async function resetDispatchForFreshHunt(orderId) {
  await cancelDispatchTimeoutJob(String(orderId));
  await FoodOrder.findByIdAndUpdate(orderId, {
    $set: {
      'dispatch.status': 'unassigned',
      'dispatch.dispatchAttempt': 1,
      'dispatch.offeredTo': [],
    },
    $unset: {
      'dispatch.dispatchingAt': '',
      'dispatch.deliveryPartnerId': '',
      'dispatch.assignedAt': '',
    },
  });
}

/**
 * Check if there are any available online delivery partners in the zone or vicinity of a restaurant.
 * @param {Object} options
 * @param {string} [options.restaurantId]
 * @param {string} [options.zoneId]
 * @returns {Promise<{ available: boolean, count: number, reason: string }>}
 */
export async function checkRidersAvailabilityInZone({ restaurantId, zoneId } = {}) {
  let restaurant = null;
  if (restaurantId) {
    try {
      restaurant = await FoodRestaurant.findById(restaurantId)
        .select('location zoneId')
        .lean();
    } catch {
      // ignore invalid ObjectId format
    }
  }

  const effectiveZoneId = zoneId || restaurant?.zoneId;
  let zoneDoc = null;
  if (effectiveZoneId) {
    try {
      zoneDoc = await FoodZone.findById(effectiveZoneId)
        .select('coordinates isActive name')
        .lean();
    } catch {
      // ignore invalid ObjectId format
    }
  }

  const allOnline = await FoodDeliveryPartner.find({
    availabilityStatus: 'online',
    status: 'approved',
  })
    .select('_id status lastLat lastLng lastLocation')
    .lean();

  if (!allOnline || allOnline.length === 0) {
    return { available: false, count: 0, reason: 'no_online_riders' };
  }

  const capacityFullIds = await getCapacityFullDeliveryPartnerIds();
  const nonBusyRiders = allOnline.filter(
    (p) => !capacityFullIds.has(String(p._id))
  );

  if (nonBusyRiders.length === 0) {
    return { available: false, count: 0, reason: 'all_riders_busy' };
  }

  let zonePolygon = null;
  if (
    zoneDoc?.isActive !== false &&
    Array.isArray(zoneDoc?.coordinates) &&
    zoneDoc.coordinates.length >= 3
  ) {
    zonePolygon = zoneDoc.coordinates;
  }

  const restCoords = restaurant?.location?.coordinates;
  const hasRestCoords = Array.isArray(restCoords) && restCoords.length === 2;
  const rLng = hasRestCoords ? restCoords[0] : null;
  const rLat = hasRestCoords ? restCoords[1] : null;

  const eligibleRiders = nonBusyRiders.filter((p) => {
    const lat = p.lastLat ?? (Array.isArray(p.lastLocation?.coordinates) ? p.lastLocation.coordinates[1] : null);
    const lng = p.lastLng ?? (Array.isArray(p.lastLocation?.coordinates) ? p.lastLocation.coordinates[0] : null);

    if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
      if (zonePolygon) {
        return isPointInPolygon(lat, lng, zonePolygon);
      }
      if (rLat != null && rLng != null) {
        const d = haversineKm(rLat, rLng, lat, lng);
        return Number.isFinite(d) && d <= 15;
      }
      return true;
    }

    // Rider is online without recorded GPS (newly online or live-tracked)
    return true;
  });

  if (eligibleRiders.length === 0) {
    return { available: false, count: 0, reason: 'no_riders_in_zone' };
  }

  return {
    available: true,
    count: eligibleRiders.length,
    reason: 'available',
  };
}
