import {
    isRazorpayConfigured, getRazorpayKeyId, getRazorpayInstance, createRazorpayOrder,
    fetchRazorpayPayment, verifyPaymentSignature,
} from '../../food/orders/helpers/razorpay.helper.js';

/**
 * The Razorpay account food already uses. An object rather than plain exports so tests can
 * swap the methods for fakes.
 */
export const gateway = {
    isReady: () => isRazorpayConfigured(),
    keyId: () => getRazorpayKeyId(),
    createOrder: (amountPaise, receipt) => createRazorpayOrder(amountPaise, 'INR', receipt),
    verifySignature: (orderId, paymentId, signature) => verifyPaymentSignature(orderId, paymentId, signature),
    fetchPayment: (paymentId) => fetchRazorpayPayment(paymentId),
    async paymentsOfOrder(gatewayOrderId) {
        const result = await getRazorpayInstance().orders.fetchPayments(gatewayOrderId);
        return result?.items || [];
    },
    capture: (paymentId, amountPaise) => getRazorpayInstance().payments.capture(paymentId, amountPaise, 'INR'),
};
