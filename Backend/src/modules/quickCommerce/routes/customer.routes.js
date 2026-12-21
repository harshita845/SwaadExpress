import { Router } from 'express';
import { authMiddleware } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { apiRateLimiter, moneyRateLimiter } from '../../../middleware/rateLimit.js';
import { groceryOn } from '../middleware/access.js';
import { GroceryOrder } from '../models/order.model.js';
import * as catalog from '../services/catalog.service.js';
import * as home from '../services/home.service.js';
import * as customer from '../services/customer.service.js';
import * as checkout from '../services/checkout.service.js';
import * as orders from '../services/order.service.js';
import { requestReturn } from '../services/return.service.js';
import { listCoupons } from '../services/pricing.service.js';
import { getSettings, publicSettings } from '../services/settings.service.js';
import { ORDER_STATUS } from '../constants.js';
import { created, h, listPage, parse } from '../utils/http.js';
import * as s from './schemas.js';

/** Browsing needs no login. */
export const publicRoutes = Router();
publicRoutes.use(apiRateLimiter);
const at = catalog.readLocation;
publicRoutes.get('/settings', h(async () => {
    const settings = await getSettings();
    return { ...publicSettings(settings), searchHints: await home.searchHints(settings) };
}));
publicRoutes.get('/home', groceryOn, h((req) => home.homePage(req.query.headerId, at(req), req.query.sellerId)));
publicRoutes.get('/categories', groceryOn, h(() => catalog.categoryTree()));
publicRoutes.get('/products', groceryOn, h((req) => catalog.listProducts(req.query, at(req))));
publicRoutes.get('/products/:id', groceryOn, h((req) => catalog.productDetail(req.params.id, at(req))));
publicRoutes.get('/products/:id/reviews', groceryOn, h((req) => catalog.productReviews(req.params.id, req.query)));
publicRoutes.get('/search/suggestions', groceryOn, h((req) => catalog.searchSuggestions(req.query.q, at(req), req.query.sellerId)));
publicRoutes.get('/shops', groceryOn, h((req) => catalog.listServingSellers(at(req), req.query)));

/** Everything that belongs to one customer. */
export const customerRoutes = Router();
customerRoutes.use(authMiddleware, requireRoles('USER'));
const me = (req) => req.user.userId;

customerRoutes.get('/cart', h((req) => customer.cartView(me(req))));
customerRoutes.put('/cart/items', groceryOn, h((req) => customer.setCartItem(me(req), parse(s.cartItem, req.body))));
customerRoutes.delete('/cart', h((req) => customer.clearCart(me(req))));
customerRoutes.post('/cart/quote', h((req) => customer.cartView(me(req), parse(s.quote, req.body))));
customerRoutes.get('/coupons', h((req) => listCoupons(me(req))));

customerRoutes.post('/checkout', groceryOn, moneyRateLimiter, created((req) => checkout.placeOrder(me(req), parse(s.checkout, req.body)), 'Order placed'));
customerRoutes.get('/checkout/:id', h((req) => checkout.getCheckout(me(req), req.params.id)));
customerRoutes.post('/checkout/:id/confirm', moneyRateLimiter, h((req) => checkout.confirmPayment(me(req), req.params.id, parse(s.payment, req.body))));
customerRoutes.post('/checkout/:id/abandon', moneyRateLimiter, h((req) => checkout.abandonCheckout(me(req), req.params.id)));

customerRoutes.get('/orders', h(async (req) => {
    const filter = { userId: me(req), status: { $ne: ORDER_STATUS.PAYMENT_PENDING } };
    if (req.query.active === 'true') filter.status = { $in: [ORDER_STATUS.PLACED, ORDER_STATUS.ACCEPTED, ORDER_STATUS.PACKED, ORDER_STATUS.OUT_FOR_DELIVERY] };
    return orders.listUserOrders(me(req), await listPage(GroceryOrder, filter, req.query));
}));
customerRoutes.get('/orders/:id', h((req) => orders.getUserOrder(me(req), req.params.id)));
customerRoutes.post('/orders/:id/cancel', h(async (req) => {
    await orders.cancelByUser(me(req), req.params.id, parse(s.reason, req.body).reason);
    return orders.getUserOrder(me(req), req.params.id);
}));
customerRoutes.post('/orders/:id/return', created(async (req) => {
    await requestReturn(me(req), req.params.id, parse(s.returnRequest, req.body));
    return orders.getUserOrder(me(req), req.params.id);
}));
customerRoutes.post('/orders/:id/reorder', h((req) => customer.reorder(me(req), req.params.id)));

customerRoutes.get('/again', groceryOn, h(async (req) => {
    const sellerId = req.query.sellerId || await customer.activeCartStoreId(me(req));
    return home.buyAgain(me(req), at(req), sellerId);
}));
customerRoutes.get('/wishlist', h((req) => customer.getWishlist(me(req), at(req))));
customerRoutes.put('/wishlist/:productId', h((req) => customer.setWishlist(me(req), req.params.productId, true)));
customerRoutes.delete('/wishlist/:productId', h((req) => customer.setWishlist(me(req), req.params.productId, false)));
customerRoutes.post('/reviews', created((req) => customer.addReview(me(req), parse(s.review, req.body))));
customerRoutes.get('/tickets', h((req) => customer.listTickets({ ownerType: 'USER', ownerId: me(req) }, req.query)));
customerRoutes.post('/tickets', created((req) => customer.openTicket('USER', me(req), parse(s.ticket, req.body))));
customerRoutes.post('/tickets/:id/messages', h((req) => customer.replyTicket(req.params.id, parse(s.message, req.body), { ownerType: 'USER', ownerId: me(req) })));
customerRoutes.get('/notifications', h((req) => customer.listNotifications('USER', me(req), req.query)));
customerRoutes.post('/notifications/read', h((req) => customer.readNotifications('USER', me(req), parse(s.readIds, req.body).ids)));
