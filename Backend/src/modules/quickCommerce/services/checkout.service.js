import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { GroceryCheckout, GroceryOrder } from '../models/order.model.js';
import { GroceryCart } from '../models/customer.model.js';
import { GroceryCoupon, GroceryCouponUse } from '../models/marketing.model.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordTransaction } from '../../../core/payments/transaction.service.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { withTransaction, sessionOpts } from '../../../utils/dbTransaction.js';
import { addMoney, eqMoney, gtMoney, isPositiveMoney, ltMoney, toPaise } from '../../../utils/money.js';
import { logger } from '../../../utils/logger.js';
import { ORDER_STATUS } from '../constants.js';
import { ConflictError, must } from '../utils/http.js';
import { buildQuote } from './pricing.service.js';
import { changeStock } from './stock.service.js';
import { gateway } from './gateway.service.js';
import { notify, notifyAdmins, sellerAlertFields } from './notify.service.js';
import { getSettings } from './settings.service.js';
import { cancelOrderInSession } from './order.service.js';

const MINUTE = 60 * 1000;
const LATE_CHECK_WINDOW = 6 * 60 * MINUTE;

// Same style as food order numbers (FOD-1234567): GRO- and 7 digits. Checked against saved orders,
// so a repeat is picked again instead of failing the checkout on the unique index.
async function newOrderNumbers(count) {
    const picked = new Set();
    while (picked.size < count) {
        const number = `GRO-${crypto.randomInt(1000000, 10000000)}`;
        if (!picked.has(number) && !(await GroceryOrder.exists({ orderNumber: number }))) picked.add(number);
    }
    return [...picked];
}

async function takeCoupon(coupon, userId, checkoutId, session) {
    const claimed = await GroceryCoupon.updateOne(
        { _id: coupon._id, isActive: true, ...(coupon.usageLimit > 0 ? { usedCount: { $lt: coupon.usageLimit } } : {}) },
        { $inc: { usedCount: 1 } },
        sessionOpts(session),
    );
    if (!claimed.modifiedCount) throw new ConflictError('This coupon is fully used');
    const uses = await GroceryCouponUse.find({ couponId: coupon._id, userId }).select('seq').session(session).lean();
    const taken = new Set(uses.map((u) => u.seq));
    let seq = 1;
    while (taken.has(seq)) seq += 1;
    if (coupon.perUserLimit > 0 && seq > coupon.perUserLimit) throw new ConflictError('You have already used this coupon');
    await GroceryCouponUse.create([{ couponId: coupon._id, userId, checkoutId, seq }], sessionOpts(session));
}

/** What the app needs to open the payment window, or to go straight to the success page. */
async function checkoutView(checkout, user = null) {
    const orders = await GroceryOrder.find({ checkoutId: checkout._id }).select('orderNumber sellerId status pricing cancelReason refundedAmount').lean();
    const awaiting = checkout.payment.status === 'created';
    return {
        checkoutId: checkout._id,
        total: checkout.total,
        walletPaid: checkout.walletPaid,
        payable: checkout.payable,
        paymentMethod: checkout.payment.method,
        paymentStatus: checkout.payment.status,
        expiresAt: checkout.payment.expiresAt,
        orders,
        razorpay: awaiting && checkout.payment.gatewayOrderId ? {
            key: gateway.keyId(),
            orderId: checkout.payment.gatewayOrderId,
            amount: toPaise(checkout.payable),
            currency: 'INR',
            name: 'SwaadExpress',
            prefill: { name: user?.name || '', contact: user?.phone || '', email: user?.email || '' },
        } : null,
    };
}

async function openGatewayOrder(checkout) {
    if (checkout.payment.status !== 'created' || checkout.payment.gatewayOrderId) return checkout;
    let created;
    try {
        created = await gateway.createOrder(toPaise(checkout.payable), `GRO-${checkout._id}`);
    } catch (err) {
        logger.error(`Grocery payment could not be started for ${checkout._id}: ${err?.error?.description || err.message}`);
        await expireCheckout(checkout._id, { final: true });
        throw new ConflictError('The payment could not be started. Please try again');
    }
    return GroceryCheckout.findByIdAndUpdate(checkout._id, { $set: { 'payment.gatewayOrderId': created.id } }, { new: true }).lean();
}

export async function placeOrder(userId, input) {
    const { idempotencyKey, address, paymentMethod, useWallet, couponCode, tip, instructions, expectedTotal } = input;
    const user = must(await FoodUser.findById(userId).select('name phone email').lean(), 'Account');

    // A repeated tap or a retried request gets the first result back.
    const previous = await GroceryCheckout.findOne({ userId, idempotencyKey }).lean();
    if (previous) return checkoutView(await openGatewayOrder(previous), user);

    const cart = await GroceryCart.findOne({ userId }).lean();
    if (!cart?.items?.length) throw new ValidationError('Your cart is empty');
    const quote = await buildQuote({
        userId, items: cart.items, address, couponCode, tip, useWallet: useWallet || paymentMethod === 'wallet', strictCoupon: true,
    });
    const { settings, shops, issues, coupon, totals } = quote;

    if (!settings.isEnabled) throw new ValidationError('Grocery orders are paused right now');
    if (issues.length) throw new ValidationError(`${issues[0].name}: ${issues[0].problem}`);
    if (ltMoney(totals.subtotal, settings.minOrderValue)) throw new ValidationError(`The minimum order is ₹${settings.minOrderValue}`);
    if (expectedTotal !== undefined && !eqMoney(expectedTotal, totals.total)) throw new ConflictError('Prices have changed. Please check your cart again');
    const walletUsed = isPositiveMoney(totals.walletPaid);
    if (walletUsed && !settings.walletEnabled) throw new ValidationError('Wallet payment is not available');
    if (paymentMethod === 'wallet' && isPositiveMoney(totals.payable)) throw new ValidationError('Not enough money in the wallet');

    const method = isPositiveMoney(totals.payable) ? paymentMethod : 'wallet';
    if (method === 'cod') {
        if (!settings.codEnabled) throw new ValidationError('Cash on delivery is not available');
        if (settings.maxCodOrder > 0 && gtMoney(totals.payable, settings.maxCodOrder)) {
            throw new ValidationError(`Cash on delivery is available up to ₹${settings.maxCodOrder}`);
        }
    }
    if (method === 'online' && (!settings.onlineEnabled || !gateway.isReady())) throw new ValidationError('Online payment is not available right now');
    const waiting = method === 'online';

    const numbers = await newOrderNumbers(shops.length);
    let checkout;
    try {
        checkout = await withTransaction(async (session) => {
            const now = new Date();
            const checkoutId = new mongoose.Types.ObjectId();
            const orders = shops.map((shop, i) => ({
                _id: new mongoose.Types.ObjectId(),
                orderNumber: numbers[i],
                checkoutId, userId, sellerId: shop.seller._id,
                items: shop.lines.map((line) => ({
                    productId: line.productId, variantId: line.variantId, name: line.name, variantName: line.variantName, image: line.image,
                    quantity: line.quantity, mrp: line.mrp, price: line.price, lineTotal: line.lineTotal, couponShare: line.couponShare,
                    commission: line.commission, sellerEarning: line.sellerEarning, campaignId: line.campaignId,
                    gstRate: line.product.gstRate, hsnCode: line.product.hsnCode, isReturnable: line.product.isReturnable,
                })),
                address: { ...address, name: address.name || user.name || '', phone: address.phone || user.phone },
                instructions,
                pricing: {
                    subtotal: shop.subtotal, couponDiscount: shop.couponDiscount, deliveryFee: shop.deliveryFee, handlingFee: shop.handlingFee,
                    platformFee: shop.platformFee, tip: shop.tip, total: shop.total, walletPaid: shop.walletPaid, payable: shop.payable,
                },
                distanceKm: shop.distanceKm,
                commission: addMoney(0, ...shop.lines.map((l) => l.commission)),
                sellerEarning: addMoney(0, ...shop.lines.map((l) => l.sellerEarning)),
                riderEarning: addMoney(shop.riderPay, shop.tip),
                payment: { method, status: method === 'wallet' ? 'paid' : 'pending' },
                status: waiting ? ORDER_STATUS.PAYMENT_PENDING : ORDER_STATUS.PLACED,
                statusHistory: [{ status: waiting ? ORDER_STATUS.PAYMENT_PENDING : ORDER_STATUS.PLACED, at: now, byRole: 'USER' }],
                sellerDeadlineAt: waiting ? null : new Date(now.getTime() + settings.sellerAcceptSeconds * 1000),
            }));

            const [doc] = await GroceryCheckout.create([{
                _id: checkoutId, userId, idempotencyKey, orderIds: orders.map((o) => o._id),
                total: totals.total, walletPaid: totals.walletPaid, payable: totals.payable,
                couponId: coupon?._id || null, couponCode: coupon?.code || '',
                payment: {
                    method,
                    status: waiting ? 'created' : 'not_required',
                    expiresAt: waiting ? new Date(now.getTime() + settings.paymentMinutes * MINUTE) : null,
                    nextCheckAt: waiting ? new Date(now.getTime() + 1.5 * MINUTE) : null,
                },
            }], sessionOpts(session));
            for (const order of orders) {
                for (const item of order.items) {
                    await changeStock({
                        sellerId: order.sellerId, productId: item.productId, variantId: item.variantId, change: -item.quantity,
                        reason: 'order', referenceId: order._id, label: item.name,
                    }, session);
                }
            }
            await GroceryOrder.create(orders, { ...sessionOpts(session), ordered: true });
            if (coupon) await takeCoupon(coupon, userId, checkoutId, session);
            if (walletUsed) {
                await recordTransaction({
                    entityId: userId, type: 'debit', amount: totals.walletPaid, category: 'order_payment', module: 'grocery',
                    description: `Grocery order ${orders.map((o) => o.orderNumber).join(', ')}`,
                    idempotencyKey: `grocery_pay:${checkoutId}`, metadata: { checkoutId: String(checkoutId) }, session,
                });
            }
            // An unpaid order keeps the cart, so a failed payment does not lose it.
            if (!waiting) await GroceryCart.updateOne({ userId }, { $set: { items: [], storeId: null } }, sessionOpts(session));
            return doc.toObject();
        });
    } catch (err) {
        if (err?.code === 11000) {
            const twin = await GroceryCheckout.findOne({ userId, idempotencyKey }).lean();
            if (twin) return checkoutView(await openGatewayOrder(twin), user);
            if (err.keyPattern?.couponId) throw new ConflictError('You have already used this coupon');
        }
        throw err;
    }

    if (waiting) checkout = await openGatewayOrder(checkout);
    else await announceNewOrders(checkout._id);
    return checkoutView(checkout, user);
}

async function announceNewOrders(checkoutId) {
    const orders = await GroceryOrder.find({ checkoutId, status: ORDER_STATUS.PLACED }).lean();
    for (const order of orders) {
        await notify({
            ownerType: 'SELLER', ownerId: order.sellerId, type: 'grocery_new_order', orderId: order._id,
            title: 'New order', body: `${order.orderNumber}: ${order.items.length} item${order.items.length > 1 ? 's' : ''}, ₹${order.pricing.subtotal}`,
            data: { orderNumber: order.orderNumber, acceptBy: order.sellerDeadlineAt?.toISOString() || '' },
            alert: sellerAlertFields(order),
        });
        await notify({
            ownerType: 'USER', ownerId: order.userId, orderId: order._id,
            title: 'Order placed', body: `Your grocery order ${order.orderNumber} has been sent to the shop.`, data: { status: order.status },
        });
        // The admin panel sounds its order alert, as it does for a new food order.
        notifyAdmins({ title: 'New grocery order', body: `${order.orderNumber}: ₹${order.pricing.total}`, orderId: order._id, ring: true });
    }
}

/**
 * Records a captured payment. Runs from the app's confirmation and from the checker, whichever is
 * first. Money that arrives after the order expired goes to the customer's wallet.
 */
async function markPaid(checkoutId, paymentId) {
    const settings = await getSettings();
    const outcome = await withTransaction(async (session) => {
        const now = new Date();
        const paid = { 'payment.gatewayPaymentId': paymentId, 'payment.paidAt': now, 'payment.nextCheckAt': null };
        const checkout = await GroceryCheckout.findOneAndUpdate(
            { _id: checkoutId, 'payment.status': 'created' }, { $set: { ...paid, 'payment.status': 'paid' } }, { new: true, ...sessionOpts(session) },
        ).lean();
        if (checkout) {
            await GroceryOrder.updateMany(
                { checkoutId, status: ORDER_STATUS.PAYMENT_PENDING },
                {
                    $set: { status: ORDER_STATUS.PLACED, 'payment.status': 'paid', sellerDeadlineAt: new Date(now.getTime() + settings.sellerAcceptSeconds * 1000) },
                    $push: { statusHistory: { status: ORDER_STATUS.PLACED, at: now, byRole: 'SYSTEM', note: 'Payment received' } },
                },
                sessionOpts(session),
            );
            await GroceryCart.updateOne({ userId: checkout.userId }, { $set: { items: [], storeId: null } }, sessionOpts(session));
            return 'placed';
        }
        const late = await GroceryCheckout.findOneAndUpdate(
            { _id: checkoutId, 'payment.status': 'expired' }, { $set: { ...paid, 'payment.status': 'late_refunded' } }, { new: true, ...sessionOpts(session) },
        ).lean();
        if (!late) return 'already_done';
        await recordTransaction({
            entityId: late.userId, type: 'credit', amount: late.payable, category: 'order_refund', module: 'grocery',
            description: 'Grocery payment received after the order had expired', idempotencyKey: `grocery_late:${late._id}`,
            gatewayPaymentId: paymentId, metadata: { checkoutId: String(late._id) }, session,
        });
        return 'late';
    });
    if (outcome === 'placed') await announceNewOrders(checkoutId);
    if (outcome === 'late') {
        const checkout = await GroceryCheckout.findById(checkoutId).lean();
        await notify({
            ownerType: 'USER', ownerId: checkout.userId, type: 'grocery_wallet', title: 'Payment added to your wallet',
            body: `₹${checkout.payable} arrived after your order had expired, so it is in your SwaadExpress wallet.`,
        });
    }
    return outcome;
}

/** True when this gateway payment really covers the checkout. Captures it if the bank only blocked the money. */
async function settlePayment(checkout, payment) {
    const matches = payment?.order_id === checkout.payment.gatewayOrderId
        && Number(payment.amount) === toPaise(checkout.payable) && (payment.currency || 'INR') === 'INR';
    if (!matches) return false;
    if (payment.status === 'captured') return true;
    if (payment.status !== 'authorized') return false;
    const captured = await gateway.capture(payment.id, toPaise(checkout.payable));
    return captured?.status === 'captured';
}

export async function confirmPayment(userId, checkoutId, { paymentId, signature }) {
    const checkout = must(await GroceryCheckout.findOne({ _id: checkoutId, userId }).lean(), 'Payment');
    if (checkout.payment.status !== 'paid') {
        if (!checkout.payment.gatewayOrderId || !gateway.verifySignature(checkout.payment.gatewayOrderId, paymentId, signature)) {
            throw new ValidationError('This payment could not be verified');
        }
        if (!(await settlePayment(checkout, await gateway.fetchPayment(paymentId)))) {
            throw new ConflictError('The payment is not complete yet. We will update your order as soon as the bank confirms it');
        }
        await markPaid(checkout._id, paymentId);
    }
    return checkoutView(await GroceryCheckout.findById(checkout._id).lean());
}

export async function getCheckout(userId, checkoutId) {
    const user = await FoodUser.findById(userId).select('name phone email').lean();
    return checkoutView(must(await GroceryCheckout.findOne({ _id: checkoutId, userId }).lean(), 'Checkout'), user);
}

/** Customer closed the payment window. The money check still runs, in case they had already paid. */
export async function abandonCheckout(userId, checkoutId) {
    const checkout = must(await GroceryCheckout.findOne({ _id: checkoutId, userId }).lean(), 'Checkout');
    if (checkout.payment.status === 'created') await checkPayment(checkout, { giveUp: true });
    return getCheckout(userId, checkoutId);
}

/** Releases the stock, wallet money and coupon held by an unpaid checkout. */
export async function expireCheckout(checkoutId, { final = false } = {}) {
    return withTransaction(async (session) => {
        const checkout = await GroceryCheckout.findOneAndUpdate(
            { _id: checkoutId, 'payment.status': 'created' },
            { $set: { 'payment.status': 'expired', 'payment.nextCheckAt': final ? null : new Date(Date.now() + 30 * MINUTE) } },
            { new: true, ...sessionOpts(session) },
        ).lean();
        if (!checkout) return false;
        for (const orderId of checkout.orderIds) {
            await cancelOrderInSession(orderId, { from: [ORDER_STATUS.PAYMENT_PENDING], byRole: 'SYSTEM', reason: 'Payment was not completed' }, session);
        }
        return true;
    });
}

async function checkPayment(checkout, { giveUp = false } = {}) {
    const { status, gatewayOrderId, expiresAt } = checkout.payment;
    let reachable = true;
    if (gatewayOrderId) {
        try {
            for (const payment of await gateway.paymentsOfOrder(gatewayOrderId)) {
                if (await settlePayment(checkout, payment)) return await markPaid(checkout._id, payment.id);
            }
        } catch (err) {
            reachable = false;
            logger.warn(`Grocery payment check failed for ${checkout._id}: ${err?.error?.description || err.message}`);
        }
    }
    const now = Date.now();
    if (status === 'created') {
        // The gateway did not answer: keep the order a little longer rather than cancel a paid one.
        const deadline = expiresAt.getTime() + (reachable ? 0 : 10 * MINUTE);
        if (now >= deadline || (giveUp && reachable)) return expireCheckout(checkout._id, { final: !gatewayOrderId });
        const elapsed = now - new Date(checkout.createdAt).getTime();
        const next = reachable ? Math.min(expiresAt.getTime(), now + Math.max(MINUTE, elapsed)) : now + MINUTE;
        return GroceryCheckout.updateOne({ _id: checkout._id, 'payment.status': 'created' }, { $set: { 'payment.nextCheckAt': new Date(next) } });
    }
    const stillWatching = now < expiresAt.getTime() + LATE_CHECK_WINDOW;
    return GroceryCheckout.updateOne(
        { _id: checkout._id, 'payment.status': 'expired' },
        { $set: { 'payment.nextCheckAt': stillWatching ? new Date(now + 60 * MINUTE) : null } },
    );
}

/** Job: settles payments whose app never came back to confirm. */
export async function sweepPayments() {
    for (let i = 0; i < 100; i += 1) {
        // Moving the time first means two schedulers cannot work on the same payment.
        const checkout = await GroceryCheckout.findOneAndUpdate(
            { 'payment.nextCheckAt': { $lte: new Date() }, 'payment.status': { $in: ['created', 'expired'] } },
            { $set: { 'payment.nextCheckAt': new Date(Date.now() + 2 * MINUTE) } },
            { new: true },
        ).lean();
        if (!checkout) return;
        try {
            await checkPayment(checkout);
        } catch (err) {
            logger.error(`Grocery payment sweep failed for ${checkout._id}: ${err.message}`);
        }
    }
}
