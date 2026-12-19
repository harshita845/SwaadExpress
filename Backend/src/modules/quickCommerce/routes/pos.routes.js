import { Router } from 'express';
import { can } from '../middleware/access.js';
import * as pos from '../services/pos.service.js';
import { setStock } from '../services/stock.service.js';
import { created, h, parse } from '../utils/http.js';
import * as s from './schemas.js';

/** Counter routes. Needs req.shop, which is set for sellers, their staff, and admins opening a shop. */
export const posRoutes = Router();
const till = can('pos');
const parties = can('parties', 'pos');
const manageParties = can('parties');
const reports = can('reports');
const stock = can('stock');
const shop = (req) => req.shop.sellerId;

posRoutes.get('/settings', can('pos', 'reports', 'stock', 'parties'), h((req) => pos.getPosSettings(shop(req))));
posRoutes.patch('/settings', till, h((req) => pos.savePosSettings(shop(req), parse(s.posSettings, req.body))));
posRoutes.get('/products', can('pos', 'stock'), h((req) => pos.tillProducts(shop(req), req.query)));
posRoutes.get('/products/code/:code', can('pos', 'stock'), h((req) => pos.findByBarcode(shop(req), String(req.params.code).trim())));

posRoutes.get('/bills', can('pos', 'reports'), h((req) => pos.listBills(shop(req), req.query)));
posRoutes.post('/bills', till, created((req) => pos.createBill(shop(req), parse(s.bill, req.body), { by: req.shop.by, staffId: req.shop.staffId })));
posRoutes.get('/bills/:id', can('pos', 'reports'), h((req) => pos.getBill(shop(req), req.params.id)));
posRoutes.post('/bills/:id/cancel', till, h((req) => pos.cancelBill(shop(req), req.params.id, parse(s.reasonNeeded, req.body).reason, req.shop.by)));

posRoutes.get('/parties', parties, h((req) => pos.listParties(shop(req), req.query)));
posRoutes.post('/parties', parties, created((req) => pos.saveParty(shop(req), null, parse(s.partyNew, req.body))));
posRoutes.patch('/parties/:id', manageParties, h((req) => pos.saveParty(shop(req), req.params.id, parse(s.partyEdit, req.body))));
posRoutes.delete('/parties/:id', manageParties, h((req) => pos.deleteParty(shop(req), req.params.id)));
posRoutes.get('/parties/:id/ledger', parties, h((req) => pos.partyLedger(shop(req), req.params.id, req.query)));
posRoutes.post('/parties/:id/payments', parties, created((req) => pos.recordPayment(shop(req), req.params.id, parse(s.partyPayment, req.body), req.shop.by)));
posRoutes.post('/parties/:id/adjustments', manageParties, created((req) => pos.adjustBalance(shop(req), req.params.id, parse(s.partyAdjust, req.body), req.shop.by)));

posRoutes.get('/purchases', stock, h((req) => pos.listPurchases(shop(req), req.query)));
posRoutes.get('/purchases/:id', stock, h((req) => pos.getPurchase(shop(req), req.params.id)));
posRoutes.post('/purchases', stock, created((req) => pos.savePurchase(shop(req), null, parse(s.purchase, req.body), req.shop.by)));
posRoutes.put('/purchases/:id', stock, h((req) => pos.savePurchase(shop(req), req.params.id, parse(s.purchase, req.body), req.shop.by)));
posRoutes.post('/purchases/:id/cancel', stock, h((req) => pos.cancelPurchase(shop(req), req.params.id, req.shop.by)));

posRoutes.post('/stock-count', stock, h(async (req) => {
    const { items, note } = parse(s.stockCount, req.body);
    const failed = [];
    for (const item of items) {
        try {
            await setStock({ sellerId: shop(req), ...item, reason: 'stock_count', note, by: req.shop.by });
        } catch (err) {
            failed.push({ productId: item.productId, variantId: item.variantId, message: err.message });
        }
    }
    return { updated: items.length - failed.length, failed };
}));

posRoutes.get('/reports/sales', reports, h((req) => pos.salesReport(shop(req), req.query)));
posRoutes.get('/reports/gst', reports, h((req) => pos.gstReport(shop(req), req.query)));
posRoutes.get('/reports/stock', can('reports', 'stock'), h((req) => pos.stockReport(shop(req), req.query)));
posRoutes.get('/reports/day-close', can('reports', 'pos'), h((req) => pos.dayClose(shop(req), req.query)));
