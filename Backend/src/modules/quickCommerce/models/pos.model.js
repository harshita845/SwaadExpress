import mongoose from 'mongoose';
import { roundMoneyPaths } from '../../../utils/moneySchema.js';

/** Counter billing. Kept apart from online orders: no rider, commission or payout applies here. */
const { Schema } = mongoose;
const { ObjectId } = Schema.Types;
const owner = { type: ObjectId, ref: 'GrocerySeller', required: true };

const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } }, { collection: 'grocery_counters' });

/** Customers who buy on credit and suppliers the shop owes. balance > 0 means money is due. */
const partySchema = new Schema(
    {
        sellerId: owner,
        kind: { type: String, enum: ['customer', 'supplier'], required: true },
        name: { type: String, required: true, trim: true, maxlength: 120 },
        phone: { type: String, trim: true, default: '' },
        email: { type: String, trim: true, default: '' },
        address: { type: String, trim: true, default: '' },
        gstin: { type: String, trim: true, uppercase: true, default: '' },
        creditLimit: { type: Number, default: 0, min: 0 }, // 0 = no limit
        balance: { type: Number, default: 0 },
        isDeleted: { type: Boolean, default: false },
    },
    { collection: 'grocery_pos_parties', timestamps: true },
);
partySchema.index({ sellerId: 1, kind: 1, isDeleted: 1, name: 1 });
partySchema.index(
    { sellerId: 1, kind: 1, phone: 1 },
    { unique: true, partialFilterExpression: { phone: { $gt: '' }, isDeleted: false } },
);

const partyEntrySchema = new Schema(
    {
        sellerId: owner,
        partyId: { type: ObjectId, ref: 'GroceryPosParty', required: true },
        type: { type: String, enum: ['bill', 'payment', 'purchase', 'adjustment', 'reversal'], required: true },
        amount: { type: Number, required: true }, // signed: + raises what is due, - lowers it
        balanceAfter: { type: Number, required: true },
        referenceId: { type: ObjectId, default: null },
        mode: { type: String, default: '' },
        note: { type: String, trim: true, default: '' },
        byName: { type: String, default: '' },
    },
    { collection: 'grocery_pos_party_entries', timestamps: true },
);
partyEntrySchema.index({ partyId: 1, createdAt: -1 });

const billItemSchema = new Schema({
    productId: { type: ObjectId, ref: 'GroceryProduct', default: null }, // null = typed-in item
    variantId: { type: ObjectId, default: null },
    name: { type: String, required: true, trim: true },
    variantName: { type: String, default: '' },
    hsnCode: { type: String, default: '' },
    gstRate: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 0.001 },
    mrp: { type: Number, default: 0 },
    price: { type: Number, required: true, min: 0 }, // GST inclusive
    purchaseRate: { type: Number, default: 0 },
    discount: { type: Number, default: 0, min: 0 },
    lineTotal: { type: Number, required: true },
    gstAmount: { type: Number, default: 0 },
    returnedQuantity: { type: Number, default: 0 },
});

const billSchema = new Schema(
    {
        sellerId: owner,
        invoiceNumber: { type: String, required: true },
        /** Made by the till, so a bill saved offline and sent twice is stored once. */
        clientId: { type: String, default: undefined },
        customerId: { type: ObjectId, ref: 'GroceryPosParty', default: null },
        customerName: { type: String, default: 'Walk-in customer' },
        customerPhone: { type: String, default: '' },
        items: { type: [billItemSchema], default: [] },
        subtotal: { type: Number, required: true },
        billDiscount: { type: Number, default: 0 },
        /** Value of goods taken back in an exchange, set against this bill. */
        exchangeCredit: { type: Number, default: 0 },
        exchangeOf: { type: ObjectId, ref: 'GroceryPosBill', default: null },
        roundOff: { type: Number, default: 0 },
        gstTotal: { type: Number, default: 0 },
        total: { type: Number, required: true }, // negative when an exchange pays money back
        payments: {
            type: [{ _id: false, mode: { type: String, enum: ['cash', 'upi', 'card', 'credit'], required: true }, amount: { type: Number, required: true } }],
            default: [],
        },
        status: { type: String, enum: ['completed', 'cancelled'], default: 'completed' },
        cancelReason: { type: String, default: '' },
        note: { type: String, trim: true, default: '' },
        staffId: { type: ObjectId, ref: 'GrocerySellerStaff', default: null },
        byName: { type: String, default: '' },
        billedAt: { type: Date, default: Date.now },
    },
    { collection: 'grocery_pos_bills', timestamps: true },
);
billSchema.index({ sellerId: 1, invoiceNumber: 1 }, { unique: true });
billSchema.index({ sellerId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });
billSchema.index({ sellerId: 1, billedAt: -1 });
billSchema.index({ customerId: 1, billedAt: -1 });

const purchaseSchema = new Schema(
    {
        sellerId: owner,
        supplierId: { type: ObjectId, ref: 'GroceryPosParty', default: null },
        supplierName: { type: String, default: '' },
        invoiceNumber: { type: String, trim: true, default: '' },
        items: {
            type: [{
                _id: false,
                productId: { type: ObjectId, ref: 'GroceryProduct', required: true },
                variantId: { type: ObjectId, required: true },
                name: { type: String, default: '' },
                quantity: { type: Number, required: true, min: 0.001 },
                rate: { type: Number, required: true, min: 0 }, // GST inclusive
                gstRate: { type: Number, default: 0 },
                lineTotal: { type: Number, default: 0 },
            }],
            default: [],
        },
        total: { type: Number, default: 0 },
        gstTotal: { type: Number, default: 0 },
        paid: { type: Number, default: 0, min: 0 },
        status: { type: String, enum: ['draft', 'completed', 'cancelled'], default: 'draft' },
        note: { type: String, trim: true, default: '' },
        purchasedAt: { type: Date, default: Date.now },
        byName: { type: String, default: '' },
    },
    { collection: 'grocery_pos_purchases', timestamps: true },
);
purchaseSchema.index({ sellerId: 1, status: 1, purchasedAt: -1 });

const posSettingsSchema = new Schema(
    {
        sellerId: { ...owner, unique: true },
        invoicePrefix: { type: String, trim: true, default: 'INV-', maxlength: 12 },
        footerNote: { type: String, trim: true, default: 'Thank you, visit again', maxlength: 200 },
        paperWidth: { type: String, enum: ['58mm', '80mm', 'A4'], default: '80mm' },
        showGst: { type: Boolean, default: true },
        roundToRupee: { type: Boolean, default: false },
        /** Unfinished bills, so the till can be reopened on another device. */
        heldBills: { type: [Schema.Types.Mixed], default: [] },
    },
    { collection: 'grocery_pos_settings', timestamps: true },
);

roundMoneyPaths(partySchema, ['balance', 'creditLimit']);
roundMoneyPaths(partyEntrySchema, ['amount', 'balanceAfter']);
roundMoneyPaths(billSchema, ['items.price', 'items.discount', 'items.lineTotal', 'items.gstAmount', 'subtotal', 'billDiscount', 'exchangeCredit', 'roundOff', 'gstTotal', 'total', 'payments.amount']);
roundMoneyPaths(purchaseSchema, ['items.rate', 'items.lineTotal', 'total', 'gstTotal', 'paid']);

export const GroceryCounter = mongoose.model('GroceryCounter', counterSchema);
export const GroceryPosParty = mongoose.model('GroceryPosParty', partySchema);
export const GroceryPosPartyEntry = mongoose.model('GroceryPosPartyEntry', partyEntrySchema);
export const GroceryPosBill = mongoose.model('GroceryPosBill', billSchema);
export const GroceryPosPurchase = mongoose.model('GroceryPosPurchase', purchaseSchema);
export const GroceryPosSettings = mongoose.model('GroceryPosSettings', posSettingsSchema);
