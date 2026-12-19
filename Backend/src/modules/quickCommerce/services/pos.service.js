import { GroceryProduct, GroceryStockMovement } from '../models/catalog.model.js';
import {
    GroceryCounter, GroceryPosBill, GroceryPosParty, GroceryPosPartyEntry, GroceryPosPurchase, GroceryPosSettings,
} from '../models/pos.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { withTransaction, sessionOpts } from '../../../utils/dbTransaction.js';
import { addMoney, eqMoney, fromPaise, gtMoney, isPositiveMoney, ltMoney, round2, subMoney, toPaise } from '../../../utils/money.js';
import { ConflictError, isId, listPage, must, oid, searchRegex } from '../utils/http.js';
import { dateRange } from '../utils/time.js';
import { changeStock } from './stock.service.js';

/** The shop counter: bills, credit customers, suppliers, purchases and reports. */

/** Prices include GST, so the tax is the part inside the amount. */
const gstInside = (amount, rate) => (rate > 0 ? fromPaise(Math.round((toPaise(amount) * rate) / (100 + rate))) : 0);

export async function getPosSettings(sellerId) {
    return GroceryPosSettings.findOneAndUpdate({ sellerId }, { $setOnInsert: { sellerId } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
}
export async function savePosSettings(sellerId, changes) {
    await getPosSettings(sellerId);
    return GroceryPosSettings.findOneAndUpdate({ sellerId }, { $set: changes }, { new: true, runValidators: true }).lean();
}

/* ---------- till products ---------- */

export async function tillProducts(sellerId, query) {
    const filter = { sellerId, isDeleted: false, isActive: true };
    if (query.categoryId) filter.categoryId = oid(query.categoryId);
    if (query.q) {
        const text = String(query.q).trim();
        const q = searchRegex(text);
        filter.$or = [{ name: q }, { brand: q }, { 'variants.sku': q }, { 'variants.barcode': text }];
    }
    return listPage(GroceryProduct, filter, query, {
        sort: { soldCount: -1 }, size: 50, max: 500, select: 'name brand images categoryId variants hsnCode gstRate expiresAt',
    });
}

export async function findByBarcode(sellerId, code) {
    const product = must(await GroceryProduct.findOne({ sellerId, isDeleted: false, $or: [{ 'variants.barcode': code }, { 'variants.sku': code }] })
        .select('name brand images variants hsnCode gstRate').lean(), 'Product');
    return { product, variant: product.variants.find((v) => v.barcode === code || v.sku === code) };
}

/* ---------- customers and suppliers ---------- */

export const listParties = (sellerId, query) => listPage(GroceryPosParty, {
    sellerId, isDeleted: false, kind: query.kind === 'supplier' ? 'supplier' : 'customer',
    ...(query.due === 'true' ? { balance: { $gt: 0 } } : {}),
    ...(query.q ? { $or: [{ name: searchRegex(query.q) }, { phone: searchRegex(query.q) }] } : {}),
}, query, { sort: { name: 1 }, size: 50, max: 200 });

export async function saveParty(sellerId, partyId, data) {
    if (!partyId) return (await GroceryPosParty.create({ ...data, sellerId })).toObject();
    const { kind, ...changes } = data;
    return must(await GroceryPosParty.findOneAndUpdate({ _id: partyId, sellerId, isDeleted: false }, { $set: changes }, { new: true, runValidators: true }).lean(), 'Contact');
}

export async function deleteParty(sellerId, partyId) {
    const party = must(await GroceryPosParty.findOne({ _id: partyId, sellerId, isDeleted: false }).lean(), 'Contact');
    if (!eqMoney(party.balance, 0)) throw new ValidationError('Settle the balance before deleting this contact');
    const result = await GroceryPosParty.updateOne({ _id: partyId, sellerId, balance: party.balance }, { $set: { isDeleted: true } });
    if (!result.modifiedCount) throw new ConflictError('The balance just changed. Please try again');
    return { deleted: true };
}

/** The only way a contact's balance changes: the number and its history row move together. */
async function postEntry({ sellerId, partyId, kind, type, amount, referenceId = null, mode = '', note = '', by }, session) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const party = must(await GroceryPosParty.findOne({ _id: partyId, sellerId, ...(kind ? { kind } : {}), isDeleted: false }).session(session).lean(), 'Contact');
        const balance = addMoney(party.balance, amount);
        if (type === 'bill' && party.creditLimit > 0 && gtMoney(balance, party.creditLimit)) {
            throw new ValidationError(`${party.name} can owe up to ₹${party.creditLimit} and already owes ₹${party.balance}`);
        }
        // Comparing the old balance keeps this exact even without a database transaction.
        const moved = await GroceryPosParty.updateOne({ _id: partyId, balance: party.balance }, { $set: { balance } }, sessionOpts(session));
        if (!moved.matchedCount) continue;
        const [entry] = await GroceryPosPartyEntry.create([{ sellerId, partyId, type, amount, balanceAfter: balance, referenceId, mode, note, byName: by.name }], sessionOpts(session));
        return entry.toObject();
    }
    throw new ConflictError('The balance is changing right now. Please try again');
}

/** Money received from a customer, or paid to a supplier. Both lower what is due. */
export const recordPayment = (sellerId, partyId, { amount, mode, note }, by) =>
    withTransaction((session) => postEntry({ sellerId, partyId, type: 'payment', amount: -amount, mode, note, by }, session));
export const adjustBalance = (sellerId, partyId, { amount, note }, by) =>
    withTransaction((session) => postEntry({ sellerId, partyId, type: 'adjustment', amount, note, by }, session));

export async function partyLedger(sellerId, partyId, query) {
    const party = must(await GroceryPosParty.findOne({ _id: partyId, sellerId }).lean(), 'Contact');
    return { party, ...await listPage(GroceryPosPartyEntry, { sellerId, partyId: party._id }, query, { size: 50 }) };
}

/* ---------- bills ---------- */

/** India's financial year (April to March) is part of the number, so numbering restarts each year. */
async function nextInvoice(sellerId, prefix, session) {
    const now = new Date(Date.now() + 5.5 * 3600 * 1000);
    const start = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const year = `${String(start).slice(2)}${String(start + 1).slice(2)}`;
    const counter = await GroceryCounter.findOneAndUpdate({ _id: `${sellerId}:${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true, ...sessionOpts(session) }).lean();
    return `${prefix}${year}-${String(counter.seq).padStart(5, '0')}`;
}

async function readBillItems(sellerId, items, billDiscount) {
    const products = await GroceryProduct.find({ sellerId, _id: { $in: items.map((i) => i.productId).filter(Boolean) }, isDeleted: false }).lean();
    const byId = new Map(products.map((p) => [String(p._id), p]));
    const rows = items.map((item) => {
        let base = { productId: null, variantId: null, name: item.name, variantName: '', hsnCode: '', gstRate: item.gstRate || 0, mrp: item.price || 0, purchaseRate: 0 };
        let price = item.price;
        if (item.productId) {
            const product = byId.get(String(item.productId));
            const variant = product?.variants.find((v) => String(v._id) === String(item.variantId));
            if (!variant) throw new ValidationError('A product on this bill was not found');
            base = {
                productId: product._id, variantId: variant._id, name: product.name, variantName: variant.name, hsnCode: product.hsnCode,
                gstRate: product.gstRate, mrp: variant.mrp, purchaseRate: variant.purchaseRate,
            };
            price ??= variant.price;
        }
        if (!base.name) throw new ValidationError('Enter a name for the item');
        if (price === undefined) throw new ValidationError(`Enter a price for ${base.name}`);
        const gross = round2(price * item.quantity);
        if (gtMoney(item.discount, gross)) throw new ValidationError(`The discount on ${base.name} is more than its price`);
        return { ...base, quantity: item.quantity, price, discount: item.discount, lineTotal: subMoney(gross, item.discount) };
    });
    const subtotal = addMoney(0, ...rows.map((r) => r.lineTotal));
    if (gtMoney(billDiscount, subtotal)) throw new ValidationError('The discount is more than the bill');
    // GST is due on what was really charged, after the bill discount.
    const factor = subtotal > 0 ? subMoney(subtotal, billDiscount) / subtotal : 0;
    for (const row of rows) row.gstAmount = gstInside(round2(row.lineTotal * factor), row.gstRate);
    return { rows, subtotal };
}

export async function createBill(sellerId, input, { by, staffId }) {
    if (input.clientId) {
        const previous = await GroceryPosBill.findOne({ sellerId, clientId: input.clientId }).lean();
        if (previous) return previous;
    }
    const settings = await getPosSettings(sellerId);
    const { rows, subtotal } = await readBillItems(sellerId, input.items, input.billDiscount);
    try {
        return await withTransaction(async (session) => {
            const customer = input.customerId ? must(await GroceryPosParty.findOne({ _id: input.customerId, sellerId, kind: 'customer', isDeleted: false }).session(session).lean(), 'Customer') : null;
            const bill = new GroceryPosBill({ sellerId });

            let exchangeCredit = 0;
            let exchangedGst = 0;
            if (input.exchange) {
                const old = must(await GroceryPosBill.findOne({ _id: input.exchange.billId, sellerId, status: 'completed' }).session(session), 'Original bill');
                const net = old.subtotal > 0 ? subMoney(old.subtotal, old.billDiscount) / old.subtotal : 0;
                for (const { itemId, quantity, restock } of input.exchange.items) {
                    const item = old.items.id(itemId);
                    if (!item) throw new ValidationError('An exchanged item is not on that bill');
                    const left = Math.round((item.quantity - item.returnedQuantity) * 1000) / 1000;
                    if (quantity > left) throw new ValidationError(`${item.name}: only ${left} can be exchanged`);
                    item.returnedQuantity = Math.round((item.returnedQuantity + quantity) * 1000) / 1000;
                    exchangeCredit = addMoney(exchangeCredit, round2((item.lineTotal * net * quantity) / item.quantity));
                    exchangedGst = addMoney(exchangedGst, round2((item.gstAmount * quantity) / item.quantity));
                    if (restock && item.productId) {
                        await changeStock({ sellerId, productId: item.productId, variantId: item.variantId, change: quantity, reason: 'pos_return', referenceId: bill._id, by }, session);
                    }
                }
                await old.save(sessionOpts(session));
            }
            if (!rows.length && !input.exchange) throw new ValidationError('Add at least one item');

            const exact = subMoney(subMoney(subtotal, input.billDiscount), exchangeCredit);
            const total = settings.roundToRupee ? Math.round(exact) : exact;
            const paid = addMoney(0, ...input.payments.map((p) => p.amount));
            if (!eqMoney(paid, total)) throw new ValidationError(`The payments add up to ₹${paid} but the bill is ₹${total}`);
            if (input.payments.some((p) => (total >= 0 ? p.amount < 0 : p.amount > 0))) throw new ValidationError('A payment amount is not valid');
            const credit = addMoney(0, ...input.payments.filter((p) => p.mode === 'credit').map((p) => p.amount));
            if (!eqMoney(credit, 0) && !customer) throw new ValidationError('Choose a customer to sell on credit');

            bill.set({
                invoiceNumber: await nextInvoice(sellerId, settings.invoicePrefix, session), clientId: input.clientId,
                customerId: customer?._id || null, customerName: customer?.name || input.customerName || 'Walk-in customer', customerPhone: customer?.phone || input.customerPhone,
                items: rows, subtotal, billDiscount: input.billDiscount, exchangeCredit, exchangeOf: input.exchange?.billId || null,
                roundOff: subMoney(total, exact), gstTotal: subMoney(addMoney(0, ...rows.map((r) => r.gstAmount)), exchangedGst),
                total, payments: input.payments, note: input.note, staffId, byName: by.name, billedAt: input.billedAt || new Date(),
            });
            await bill.save(sessionOpts(session));
            for (const row of rows) {
                if (!row.productId) continue;
                await changeStock({
                    sellerId, productId: row.productId, variantId: row.variantId, change: -row.quantity, reason: 'pos_sale', referenceId: bill._id, by, allowNegative: true,
                }, session);
            }
            if (!eqMoney(credit, 0)) {
                await postEntry({ sellerId, partyId: customer._id, kind: 'customer', type: credit > 0 ? 'bill' : 'reversal', amount: credit, referenceId: bill._id, note: bill.invoiceNumber, by }, session);
            }
            return bill.toObject();
        });
    } catch (err) {
        // The same saved bill was sent twice at once.
        const twin = err?.code === 11000 && input.clientId && await GroceryPosBill.findOne({ sellerId, clientId: input.clientId }).lean();
        if (twin) return twin;
        throw err;
    }
}

export async function cancelBill(sellerId, billId, reason, by) {
    return withTransaction(async (session) => {
        const bill = must(await GroceryPosBill.findOne({ _id: billId, sellerId }).session(session), 'Bill');
        if (bill.status === 'cancelled') throw new ConflictError('This bill is already cancelled');
        if (bill.exchangeOf) throw new ValidationError('An exchange bill cannot be cancelled. Make a new exchange instead');
        if (bill.items.some((i) => i.returnedQuantity > 0)) throw new ValidationError('Items from this bill were exchanged, so it cannot be cancelled');
        bill.set({ status: 'cancelled', cancelReason: reason });
        await bill.save(sessionOpts(session));
        for (const item of bill.items) {
            if (item.productId) {
                await changeStock({ sellerId, productId: item.productId, variantId: item.variantId, change: item.quantity, reason: 'pos_cancelled', referenceId: bill._id, by }, session);
            }
        }
        const credit = addMoney(0, ...bill.payments.filter((p) => p.mode === 'credit').map((p) => p.amount));
        if (!eqMoney(credit, 0)) {
            await postEntry({ sellerId, partyId: bill.customerId, type: 'reversal', amount: -credit, referenceId: bill._id, note: `${bill.invoiceNumber} cancelled`, by }, session);
        }
        return bill.toObject();
    });
}

export function listBills(sellerId, query) {
    const { from, to } = dateRange(query);
    const filter = { sellerId, billedAt: { $gte: from, $lte: to } };
    if (query.customerId) filter.customerId = oid(query.customerId);
    if (query.status) filter.status = String(query.status);
    if (isId(query.staffId)) filter.staffId = oid(query.staffId);
    if (query.q) {
        delete filter.billedAt; // looking for one bill: search all dates
        const q = searchRegex(query.q);
        filter.$or = [{ invoiceNumber: q }, { customerName: q }, { customerPhone: q }];
    }
    return listPage(GroceryPosBill, filter, query, { sort: { billedAt: -1 } });
}
export const getBill = async (sellerId, billId) => must(await GroceryPosBill.findOne({ _id: billId, sellerId }).lean(), 'Bill');

/* ---------- purchases ---------- */

export async function savePurchase(sellerId, purchaseId, input, by) {
    const products = await GroceryProduct.find({ sellerId, _id: { $in: input.items.map((i) => i.productId) }, isDeleted: false }).lean();
    const byId = new Map(products.map((p) => [String(p._id), p]));
    const items = input.items.map((item) => {
        const product = byId.get(String(item.productId));
        const variant = product?.variants.find((v) => String(v._id) === String(item.variantId));
        if (!variant) throw new ValidationError('A product on this purchase was not found');
        return { ...item, name: [product.name, variant.name].filter(Boolean).join(' '), gstRate: item.gstRate ?? product.gstRate, lineTotal: round2(item.quantity * item.rate) };
    });
    const supplier = input.supplierId ? must(await GroceryPosParty.findOne({ _id: input.supplierId, sellerId, kind: 'supplier', isDeleted: false }).lean(), 'Supplier') : null;
    const total = addMoney(0, ...items.map((i) => i.lineTotal));
    if (gtMoney(input.paid, total)) throw new ValidationError('The amount paid is more than the purchase');
    if (!supplier && ltMoney(input.paid, total) && input.complete) throw new ValidationError('Choose a supplier to buy on credit');
    const fields = {
        supplierId: supplier?._id || null, supplierName: supplier?.name || '', invoiceNumber: input.invoiceNumber, note: input.note,
        purchasedAt: input.purchasedAt || new Date(), items, total, gstTotal: addMoney(0, ...items.map((i) => gstInside(i.lineTotal, i.gstRate))), paid: input.paid, byName: by.name,
    };
    return withTransaction(async (session) => {
        const purchase = purchaseId
            ? must(await GroceryPosPurchase.findOne({ _id: purchaseId, sellerId }).session(session), 'Purchase')
            : new GroceryPosPurchase({ sellerId });
        if (purchase.status !== 'draft') throw new ConflictError('Only a draft can be changed');
        purchase.set({ ...fields, status: input.complete ? 'completed' : 'draft' });
        await purchase.save(sessionOpts(session));
        if (!input.complete) return purchase.toObject();

        for (const item of items) {
            await changeStock({ sellerId, productId: item.productId, variantId: item.variantId, change: item.quantity, reason: 'purchase', referenceId: purchase._id, by }, session);
            await GroceryProduct.updateOne(
                { _id: item.productId, sellerId, 'variants._id': item.variantId }, { $set: { 'variants.$.purchaseRate': round2(item.rate) }, $inc: { __v: 1 } }, sessionOpts(session),
            );
        }
        const due = subMoney(total, input.paid);
        if (supplier && isPositiveMoney(due)) {
            await postEntry({ sellerId, partyId: supplier._id, type: 'purchase', amount: due, referenceId: purchase._id, note: input.invoiceNumber, by }, session);
        }
        return purchase.toObject();
    });
}

export async function cancelPurchase(sellerId, purchaseId, by) {
    return withTransaction(async (session) => {
        const purchase = must(await GroceryPosPurchase.findOne({ _id: purchaseId, sellerId }).session(session), 'Purchase');
        if (purchase.status === 'cancelled') throw new ConflictError('This purchase is already cancelled');
        const wasCompleted = purchase.status === 'completed';
        purchase.status = 'cancelled';
        await purchase.save(sessionOpts(session));
        if (wasCompleted) {
            for (const item of purchase.items) {
                await changeStock({ sellerId, productId: item.productId, variantId: item.variantId, change: -item.quantity, reason: 'purchase_cancelled', referenceId: purchase._id, by, allowNegative: true }, session);
            }
            const due = subMoney(purchase.total, purchase.paid);
            if (purchase.supplierId && isPositiveMoney(due)) {
                await postEntry({ sellerId, partyId: purchase.supplierId, type: 'reversal', amount: -due, referenceId: purchase._id, note: 'Purchase cancelled', by }, session);
            }
        }
        return purchase.toObject();
    });
}

export const getPurchase = async (sellerId, purchaseId) => must(await GroceryPosPurchase.findOne({ _id: purchaseId, sellerId }).lean(), 'Purchase');

export function listPurchases(sellerId, query) {
    const { from, to } = dateRange(query, 90);
    return listPage(GroceryPosPurchase, {
        sellerId, purchasedAt: { $gte: from, $lte: to }, ...(query.status ? { status: String(query.status) } : {}), ...(query.supplierId ? { supplierId: oid(query.supplierId) } : {}),
    }, query, { sort: { purchasedAt: -1 } });
}

/* ---------- reports ---------- */

const round = (row, ...keys) => ({ ...row, ...Object.fromEntries(keys.map((k) => [k, round2(row[k] || 0)])) });

export async function salesReport(sellerId, query) {
    const { from, to } = dateRange(query);
    const match = { sellerId: oid(sellerId), status: 'completed', billedAt: { $gte: from, $lte: to } };
    const [total, days, modes, staff, products] = await Promise.all([
        GroceryPosBill.aggregate([{ $match: match }, {
            $group: {
                _id: null, bills: { $sum: 1 }, sales: { $sum: '$total' }, gst: { $sum: '$gstTotal' }, exchanged: { $sum: '$exchangeCredit' },
                discount: { $sum: { $add: ['$billDiscount', { $sum: '$items.discount' }] } },
            },
        }]),
        GroceryPosBill.aggregate([
            { $match: match },
            { $group: { _id: { $dateToString: { date: '$billedAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, bills: { $sum: 1 }, sales: { $sum: '$total' } } },
            { $sort: { _id: 1 } },
        ]),
        GroceryPosBill.aggregate([{ $match: match }, { $unwind: '$payments' }, { $group: { _id: '$payments.mode', amount: { $sum: '$payments.amount' } } }]),
        GroceryPosBill.aggregate([{ $match: match }, { $group: { _id: '$byName', bills: { $sum: 1 }, sales: { $sum: '$total' } } }, { $sort: { sales: -1 } }]),
        GroceryPosBill.aggregate([
            { $match: match }, { $unwind: '$items' },
            { $addFields: { kept: { $subtract: ['$items.quantity', '$items.returnedQuantity'] }, share: { $cond: [{ $gt: ['$subtotal', 0] }, { $divide: [{ $subtract: ['$subtotal', '$billDiscount'] }, '$subtotal'] }, 0] } } },
            {
                $group: {
                    _id: { productId: '$items.productId', name: '$items.name', variant: '$items.variantName' }, quantity: { $sum: '$kept' },
                    sales: { $sum: { $multiply: [{ $divide: ['$items.lineTotal', '$items.quantity'] }, '$kept', '$share'] } },
                    cost: { $sum: { $multiply: ['$items.purchaseRate', '$kept'] } },
                },
            },
            { $sort: { sales: -1 } }, { $limit: 200 },
        ]),
    ]);
    return {
        from, to,
        summary: round(total[0] || { bills: 0 }, 'sales', 'gst', 'discount', 'exchanged'),
        days: days.map((d) => ({ date: d._id, bills: d.bills, sales: round2(d.sales) })),
        payments: modes.map((m) => ({ mode: m._id, amount: round2(m.amount) })),
        staff: staff.map((s) => ({ name: s._id, bills: s.bills, sales: round2(s.sales) })),
        products: products.map((p) => ({ ...p._id, quantity: Math.round(p.quantity * 1000) / 1000, sales: round2(p.sales), cost: round2(p.cost), profit: subMoney(p.sales, p.cost) })),
    };
}

/** GST by rate and HSN code for counter sales and purchases. */
export async function gstReport(sellerId, query) {
    const { from, to } = dateRange(query);
    const id = oid(sellerId);
    const [sales, purchases] = await Promise.all([
        GroceryPosBill.aggregate([
            { $match: { sellerId: id, status: 'completed', billedAt: { $gte: from, $lte: to } } }, { $unwind: '$items' },
            {
                $project: {
                    rate: '$items.gstRate', hsn: '$items.hsnCode', part: { $divide: [{ $subtract: ['$items.quantity', '$items.returnedQuantity'] }, '$items.quantity'] },
                    gst: '$items.gstAmount',
                    amount: { $multiply: ['$items.lineTotal', { $cond: [{ $gt: ['$subtotal', 0] }, { $divide: [{ $subtract: ['$subtotal', '$billDiscount'] }, '$subtotal'] }, 0] }] },
                },
            },
            { $group: { _id: { rate: '$rate', hsn: '$hsn' }, amount: { $sum: { $multiply: ['$amount', '$part'] } }, gst: { $sum: { $multiply: ['$gst', '$part'] } } } },
            { $sort: { '_id.rate': 1 } },
        ]),
        GroceryPosPurchase.find({ sellerId, status: 'completed', purchasedAt: { $gte: from, $lte: to } }).select('items').lean(),
    ]);
    const bought = new Map();
    for (const item of purchases.flatMap((p) => p.items)) {
        const row = bought.get(item.gstRate) || { rate: item.gstRate, amount: 0, gst: 0 };
        row.amount = addMoney(row.amount, item.lineTotal);
        row.gst = addMoney(row.gst, gstInside(item.lineTotal, item.gstRate));
        bought.set(item.gstRate, row);
    }
    const split = (row) => {
        const gst = round2(row.gst);
        const cgst = round2(gst / 2);
        return { ...row, amount: round2(row.amount), gst, taxable: subMoney(row.amount, gst), cgst, sgst: subMoney(gst, cgst) };
    };
    const saleRows = sales.map((s) => split({ rate: s._id.rate, hsnCode: s._id.hsn, amount: s.amount, gst: s.gst }));
    const purchaseRows = [...bought.values()].sort((a, b) => a.rate - b.rate).map(split);
    const collected = addMoney(0, ...saleRows.map((r) => r.gst));
    const paid = addMoney(0, ...purchaseRows.map((r) => r.gst));
    return { from, to, sales: saleRows, purchases: purchaseRows, collected, paid, payable: subMoney(collected, paid) };
}

/** Stock on hand: value, what to reorder, and what expires soon. */
export async function stockReport(sellerId, query) {
    const days = Math.min(365, Math.max(1, Number(query.expiryDays) || 30));
    const products = await GroceryProduct.find({ sellerId, isDeleted: false }).select('name variants expiresAt').sort({ name: 1 }).lean();
    const soon = new Date(Date.now() + days * 24 * 3600 * 1000);
    let costValue = 0;
    let saleValue = 0;
    const reorder = [];
    const expiring = [];
    for (const product of products) {
        for (const v of product.variants) {
            const onHand = Math.max(0, v.stock);
            costValue = addMoney(costValue, round2(onHand * v.purchaseRate));
            saleValue = addMoney(saleValue, round2(onHand * v.price));
            const row = { productId: product._id, variantId: v._id, name: product.name, variantName: v.name, stock: v.stock, rackCode: v.rackCode };
            if (v.stock <= v.lowStockAt) reorder.push({ ...row, lowStockAt: v.lowStockAt });
            if (onHand > 0 && product.expiresAt && product.expiresAt <= soon) expiring.push({ ...row, expiresAt: product.expiresAt, expired: product.expiresAt <= new Date() });
        }
    }
    return { productCount: products.length, costValue, saleValue, reorder, expiring: expiring.sort((a, b) => a.expiresAt - b.expiresAt) };
}

export async function dayClose(sellerId, query) {
    const { from, to } = dateRange({ from: query.date, to: query.date }, 1);
    const id = oid(sellerId);
    const [modes, received, paidOut] = await Promise.all([
        GroceryPosBill.aggregate([{ $match: { sellerId: id, status: 'completed', billedAt: { $gte: from, $lte: to } } }, { $unwind: '$payments' }, { $group: { _id: '$payments.mode', amount: { $sum: '$payments.amount' } } }]),
        GroceryPosPartyEntry.aggregate([
            { $match: { sellerId: id, type: 'payment', createdAt: { $gte: from, $lte: to } } },
            { $lookup: { from: GroceryPosParty.collection.name, localField: 'partyId', foreignField: '_id', as: 'party' } },
            { $group: { _id: { kind: { $first: '$party.kind' }, mode: '$mode' }, amount: { $sum: { $multiply: ['$amount', -1] } } } },
        ]),
        GroceryPosPurchase.aggregate([{ $match: { sellerId: id, status: 'completed', purchasedAt: { $gte: from, $lte: to } } }, { $group: { _id: null, amount: { $sum: '$paid' } } }]),
    ]);
    const payments = Object.fromEntries(modes.map((m) => [m._id, round2(m.amount)]));
    const party = (kind) => Object.fromEntries(received.filter((r) => r._id.kind === kind).map((r) => [r._id.mode || 'cash', round2(r.amount)]));
    const fromCustomers = party('customer');
    const toSuppliers = party('supplier');
    const purchasesPaid = round2(paidOut[0]?.amount || 0);
    return { from, to, payments, fromCustomers, toSuppliers, purchasesPaid, cashIn: addMoney(payments.cash || 0, fromCustomers.cash || 0) };
}

export const stockHistory = (sellerId, productId, query) => listPage(GroceryStockMovement, { sellerId, productId: oid(productId) }, query, { size: 50 });
