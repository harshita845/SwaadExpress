import mongoose from 'mongoose';

/** One document. Everything the admin can change about grocery fees, timers and rules. */
const settingsSchema = new mongoose.Schema(
    {
        key: { type: String, default: 'grocery', unique: true },
        isEnabled: { type: Boolean, default: true },
        homeCreated: { type: Boolean, default: false }, // the first home page was made (home.service.js)
        searchHints: { type: [String], default: [] }, // words in the search box; empty = category names
        etaLabel: { type: String, trim: true, default: '12-15 mins', maxlength: 40 },
        codEnabled: { type: Boolean, default: true },
        onlineEnabled: { type: Boolean, default: true },
        walletEnabled: { type: Boolean, default: true },
        minOrderValue: { type: Number, default: 0, min: 0 },
        maxCodOrder: { type: Number, default: 0, min: 0 }, // 0 = no limit
        // What the customer pays, per shop
        deliveryMode: { type: String, enum: ['fixed', 'distance'], default: 'distance' },
        fixedDeliveryFee: { type: Number, default: 30, min: 0 },
        baseDeliveryFee: { type: Number, default: 25, min: 0 },
        baseDistanceKm: { type: Number, default: 2, min: 0 },
        perKmFee: { type: Number, default: 8, min: 0 },
        freeDeliveryAbove: { type: Number, default: 0, min: 0 }, // 0 = never free
        platformFee: { type: Number, default: 0, min: 0 },
        handlingFeeStrategy: { type: String, enum: ['none', 'highest', 'sum'], default: 'highest' },
        // What the rider earns
        riderBasePay: { type: Number, default: 25, min: 0 },
        riderBaseKm: { type: Number, default: 2, min: 0 },
        riderPerKm: { type: Number, default: 6, min: 0 },
        returnPickupPay: { type: Number, default: 25, min: 0 },
        // Timers
        sellerAcceptSeconds: { type: Number, default: 180, min: 30, max: 1800 },
        riderOfferSeconds: { type: Number, default: 30, min: 15, max: 600 },
        dispatchRadiusKm: { type: [Number], default: [5, 10, 15] },
        paymentMinutes: { type: Number, default: 15, min: 5, max: 60 },
        // Returns
        returnsEnabled: { type: Boolean, default: true },
        returnWindowHours: { type: Number, default: 24, min: 0, max: 720 },
        // Sellers
        newProductNeedsApproval: { type: Boolean, default: true },
        editedProductNeedsApproval: { type: Boolean, default: false },
        minSellerWithdrawal: { type: Number, default: 100, min: 1 },
    },
    { collection: 'grocery_settings', timestamps: true },
);

export const GrocerySettings = mongoose.model('GrocerySettings', settingsSchema);
