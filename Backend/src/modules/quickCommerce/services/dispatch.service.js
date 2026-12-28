import { GroceryOrder } from '../models/order.model.js';
import { GrocerySeller } from '../models/seller.model.js';
import { FoodDeliveryPartner } from '../../food/delivery/models/deliveryPartner.model.js';
import {
    acquireDeliveryAcceptanceLock, getDeliveryPartnerOrderCapacity, releaseDeliveryAcceptanceLock,
} from '../../food/delivery/services/deliveryMultiOrderSettings.service.js';
import { getRiderLoad, releaseOtherOffers } from '../../food/orders/services/order-dispatch.service.js';
import { ForbiddenError, ValidationError } from '../../../core/auth/errors.js';
import { logger } from '../../../utils/logger.js';
import { haversineMeters } from '../../../utils/geo.js';
import { ORDER_STATUS, RETURN_STATUS } from '../constants.js';
import { ConflictError, must, oid } from '../utils/http.js';
import { emit, notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';
import { rooms } from '../../../config/socket.js';
import { cancelNativeOrderAlert } from '../../../core/notifications/orderAlert.service.js';

/**
 * Finding a rider. Timers are dates on the order that the scheduler polls, so a restart loses
 * nothing and no extra queue is needed. A delivery goes shop to customer; a return pickup goes
 * customer to shop. Both use the same steps on their own part of the order.
 */
export const JOBS = {
    delivery: {
        path: 'dispatch',
        read: (order) => order.dispatch,
        open: { status: { $in: [ORDER_STATUS.ACCEPTED, ORDER_STATUS.PACKED] } },
        pay: (order) => order.riderEarning,
        onAccept: {},
    },
    return: {
        path: 'return.dispatch',
        read: (order) => order.return.dispatch,
        open: { 'return.status': RETURN_STATUS.APPROVED },
        pay: (order) => order.return.riderPay,
        onAccept: { 'return.status': RETURN_STATUS.PICKUP_ASSIGNED },
    },
};
export const jobOf = (kind) => {
    const job = JOBS[kind];
    if (!job) throw new ValidationError('Unknown job type');
    return job;
};

const shopStop = (seller) => ({
    name: seller.shopName, phone: seller.phone, lat: seller.location.coordinates[1], lng: seller.location.coordinates[0],
    address: [seller.address?.line, seller.address?.locality, seller.address?.city, seller.address?.pincode].filter(Boolean).join(', '),
});
const homeStop = (address) => ({
    name: address.name, phone: address.phone, lat: address.lat, lng: address.lng,
    address: [address.line, address.landmark, address.city, address.pincode].filter(Boolean).join(', '),
});

/** The job as the rider app shows it. Phone numbers only appear once the rider has accepted. */
export function jobView(kind, order, seller, { accepted = false } = {}) {
    const job = jobOf(kind);
    const state = job.read(order);
    const stops = kind === 'delivery' ? [shopStop(seller), homeStop(order.address)] : [homeStop(order.address), shopStop(seller)];
    if (!accepted) for (const stop of stops) stop.phone = '';
    const items = kind === 'delivery'
        ? order.items.map(({ name, variantName, quantity, image }) => ({ name, variantName, quantity, image }))
        : order.return.items.map((r) => {
            const item = order.items.find((i) => String(i._id) === String(r.itemId));
            return { name: item?.name, variantName: item?.variantName, quantity: r.quantity, image: item?.image };
        });
    return {
        module: 'grocery', kind, orderId: order._id, orderNumber: order.orderNumber, userId: order.userId,
        status: kind === 'delivery' ? order.status : order.return.status,
        pickup: stops[0], drop: stops[1], items, distanceKm: order.distanceKm, earning: job.pay(order),
        instructions: order.instructions,
        collectCash: kind === 'delivery' && order.payment.method === 'cod' ? order.pricing.payable : 0,
        paymentMethod: order.payment.method,
        acceptedAt: state.acceptedAt, reachedPickupAt: state.reachedPickupAt, pickedUpAt: state.pickedUpAt, reachedDropAt: state.reachedDropAt,
        offerEndsAt: state.status === 'searching' ? state.nextAttemptAt : null,
    };
}

const money = (v) => (Number.isFinite(Number(v)) ? String(Math.round(Number(v) * 100) / 100) : '');

/** Fields of the native ringing card (orderAlert.service.js); the app shows "NEW GROCERY DELIVERY". */
export function alertFields(view, seconds) {
    return {
        orderMongoId: String(view.orderId),
        alertKind: view.kind === 'delivery' ? 'grocery_offer' : 'grocery_return',
        ringSeconds: String(Math.max(10, Math.min(180, Math.round(seconds)))),
        amount: money(view.earning),
        displayOrderId: String(view.orderNumber || ''),
        dropKm: Number.isFinite(Number(view.distanceKm)) ? Number(view.distanceKm).toFixed(1) : '',
        collectCash: view.collectCash > 0 ? '1' : '0',
        orderAmount: view.collectCash > 0 ? money(view.collectCash) : '',
        pickupName: String(view.pickup?.name || ''),
        pickupAddress: String(view.pickup?.address || '').slice(0, 160),
        dropAddress: String(view.drop?.address || '').slice(0, 160),
    };
}

/** Online riders with room for another order, how far they are, and whether they have an order already. */
async function ridersNear(point) {
    const [{ busy, full }, riders] = await Promise.all([
        getRiderLoad(),
        FoodDeliveryPartner.find({ availabilityStatus: 'online', status: 'approved' }).select('_id lastLat lastLng').lean(),
    ]);
    return riders.filter((rider) => !full.has(String(rider._id))).map((rider) => {
        // Food offers orders to riders whose position is not saved, so grocery does too.
        const known = rider.lastLat != null && rider.lastLng != null;
        const meters = known ? haversineMeters(point.lat, point.lng, rider.lastLat, rider.lastLng) : 0;
        return { _id: rider._id, km: meters === null ? Infinity : meters / 1000, busy: busy.has(String(rider._id)) };
    });
}

/**
 * Sends one round of offers if the job is due. Each round looks further out; a circle nobody can be asked in
 * is skipped. The rules are those of food: in the first round riders without an order come first, and who
 * passed is not asked again, unless everyone has passed: then all are asked once more, one round later.
 */
export async function sendOffers(kind, orderId) {
    const job = jobOf(kind);
    const settings = await getSettings();
    const tiers = settings.dispatchRadiusKm.length ? settings.dispatchRadiusKm : [5];
    const now = new Date();
    const due = { [`${job.path}.status`]: 'searching', [`${job.path}.nextAttemptAt`]: { $lte: now }, ...job.open };
    const order = await GroceryOrder.findOneAndUpdate(
        { _id: orderId, ...due },
        { $set: { [`${job.path}.nextAttemptAt`]: new Date(now.getTime() + settings.riderOfferSeconds * 1000) }, $inc: { [`${job.path}.attempt`]: 1 } },
        { new: true },
    ).lean();
    if (!order) return 0;

    const state = job.read(order);
    const seller = await GrocerySeller.findById(order.sellerId).lean();
    const view = jobView(kind, order, seller);
    const passed = new Set(state.passedBy.map(String));
    const near = (await ridersNear(view.pickup)).filter((rider) => !passed.has(String(rider._id)));
    const within = (round) => near.filter((rider) => rider.km <= tiers[Math.min(round, tiers.length) - 1]);
    let round = state.attempt;
    let riders = within(round);
    while (!riders.length && round < tiers.length) riders = within(round += 1);
    if (!state.offeredTo.length && !passed.size) {
        const free = riders.filter((rider) => !rider.busy);
        if (free.length) riders = free;
    }

    const ids = riders.map((r) => r._id);
    const everyonePassed = !ids.length && passed.size > 0;
    const saved = await GroceryOrder.updateOne({ _id: order._id, [`${job.path}.status`]: 'searching' }, {
        $max: { [`${job.path}.attempt`]: round },
        ...(ids.length && { $addToSet: { [`${job.path}.offeredTo`]: { $each: ids } } }),
        ...(everyonePassed && {
            $set: { [`${job.path}.passedBy`]: [], [`${job.path}.nextAttemptAt`]: new Date(now.getTime() + settings.riderOfferSeconds * 2000) },
        }),
    });
    if (!saved.matchedCount) return 0;
    if (ids.length) {
        await Promise.all(ids.map((ownerId) => notify({
            ownerType: 'DELIVERY_PARTNER', ownerId, type: 'grocery_offer', orderId: order._id,
            title: kind === 'delivery' ? 'New grocery order' : 'Grocery return pickup',
            body: `${view.pickup.name}: earn ₹${view.earning}`,
            data: { kind, offer: JSON.stringify(view) },
            alert: alertFields(view, settings.riderOfferSeconds),
        })));
        // Answers may come in while the messages are still going out: no phone may ring for an offer that is gone.
        const current = job.read(await GroceryOrder.findById(order._id).lean() || order);
        const stillAsked = new Set((current.status === 'searching' ? current.offeredTo : []).map(String));
        closeOffers(order, kind, ids.filter((id) => !stillAsked.has(String(id))), current.deliveryPartnerId);
    }
    if (state.attempt === tiers.length + 1) {
        notifyAdmins({ title: 'No rider found yet', body: `${order.orderNumber} still has no rider. You can assign one by hand.`, orderId: order._id, push: true });
    }
    return riders.length;
}

/** Job: next round for everything still waiting for a rider. */
export async function sweepDispatch() {
    for (const [kind, job] of Object.entries(JOBS)) {
        const due = await GroceryOrder.find({
            [`${job.path}.status`]: 'searching', [`${job.path}.nextAttemptAt`]: { $lte: new Date() }, ...job.open,
        }).select('_id').limit(200).lean();
        for (const { _id } of due) {
            try {
                await sendOffers(kind, _id);
            } catch (err) {
                logger.error(`Grocery offers failed for ${_id}: ${err.message}`);
            }
        }
    }
}

/** Everyone who was asked has passed: ask the next riders now instead of when the round is over. */
async function searchOnWhenNobodyLeft(kind, order) {
    const { path, read } = jobOf(kind);
    if (read(order).offeredTo.length) return;
    const { modifiedCount } = await GroceryOrder.updateOne(
        { _id: order._id, [`${path}.status`]: 'searching', [`${path}.offeredTo`]: { $size: 0 } }, { $set: { [`${path}.nextAttemptAt`]: new Date() } },
    );
    if (modifiedCount) await sendOffers(kind, order._id);
}
const searchOnSoon = (kind, order) => {
    searchOnWhenNobodyLeft(kind, order).catch((err) => logger.error(`Grocery offers failed for ${order._id}: ${err.message}`));
};

/** The grocery half of releaseOtherOffers (food order-dispatch): `letsGo` gets the others who have the offer. */
export async function releaseGroceryOffers(riderId, letsGo) {
    const id = oid(riderId);
    for (const [kind, job] of Object.entries(JOBS)) {
        const offers = `${job.path}.offeredTo`;
        const openToRider = { ...job.open, [`${job.path}.status`]: 'searching', [offers]: id };
        for (const order of await GroceryOrder.find(openToRider).lean()) {
            if (!letsGo(job.read(order).offeredTo.filter((other) => String(other) !== String(id)))) continue;
            const left = await GroceryOrder.findOneAndUpdate({ _id: order._id, ...openToRider }, { $pull: { [offers]: id } }, { new: true }).lean();
            if (!left) continue;
            closeOffers(left, kind, [id]);
            searchOnSoon(kind, left);
        }
    }
}

/** Takes an offer off the screens of everyone it was sent to. */
export const closeOffers = (order, kind, offeredTo, exceptId = null) => {
    const others = (offeredTo || []).filter((id) => String(id) !== String(exceptId));
    for (const id of others) emit(rooms.delivery(id), 'grocery_offer_closed', { orderId: String(order._id), kind });
    // Stop the ring on phones that are still ringing for it (app closed).
    if (others.length) cancelNativeOrderAlert({ ownerType: 'DELIVERY_PARTNER', ownerIds: others, orderId: order._id, reason: 'closed' });
};

/**
 * Gives a job to a rider. It takes the same lock and the same limit as food orders, so a rider
 * cannot go over their limit by accepting one of each at the same moment.
 */
async function giveJob(kind, orderId, riderId, { byAdmin = false } = {}) {
    const job = jobOf(kind);
    const rider = must(await FoodDeliveryPartner.findById(riderId).select('name phone status availabilityStatus').lean(), 'Rider');
    if (rider.status !== 'approved') throw new ForbiddenError('This rider is not approved');
    if (!byAdmin && rider.availabilityStatus !== 'online') throw new ForbiddenError('Go online to accept orders');

    const lock = await acquireDeliveryAcceptanceLock(rider._id);
    if (!lock) throw new ConflictError('Another order is being accepted. Please try again');
    try {
        const capacity = await getDeliveryPartnerOrderCapacity(rider._id);
        if (!capacity.canAcceptMore) throw new ConflictError('The rider already has the maximum number of orders');
        const before = await GroceryOrder.findOneAndUpdate(
            {
                _id: orderId, ...job.open, [`${job.path}.status`]: 'searching',
                ...(byAdmin ? {} : { [`${job.path}.offeredTo`]: rider._id }),
            },
            {
                $set: {
                    [`${job.path}.status`]: 'accepted', [`${job.path}.deliveryPartnerId`]: rider._id, [`${job.path}.acceptedAt`]: new Date(),
                    [`${job.path}.nextAttemptAt`]: null, [`${job.path}.offeredTo`]: [], ...job.onAccept,
                },
            },
        ).lean();
        if (!before) throw new ConflictError('This order is no longer available');
        closeOffers(before, kind, job.read(before).offeredTo, rider._id);
        releaseOtherOffers(rider._id).catch((err) => logger.error(`Sharing the other offers of rider ${rider._id} failed: ${err.message}`));
        const about = { orderId, data: { riderName: rider.name || '' } };
        const name = rider.name || 'A rider';
        await notify({ ...about, ownerType: 'USER', ownerId: before.userId, title: 'Rider assigned', body: kind === 'delivery' ? `${name} will bring ${before.orderNumber}.` : `${name} will collect your return.` });
        await notify({ ...about, ownerType: 'SELLER', ownerId: before.sellerId, title: 'Rider assigned', body: `${name} will pick up order ${before.orderNumber}.` });
        return before._id;
    } finally {
        await releaseDeliveryAcceptanceLock(rider._id, lock);
    }
}
export const acceptOffer = (riderId, kind, orderId) => giveJob(kind, orderId, riderId);

export async function passOffer(riderId, kind, orderId) {
    const { path } = jobOf(kind);
    const order = await GroceryOrder.findOneAndUpdate(
        { _id: orderId, [`${path}.status`]: 'searching', [`${path}.offeredTo`]: oid(riderId) },
        { $pull: { [`${path}.offeredTo`]: oid(riderId) }, $addToSet: { [`${path}.passedBy`]: oid(riderId) } },
        { new: true },
    ).lean();
    if (order) searchOnSoon(kind, order);
    return { passed: true };
}

/** Admin: take the job off its rider (before pickup) and either give it to another or search again. */
export async function reassign(kind, orderId, riderId = null) {
    const job = jobOf(kind);
    const back = kind === 'delivery' ? {} : { 'return.status': RETURN_STATUS.APPROVED };
    const open = kind === 'delivery' ? job.open : { 'return.status': { $in: [RETURN_STATUS.APPROVED, RETURN_STATUS.PICKUP_ASSIGNED] } };
    const before = await GroceryOrder.findOneAndUpdate(
        { _id: orderId, ...open, [`${job.path}.pickedUpAt`]: null },
        {
            $set: {
                [`${job.path}.status`]: 'searching', [`${job.path}.deliveryPartnerId`]: null, [`${job.path}.acceptedAt`]: null,
                [`${job.path}.reachedPickupAt`]: null, [`${job.path}.attempt`]: 0, [`${job.path}.nextAttemptAt`]: new Date(), ...back,
            },
        },
    ).lean();
    if (!before) throw new ConflictError('The rider can only be changed before pickup');
    const previous = job.read(before).deliveryPartnerId;
    if (previous) {
        await notify({
            ownerType: 'DELIVERY_PARTNER', ownerId: previous, orderId, type: 'grocery_job_cancelled', title: 'Order moved to another rider',
            body: `${before.orderNumber} is no longer with you.`,
        });
    }
    if (riderId) {
        await giveJob(kind, orderId, riderId, { byAdmin: true });
        await notify({ ownerType: 'DELIVERY_PARTNER', ownerId: riderId, orderId, type: 'grocery_job_update', title: 'Grocery order assigned to you', body: before.orderNumber });
    } else await sendOffers(kind, orderId);
    return { orderId };
}
