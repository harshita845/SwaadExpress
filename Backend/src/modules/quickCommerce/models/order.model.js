import mongoose from 'mongoose';
import { roundMoneyPaths } from '../../../utils/moneySchema.js';
import { ORDER_STATUSES, ORDER_STATUS, RETURN_STATUSES, RETURN_STATUS } from '../constants.js';

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

/**
 * One customer checkout. A cart can hold items from several shops: each shop gets its own order
 * (its own rider, status and payout) and the checkout ties them to one payment.
 */
const checkoutSchema = new Schema(
    {
        userId: { type: ObjectId, ref: 'FoodUser', required: true },
        orderIds: { type: [ObjectId], ref: 'GroceryOrder', default: [] },
        idempotencyKey: { type: String, required: true },
        total: { type: Number, required: true },
        walletPaid: { type: Number, default: 0 },
        payable: { type: Number, required: true },
        couponId: { type: ObjectId, ref: 'GroceryCoupon', default: null },
        couponCode: { type: String, default: '' },
        payment: {
            method: { type: String, enum: ['cod', 'online', 'wallet'], required: true },
            status: {
                type: String,
                enum: ['not_required', 'created', 'paid', 'expired', 'late_refunded'],
                default: 'not_required',
            },
            gatewayOrderId: { type: String, default: '' },
            gatewayPaymentId: { type: String, default: '' },
            paidAt: { type: Date, default: null },
            expiresAt: { type: Date, default: null },
            /** When to ask the gateway about this payment again; continues after expiry for late payments. */
            nextCheckAt: { type: Date, default: null },
        },
        /** The coupon use is given back once every order of the checkout is cancelled. */
        cancelledOrders: { type: Number, default: 0 },
    },
    { collection: 'grocery_checkouts', timestamps: true },
);
checkoutSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
checkoutSchema.index({ 'payment.nextCheckAt': 1 }, { partialFilterExpression: { 'payment.nextCheckAt': { $type: 'date' } } });
checkoutSchema.index({ 'payment.gatewayOrderId': 1 }, { sparse: true });
roundMoneyPaths(checkoutSchema, ['total', 'walletPaid', 'payable']);

const itemSchema = new Schema({
    productId: { type: ObjectId, ref: 'GroceryProduct', required: true },
    variantId: { type: ObjectId, required: true },
    name: { type: String, required: true },
    variantName: { type: String, default: '' },
    image: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    mrp: { type: Number, required: true },
    price: { type: Number, required: true }, // paid per unit, after any campaign discount
    lineTotal: { type: Number, required: true },
    couponShare: { type: Number, default: 0 },
    commission: { type: Number, default: 0 },
    sellerEarning: { type: Number, default: 0 },
    campaignId: { type: ObjectId, ref: 'GroceryCampaign', default: null },
    gstRate: { type: Number, default: 0 },
    hsnCode: { type: String, default: '' },
    isReturnable: { type: Boolean, default: true },
});

const dispatchFields = () => ({
    status: { type: String, enum: ['idle', 'searching', 'accepted'], default: 'idle' },
    deliveryPartnerId: { type: ObjectId, ref: 'FoodDeliveryPartner', default: null },
    offeredTo: { type: [ObjectId], default: [] },
    passedBy: { type: [ObjectId], default: [] },
    attempt: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: null },
    acceptedAt: { type: Date, default: null },
    reachedPickupAt: { type: Date, default: null },
    pickedUpAt: { type: Date, default: null },
    reachedDropAt: { type: Date, default: null },
});

const orderSchema = new Schema(
    {
        orderNumber: { type: String, required: true },
        checkoutId: { type: ObjectId, ref: 'GroceryCheckout', required: true },
        userId: { type: ObjectId, ref: 'FoodUser', required: true },
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true },
        items: { type: [itemSchema], required: true },
        address: {
            label: { type: String, default: 'Home' },
            name: { type: String, default: '' },
            phone: { type: String, default: '' },
            line: { type: String, required: true },
            landmark: { type: String, default: '' },
            city: { type: String, default: '' },
            pincode: { type: String, default: '' },
            lat: { type: Number, required: true },
            lng: { type: Number, required: true },
        },
        instructions: { type: String, trim: true, default: '', maxlength: 500 },
        pricing: {
            subtotal: { type: Number, required: true },
            couponDiscount: { type: Number, default: 0 },
            deliveryFee: { type: Number, default: 0 },
            handlingFee: { type: Number, default: 0 },
            platformFee: { type: Number, default: 0 },
            tip: { type: Number, default: 0 },
            total: { type: Number, required: true },
            walletPaid: { type: Number, default: 0 },
            payable: { type: Number, required: true }, // collected online or in cash
        },
        distanceKm: { type: Number, default: 0 },
        commission: { type: Number, default: 0 },
        sellerEarning: { type: Number, default: 0 },
        /** Taken back from the seller after a refunded return. */
        sellerReversal: { type: Number, default: 0 },
        sellerPayoutAt: { type: Date, default: null },
        riderEarning: { type: Number, default: 0 }, // delivery pay + tip
        payment: {
            method: { type: String, enum: ['cod', 'online', 'wallet'], required: true },
            status: { type: String, enum: ['pending', 'paid', 'collected', 'refunded', 'failed'], default: 'pending' },
        },
        refundedAmount: { type: Number, default: 0 },
        status: { type: String, enum: ORDER_STATUSES, default: ORDER_STATUS.PLACED },
        statusHistory: {
            type: [{
                _id: false,
                status: String,
                at: { type: Date, default: Date.now },
                byRole: { type: String, default: 'SYSTEM' },
                note: { type: String, default: '' },
            }],
            default: [],
        },
        sellerDeadlineAt: { type: Date, default: null },
        acceptedAt: { type: Date, default: null },
        packedAt: { type: Date, default: null },
        deliveredAt: { type: Date, default: null },
        cancelledAt: { type: Date, default: null },
        cancelledBy: { type: String, default: '' },
        cancelReason: { type: String, default: '' },
        stockReleased: { type: Boolean, default: false },
        dispatch: dispatchFields(),
        dropOtp: { type: String, default: '', select: false },
        dropOtpAttempts: { type: Number, default: 0, select: false },
        return: {
            status: { type: String, enum: RETURN_STATUSES, default: RETURN_STATUS.NONE },
            items: {
                type: [{ _id: false, itemId: ObjectId, quantity: Number, refund: Number, restockQuantity: { type: Number, default: 0 } }],
                default: [],
            },
            reason: { type: String, default: '' },
            images: { type: [String], default: [] },
            refundAmount: { type: Number, default: 0 },
            riderPay: { type: Number, default: 0 },
            /** True once the rider handed the goods to the store, which is when the pay is earned. */
            riderPayEarned: { type: Boolean, default: false },
            requestedAt: { type: Date, default: null },
            decidedAt: { type: Date, default: null },
            refundedAt: { type: Date, default: null },
            note: { type: String, default: '' },
            dispatch: dispatchFields(),
            otp: { type: String, default: '', select: false },
            otpAttempts: { type: Number, default: 0, select: false },
        },
    },
    { collection: 'grocery_orders', timestamps: true },
);
orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ checkoutId: 1 });
orderSchema.index({ status: 1, sellerDeadlineAt: 1 });
orderSchema.index({ 'dispatch.status': 1, 'dispatch.nextAttemptAt': 1 });
orderSchema.index({ 'dispatch.deliveryPartnerId': 1, status: 1 });
orderSchema.index({ 'return.status': 1, 'return.dispatch.nextAttemptAt': 1 });
orderSchema.index({ 'return.dispatch.deliveryPartnerId': 1, 'return.status': 1 });
roundMoneyPaths(orderSchema, [
    'items.price', 'items.mrp', 'items.lineTotal', 'items.couponShare', 'items.commission', 'items.sellerEarning',
    'pricing.subtotal', 'pricing.couponDiscount', 'pricing.deliveryFee', 'pricing.handlingFee', 'pricing.platformFee',
    'pricing.tip', 'pricing.total', 'pricing.walletPaid', 'pricing.payable',
    'commission', 'sellerEarning', 'sellerReversal', 'riderEarning', 'refundedAmount', 'return.refundAmount', 'return.riderPay',
]);

export const GroceryCheckout = mongoose.model('GroceryCheckout', checkoutSchema);
export const GroceryOrder = mongoose.model('GroceryOrder', orderSchema);
