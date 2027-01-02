import { Router } from 'express';
import { authRateLimiter, moneyRateLimiter } from '../../../middleware/rateLimit.js';
import { removeFirebaseDeviceToken, removeOwnerPushDevice, upsertFirebaseDeviceToken, upsertOwnerPushDevice } from '../../../core/notifications/firebase.service.js';
import { approvedOnly, can, ownerOnly, sellerAuth } from '../middleware/access.js';
import * as auth from '../services/sellerAuth.service.js';
import * as seller from '../services/seller.service.js';
import { deleteOwnAccount } from '../services/sellerDelete.service.js';
import * as products from '../services/product.service.js';
import * as orders from '../services/order.service.js';
import * as returns from '../services/return.service.js';
import * as customer from '../services/customer.service.js';
import { categoryTree } from '../services/catalog.service.js';
import { setStock } from '../services/stock.service.js';
import { created, h, oid, parse } from '../utils/http.js';
import { posRoutes } from './pos.routes.js';
import * as s from './schemas.js';

export const sellerRoutes = Router();

/* login */
sellerRoutes.post('/auth/otp', authRateLimiter, h((req) => auth.requestOtp(parse(s.sellerOtp, req.body))));
sellerRoutes.post('/auth/register', authRateLimiter, created((req) => auth.register(parse(s.sellerRegister, req.body))));
sellerRoutes.post('/auth/login', authRateLimiter, h((req) => auth.login(parse(s.sellerLogin, req.body))));
sellerRoutes.post('/auth/reset-password', authRateLimiter, h((req) => auth.resetPassword(parse(s.sellerReset, req.body))));
sellerRoutes.post('/auth/logout', h((req) => auth.logout(req.body?.refreshToken)));

sellerRoutes.use(sellerAuth);
const id = (req) => req.shop.sellerId;

/* account: open to shops still waiting for approval */
sellerRoutes.get('/me', h(async (req) => ({
    seller: auth.publicSeller(req.shop.seller), role: req.shop.role, permissions: req.shop.permissions,
    staff: req.shop.isOwner ? null : { _id: req.shop.accountId, name: req.shop.by.name },
})));
sellerRoutes.patch('/me', ownerOnly, h((req) => seller.updateProfile(id(req), parse(s.sellerProfile, req.body))));
sellerRoutes.patch('/me/availability', can('orders'), h((req) => seller.updateProfile(id(req), parse(s.sellerAvailability, req.body))));
sellerRoutes.post('/auth/change-password', authRateLimiter, h((req) => auth.changePassword(req.shop, parse(s.passwordChange, req.body))));
sellerRoutes.delete('/account', ownerOnly, authRateLimiter, h((req) => deleteOwnAccount(id(req), parse(s.accountDelete, req.body))));
const device = (req) => {
    const { token, platform, deviceId, nativeAlert } = parse(s.pushToken, req.body);
    return { ownerType: 'SELLER', ownerId: String(id(req)), token, platform, deviceId, nativeAlert };
};
// The app's phones are also kept as push devices, so a new order rings on them like a food order
// rings in the restaurant app. Staff phones ring for their shop.
sellerRoutes.post('/push-token', h(async (req) => {
    const d = device(req);
    await upsertFirebaseDeviceToken(d);
    if (d.platform === 'mobile') {
        await upsertOwnerPushDevice({ ownerType: d.ownerType, ownerId: d.ownerId, fcmToken: d.token, pushPlatform: 'mobile', devicePlatform: 'android', deviceId: d.deviceId, nativeAlert: d.nativeAlert });
    }
    return { saved: true };
}));
sellerRoutes.delete('/push-token', h(async (req) => {
    const d = device(req);
    await removeFirebaseDeviceToken(d);
    if (d.platform === 'mobile') await removeOwnerPushDevice({ ownerType: d.ownerType, ownerId: d.ownerId, fcmToken: d.token, deviceId: d.deviceId });
    return { removed: true };
}));
sellerRoutes.get('/notifications', h((req) => customer.listNotifications('SELLER', id(req), req.query)));
sellerRoutes.post('/notifications/read', h((req) => customer.readNotifications('SELLER', id(req), parse(s.readIds, req.body).ids)));
sellerRoutes.get('/tickets', h((req) => customer.listTickets({ ownerType: 'SELLER', ownerId: id(req) }, req.query)));
sellerRoutes.get('/tickets/:id', h((req) => customer.getOwnTicket({ ownerType: 'SELLER', ownerId: id(req) }, req.params.id)));
sellerRoutes.post('/tickets', created((req) => customer.openTicket('SELLER', id(req), parse(s.ticket, req.body))));
sellerRoutes.post('/tickets/:id/messages', h((req) => customer.replyTicket(req.params.id, parse(s.message, req.body), { ownerType: 'SELLER', ownerId: id(req) })));
sellerRoutes.get('/categories', h(() => categoryTree()));
sellerRoutes.get('/brands', h((req) => products.listBrands(req.query)));

sellerRoutes.use(approvedOnly);
sellerRoutes.get('/dashboard', can('orders', 'reports', 'finance'), h(async (req) => {
    const data = await seller.dashboard(id(req));
    return req.shop.permissions.includes('finance') ? data : { ...data, balances: null };
}));

/** Numbers for the menu. */
sellerRoutes.get('/waiting', h((req) => seller.waiting(id(req), req.shop.permissions)));

/* orders and returns */
const orderAccess = can('orders');
sellerRoutes.get('/orders', orderAccess, h((req) => seller.listOrders(id(req), req.query)));
sellerRoutes.get('/orders/:id', orderAccess, h((req) => seller.getOrder(id(req), req.params.id)));
const orderStep = (run) => [orderAccess, h(async (req) => { await run(req); return seller.getOrder(id(req), req.params.id); })];
sellerRoutes.post('/orders/:id/accept', orderStep((req) => orders.acceptOrder(id(req), req.params.id)));
sellerRoutes.post('/orders/:id/packed', orderStep((req) => orders.packOrder(id(req), req.params.id)));
sellerRoutes.post('/orders/:id/cancel', orderStep((req) => orders.cancelBySeller(id(req), req.params.id, parse(s.reason, req.body).reason)));
sellerRoutes.post('/orders/:id/return/decide', orderStep((req) => {
    const { approve, note } = parse(s.returnDecision, req.body);
    const mine = { sellerId: oid(id(req)) };
    return approve ? returns.approveReturn(req.params.id, mine) : returns.rejectReturn(req.params.id, note || 'The shop did not accept this return', mine);
}));
sellerRoutes.post('/orders/:id/return/received', orderStep((req) => returns.completeReturn(req.params.id, {
    ...parse(s.returnCheck, req.body), byRole: 'SELLER', filter: { sellerId: oid(id(req)) }, by: req.shop.by,
})));
sellerRoutes.post('/orders/:id/return/dispute', orderStep((req) => returns.disputeReturn(id(req), req.params.id, parse(s.noteNeeded, req.body).note)));

/* products and stock */
const productAccess = can('products');
sellerRoutes.get('/products', can('products', 'stock'), h((req) => products.manageProducts({ sellerId: id(req) }, req.query)));
sellerRoutes.post('/products', productAccess, created((req) => products.createProduct(id(req), parse(s.productNew, req.body), req.shop.by)));
sellerRoutes.get('/products/:id', can('products', 'stock'), h((req) => products.getProduct({ _id: req.params.id, sellerId: id(req) })));
sellerRoutes.patch('/products/:id', productAccess, h((req) => products.updateProduct(id(req), req.params.id, parse(s.productEdit, req.body))));
sellerRoutes.delete('/products/:id', productAccess, h((req) => products.deleteProduct({ _id: req.params.id, sellerId: id(req) })));
sellerRoutes.put('/products/:id/stock', can('stock', 'products'), h((req) => setStock({ sellerId: id(req), productId: req.params.id, ...parse(s.stockSet, req.body), by: req.shop.by })));
sellerRoutes.get('/stock/history', can('stock'), h((req) => products.stockMovements(id(req), req.query)));
sellerRoutes.get('/reviews', productAccess, h((req) => customer.listReviews({ sellerId: id(req), status: 'approved' }, { ...req.query, status: undefined })));

/* money */
const finance = can('finance');
sellerRoutes.get('/finance/balance', finance, h((req) => seller.getBalances(id(req))));
sellerRoutes.get('/finance/earnings', finance, h((req) => seller.listEarnings(id(req), req.query)));
sellerRoutes.get('/finance/withdrawals', finance, h((req) => seller.listWithdrawals({ sellerId: id(req) }, req.query)));
sellerRoutes.post('/finance/withdrawals', ownerOnly, moneyRateLimiter, created((req) => seller.requestWithdrawal(id(req), parse(s.withdrawal, req.body))));

/* campaigns */
sellerRoutes.get('/campaigns', can('campaigns'), h((req) => seller.openCampaigns(id(req))));
sellerRoutes.put('/campaigns/:id', can('campaigns'), h((req) => seller.answerCampaign(id(req), req.params.id, parse(s.campaignAnswer, req.body))));

/* staff */
sellerRoutes.get('/staff', ownerOnly, h((req) => seller.listStaff(id(req))));
sellerRoutes.post('/staff', ownerOnly, created((req) => seller.saveStaff(id(req), null, parse(s.staffNew, req.body))));
sellerRoutes.get('/staff/activity', ownerOnly, h((req) => seller.staffActivity(id(req), req.query)));
sellerRoutes.get('/staff/cash', ownerOnly, h((req) => seller.staffCash(id(req))));
sellerRoutes.post('/staff/cash', ownerOnly, created((req) => seller.recordStaffCash(id(req), parse(s.staffCash, req.body))));
sellerRoutes.patch('/staff/:id', ownerOnly, h((req) => seller.saveStaff(id(req), req.params.id, parse(s.staffEdit, req.body))));
sellerRoutes.delete('/staff/:id', ownerOnly, h((req) => seller.deleteStaff(id(req), req.params.id)));

sellerRoutes.use('/pos', posRoutes);
