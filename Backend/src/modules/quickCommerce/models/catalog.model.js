import mongoose from 'mongoose';
import { roundMoneyPaths } from '../../../utils/moneySchema.js';

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

/** Three levels: header (tab) > category > subcategory. */
const categorySchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        slug: { type: String, required: true, trim: true, lowercase: true },
        type: { type: String, enum: ['header', 'category', 'subcategory'], required: true },
        parentId: { type: ObjectId, ref: 'GroceryCategory', default: null },
        description: { type: String, trim: true, default: '' },
        image: { type: String, trim: true, default: '' },
        icon: { type: String, trim: true, default: '' },
        headerColor: { type: String, trim: true, default: '' },
        headerTextColor: { type: String, trim: true, default: '' },
        /** 'inherit' uses the parent's commission; a header left on 'inherit' takes none. */
        commissionType: { type: String, enum: ['inherit', 'percent', 'per_unit'], default: 'inherit' },
        commissionValue: { type: Number, default: 0, min: 0 },
        /** Read from the header category only. */
        handlingFeeType: { type: String, enum: ['none', 'fixed', 'percent'], default: 'none' },
        handlingFeeValue: { type: Number, default: 0, min: 0 },
        sortOrder: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
    },
    { collection: 'grocery_categories', timestamps: true },
);
categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ type: 1, parentId: 1, isActive: 1, sortOrder: 1 });

const brandSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        key: { type: String, required: true }, // lower-case name, so "Amul" and "amul" are one brand
        logo: { type: String, trim: true, default: '' },
        isActive: { type: Boolean, default: true },
        createdBySeller: { type: ObjectId, ref: 'GrocerySeller', default: null },
    },
    { collection: 'grocery_brands', timestamps: true },
);
brandSchema.index({ key: 1 }, { unique: true });

/** Price and stock live only here; a product without options has exactly one variant. */
const variantSchema = new Schema({
    name: { type: String, trim: true, default: '' }, // "500 g", "Pack of 2"
    sku: { type: String, trim: true, default: '' },
    barcode: { type: String, trim: true, default: '' },
    mrp: { type: Number, required: true, min: 0 },
    price: { type: Number, required: true, min: 0 },
    wholesalePrice: { type: Number, min: 0, default: 0 },
    purchaseRate: { type: Number, min: 0, default: 0 },
    stock: { type: Number, default: 0 },
    lowStockAt: { type: Number, default: 5, min: 0 },
    rackCode: { type: String, trim: true, default: '' },
});

const productSchema = new Schema(
    {
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true },
        name: { type: String, required: true, trim: true, maxlength: 160 },
        slug: { type: String, required: true, trim: true, lowercase: true },
        description: { type: String, trim: true, default: '', maxlength: 5000 },
        brand: { type: String, trim: true, default: '' },
        images: { type: [String], default: [] },
        tags: { type: [String], default: [] },
        headerId: { type: ObjectId, ref: 'GroceryCategory', required: true },
        categoryId: { type: ObjectId, ref: 'GroceryCategory', required: true },
        subcategoryId: { type: ObjectId, ref: 'GroceryCategory', default: null },
        variants: {
            type: [variantSchema],
            validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'At least one price option is required' },
        },
        /** Lowest price and summed stock, kept in step with the variants for sorting and filtering. */
        minPrice: { type: Number, default: 0 },
        totalStock: { type: Number, default: 0 },
        discountPercent: { type: Number, default: 0 },
        maxPerOrder: { type: Number, default: 20, min: 1 },
        hsnCode: { type: String, trim: true, default: '' },
        gstRate: { type: Number, default: 0, min: 0, max: 100 },
        isReturnable: { type: Boolean, default: true },
        isFeatured: { type: Boolean, default: false },
        isActive: { type: Boolean, default: true },
        approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
        approvalNote: { type: String, trim: true, default: '' },
        approvedAt: { type: Date, default: null },
        manufacturedAt: { type: Date, default: null },
        expiresAt: { type: Date, default: null },
        showDates: { type: Boolean, default: false },
        ratingAverage: { type: Number, default: 0 },
        ratingCount: { type: Number, default: 0 },
        soldCount: { type: Number, default: 0 },
        isDeleted: { type: Boolean, default: false },
    },
    // Stock changes also bump __v, so saving an edit made on old stock numbers fails instead of undoing a sale.
    { collection: 'grocery_products', timestamps: true, optimisticConcurrency: true },
);
productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ sellerId: 1, isDeleted: 1, approvalStatus: 1, isActive: 1 });
productSchema.index({ headerId: 1, isActive: 1, approvalStatus: 1 });
productSchema.index({ categoryId: 1, isActive: 1, approvalStatus: 1 });
productSchema.index({ subcategoryId: 1, isActive: 1, approvalStatus: 1 });
productSchema.index({ sellerId: 1, 'variants.barcode': 1 });
productSchema.index({ approvalStatus: 1, createdAt: -1 });
productSchema.pre('validate', function syncTotals(next) {
    if (this.isModified('variants') || this.isNew) {
        this.minPrice = this.variants.length ? Math.min(...this.variants.map((v) => Number(v.price) || 0)) : 0;
        this.discountPercent = Math.max(0, ...this.variants.map((v) => (v.mrp > v.price ? Math.round(((v.mrp - v.price) / v.mrp) * 100) : 0)));
        this.totalStock = this.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
    }
    next();
});
roundMoneyPaths(productSchema, ['variants.mrp', 'variants.price', 'variants.wholesalePrice', 'variants.purchaseRate', 'minPrice']);

/** One row per stock change: the audit trail behind every variant's stock number. */
const stockMovementSchema = new Schema(
    {
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true },
        productId: { type: ObjectId, ref: 'GroceryProduct', required: true },
        variantId: { type: ObjectId, required: true },
        productName: { type: String, default: '' },
        change: { type: Number, required: true },
        reason: {
            type: String,
            enum: ['order', 'order_cancelled', 'return', 'manual', 'stock_count', 'pos_sale', 'pos_cancelled', 'pos_return', 'purchase', 'purchase_cancelled'],
            required: true,
        },
        referenceId: { type: ObjectId, default: null },
        note: { type: String, trim: true, default: '' },
        byId: { type: ObjectId, default: null },
        byName: { type: String, trim: true, default: '' },
    },
    { collection: 'grocery_stock_movements', timestamps: { createdAt: true, updatedAt: false } },
);
stockMovementSchema.index({ sellerId: 1, createdAt: -1 });
stockMovementSchema.index({ productId: 1, createdAt: -1 });

export const GroceryCategory = mongoose.model('GroceryCategory', categorySchema);
export const GroceryBrand = mongoose.model('GroceryBrand', brandSchema);
export const GroceryProduct = mongoose.model('GroceryProduct', productSchema);
export const GroceryStockMovement = mongoose.model('GroceryStockMovement', stockMovementSchema);
