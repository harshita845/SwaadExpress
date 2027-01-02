import { Router } from 'express';
import { authMiddleware } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { adminAsShop, groceryAdmin } from '../middleware/access.js';
import { GroceryCategory, GroceryProduct } from '../models/catalog.model.js';
import { GroceryCampaign, GroceryCoupon, GroceryHomeSection } from '../models/marketing.model.js';
import { GroceryTicket } from '../models/customer.model.js';
import { GrocerySeller } from '../models/seller.model.js';
import { deleteSellerAccount } from '../services/sellerDelete.service.js';
import * as admin from '../services/admin.service.js';
import * as catalog from '../services/catalog.service.js';
import * as customer from '../services/customer.service.js';
import * as products from '../services/product.service.js';
import * as seller from '../services/seller.service.js';
import { cancelByAdmin, deleteOrderByAdmin } from '../services/order.service.js';
import { deliverByAdmin } from '../services/delivery.service.js';
import { reassign } from '../services/dispatch.service.js';
import { approveReturn, rejectReturn, settleReturn } from '../services/return.service.js';
import { setStock } from '../services/stock.service.js';
import { ensureStarterHome } from '../services/home.service.js';
import { getSettings, updateSettings } from '../services/settings.service.js';
import { created, h, listPage, must, mw, oid, parse, searchRegex } from '../utils/http.js';
import { posRoutes } from './pos.routes.js';
import * as s from './schemas.js';

export const adminRoutes = Router();
adminRoutes.use(authMiddleware, requireRoles('ADMIN', 'SUPER_ADMIN', 'SUB_ADMIN'), groceryAdmin);
const me = (req) => req.user.userId;
const asAdmin = (req) => ({ id: me(req), name: 'SwaadExpress admin' });

adminRoutes.get('/dashboard', h((req) => admin.dashboard(req.query)));
adminRoutes.get('/waiting', h(() => admin.waiting()));
adminRoutes.get('/reports/sales', h((req) => admin.salesReport(req.query)));
adminRoutes.get('/settings', h(() => getSettings()));
adminRoutes.patch('/settings', h((req) => updateSettings(parse(s.settings, req.body))));

/* sellers */
adminRoutes.get('/sellers', h((req) => admin.listSellers(req.query)));
adminRoutes.post('/sellers', created((req) => admin.createSeller(parse(s.sellerCreate, req.body), me(req))));
adminRoutes.get('/sellers/:id', h((req) => admin.sellerDetail(req.params.id)));
adminRoutes.patch('/sellers/:id', h((req) => admin.updateSeller(req.params.id, parse(s.sellerAdminUpdate, req.body))));
adminRoutes.delete('/sellers/:id', h((req) => deleteSellerAccount(req.params.id)));
adminRoutes.post('/sellers/:id/review', h((req) => admin.reviewSeller(req.params.id, parse(s.sellerReview, req.body), me(req))));
adminRoutes.get('/sellers/:id/earnings', h((req) => seller.listEarnings(req.params.id, req.query)));
adminRoutes.use('/sellers/:sellerId/pos', adminAsShop, posRoutes);
adminRoutes.get('/withdrawals', h((req) => seller.listWithdrawals(req.query.sellerId ? { sellerId: oid(req.query.sellerId) } : {}, req.query)));
adminRoutes.post('/withdrawals/:id/decide', h((req) => admin.processWithdrawal(req.params.id, parse(s.withdrawalDecision, req.body), me(req))));

/* catalog */
adminRoutes.get('/categories', h(() => catalog.categoryTree({ activeOnly: false })));
adminRoutes.post('/categories', created((req) => catalog.saveCategory(null, parse(s.categoryNew, req.body))));
adminRoutes.put('/categories/order', h(async (req) => {
    const { ids } = parse(s.order, req.body);
    await GroceryCategory.bulkWrite(ids.map((_id, sortOrder) => ({ updateOne: { filter: { _id }, update: { $set: { sortOrder } } } })));
    return { saved: true };
}));
adminRoutes.patch('/categories/:id', h((req) => catalog.saveCategory(req.params.id, parse(s.categoryEdit, req.body))));
adminRoutes.delete('/categories/:id', h((req) => catalog.deleteCategory(req.params.id)));
adminRoutes.get('/brands', h((req) => products.listBrands({ ...req.query, all: 'true' })));
adminRoutes.post('/brands', created((req) => admin.saveBrand(null, parse(s.brandNew, req.body))));
adminRoutes.patch('/brands/:id', h((req) => admin.saveBrand(req.params.id, parse(s.brandEdit, req.body))));
adminRoutes.delete('/brands/:id', h((req) => admin.deleteBrand(req.params.id)));

adminRoutes.get('/products', h((req) => products.manageProducts({}, req.query)));
adminRoutes.post('/products', created(async (req) => {
    const { sellerId, ...data } = parse(s.productByAdmin, req.body);
    must(await GrocerySeller.exists({ _id: sellerId, status: 'approved' }), 'Approved shop');
    return products.createProduct(oid(sellerId), data, asAdmin(req), { byAdmin: true });
}));
adminRoutes.put('/products/:id', h(async (req) => {
    const { sellerId } = await products.getProduct({ _id: req.params.id });
    return products.updateProduct(sellerId, req.params.id, parse(s.productEdit, req.body), { byAdmin: true });
}));
adminRoutes.put('/products/:id/stock', h(async (req) => {
    const { sellerId } = await products.getProduct({ _id: req.params.id });
    return setStock({ sellerId, productId: req.params.id, ...parse(s.stockSet, req.body), by: asAdmin(req) });
}));
adminRoutes.get('/products/:id', h((req) => products.getProduct({ _id: req.params.id })));
adminRoutes.post('/products/:id/review', h((req) => products.reviewProduct(req.params.id, parse(s.productReview, req.body))));
adminRoutes.patch('/products/:id', h(async (req) => must(
    await GroceryProduct.findOneAndUpdate({ _id: req.params.id, isDeleted: false }, { $set: parse(s.productFeature, req.body) }, { new: true }).lean(), 'Product',
)));
adminRoutes.delete('/products/:id', h((req) => products.deleteProduct({ _id: req.params.id })));

/* orders and returns */
adminRoutes.get('/orders', h((req) => admin.listOrders(req.query)));
adminRoutes.get('/orders/:id', h((req) => admin.orderDetail(req.params.id)));
const step = (run) => h(async (req) => { await run(req); return admin.orderDetail(req.params.id); });
adminRoutes.post('/orders/:id/cancel', step((req) => cancelByAdmin(req.params.id, parse(s.reason, req.body).reason)));
adminRoutes.delete('/orders/:id', h((req) => deleteOrderByAdmin(req.params.id)));
adminRoutes.post('/orders/:id/complete', step((req) => deliverByAdmin(req.params.id, parse(s.note, req.body).note)));
adminRoutes.get('/orders/:id/riders', h((req) => admin.ridersForOrder(req.params.id, req.query.kind || 'delivery')));
adminRoutes.post('/orders/:id/assign', step((req) => {
    const { kind, deliveryPartnerId } = parse(s.assign, req.body);
    return reassign(kind, req.params.id, deliveryPartnerId);
}));
adminRoutes.post('/orders/:id/return/decide', step((req) => {
    const { approve, note } = parse(s.returnDecision, req.body);
    return approve ? approveReturn(req.params.id) : rejectReturn(req.params.id, note || 'This return was not accepted');
}));
adminRoutes.post('/orders/:id/return/settle', step((req) => settleReturn(req.params.id, parse(s.returnSettle, req.body))));

/* coupons, campaigns and home page blocks share the same simple screens */
const crud = (path, Model, { create, edit, sort, search, name, check }) => {
    adminRoutes.get(path, h((req) => listPage(Model, {
        ...(req.query.q && search ? { [search]: searchRegex(req.query.q) } : {}),
        ...(req.query.status ? { status: String(req.query.status) } : {}),
        ...(req.query.headerId !== undefined && Model === GroceryHomeSection ? { headerId: req.query.headerId ? oid(req.query.headerId) : null } : {}),
    }, req.query, { sort })));
    adminRoutes.post(path, created(async (req) => (await Model.create(parse(create, req.body))).toObject()));
    adminRoutes.patch(`${path}/:id`, h(async (req) => {
        const doc = must(await Model.findById(req.params.id), name);
        doc.set(parse(edit, req.body));
        check?.(doc);
        await doc.save();
        return doc.toObject();
    }));
    adminRoutes.delete(`${path}/:id`, h(async (req) => {
        must((await Model.deleteOne({ _id: req.params.id })).deletedCount, name);
        return { deleted: true };
    }));
};
const datesOk = (doc) => { if (doc.endsAt <= doc.startsAt) throw new ValidationError('The end must be after the start'); };
crud('/coupons', GroceryCoupon, { create: s.couponNew, edit: s.couponEdit, sort: { createdAt: -1 }, search: 'code', name: 'Coupon', check: (c) => { datesOk(c); if (c.type === 'percent' && c.value > 100) throw new ValidationError('A percentage cannot be more than 100'); } });
crud('/campaigns', GroceryCampaign, { create: s.campaignNew, edit: s.campaignEdit, sort: { createdAt: -1 }, search: 'name', name: 'Campaign', check: (c) => { datesOk(c); if (c.discountType === 'percent' && c.discountValue > 100) throw new ValidationError('A percentage cannot be more than 100'); } });
adminRoutes.get('/campaigns/:id/entries', h((req) => admin.campaignEntries(req.params.id, req.query)));
adminRoutes.put('/sections/order', h(async (req) => {
    const { ids } = parse(s.order, req.body);
    await GroceryHomeSection.bulkWrite(ids.map((_id, order) => ({ updateOne: { filter: { _id }, update: { $set: { order } } } })));
    return { saved: true };
}));
adminRoutes.post('/sections/starter', created(async () => ({ made: await ensureStarterHome({ again: true }) })));
adminRoutes.get('/sections', mw(() => ensureStarterHome())); // so the admin sees the first home page too
crud('/sections', GroceryHomeSection, { create: s.sectionNew, edit: s.sectionEdit, sort: { order: 1 }, search: 'title', name: 'Section' });

/* reviews and support */
adminRoutes.get('/reviews', h((req) => customer.listReviews({}, req.query)));
adminRoutes.post('/reviews/:id/decide', h((req) => customer.moderateReview(req.params.id, parse(s.reviewDecision, req.body).status)));
adminRoutes.get('/tickets', h((req) => admin.tickets(req.query)));
adminRoutes.get('/tickets/:id', h((req) => admin.ticketDetail(req.params.id)));
adminRoutes.post('/tickets/:id/messages', h((req) => customer.replyTicket(req.params.id, parse(s.message, req.body))));
adminRoutes.patch('/tickets/:id', h(async (req) => must(
    await GroceryTicket.findByIdAndUpdate(req.params.id, { $set: parse(s.ticketStatus, req.body) }, { new: true }).lean(), 'Ticket',
)));
