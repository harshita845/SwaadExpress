import mongoose from 'mongoose';
import { roundMoneyPaths } from '../../../utils/moneySchema.js';

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

/** Coupons are paid for by the platform: the seller's earning is not reduced. */
const couponSchema = new Schema(
    {
        code: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
        title: { type: String, trim: true, default: '' },
        description: { type: String, trim: true, default: '' },
        type: { type: String, enum: ['percent', 'flat', 'free_delivery'], required: true },
        value: { type: Number, default: 0, min: 0 },
        maxDiscount: { type: Number, default: 0, min: 0 }, // 0 = no cap
        minOrder: { type: Number, default: 0, min: 0 },
        usageLimit: { type: Number, default: 0, min: 0 }, // 0 = unlimited
        perUserLimit: { type: Number, default: 1, min: 0 }, // 0 = unlimited
        usedCount: { type: Number, default: 0 },
        firstOrderOnly: { type: Boolean, default: false },
        categoryIds: { type: [ObjectId], ref: 'GroceryCategory', default: [] }, // empty = everything
        startsAt: { type: Date, required: true },
        endsAt: { type: Date, required: true },
        isActive: { type: Boolean, default: true },
        isHidden: { type: Boolean, default: false }, // works when typed, not listed
    },
    { collection: 'grocery_coupons', timestamps: true },
);
couponSchema.index({ code: 1 }, { unique: true });
roundMoneyPaths(couponSchema, ['maxDiscount', 'minOrder']);

/** seq makes the per-user limit race-free: two checkouts cannot both take use number 1. */
const couponUseSchema = new Schema(
    {
        couponId: { type: ObjectId, required: true },
        userId: { type: ObjectId, required: true },
        checkoutId: { type: ObjectId, required: true },
        seq: { type: Number, required: true },
    },
    { collection: 'grocery_coupon_uses', timestamps: true },
);
couponUseSchema.index({ couponId: 1, userId: 1, seq: 1 }, { unique: true });
couponUseSchema.index({ checkoutId: 1 });

/** A sale the admin sets up and sellers join with their own products. The seller funds it. */
const campaignSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, trim: true, default: '', maxlength: 500 },
        bannerImage: { type: String, trim: true, default: '' },
        categoryIds: { type: [ObjectId], ref: 'GroceryCategory', default: [] }, // empty = all categories
        discountType: { type: String, enum: ['percent', 'flat'], required: true },
        discountValue: { type: Number, required: true, min: 0 },
        maxDiscount: { type: Number, default: 0, min: 0 },
        joinBy: { type: Date, required: true },
        startsAt: { type: Date, required: true },
        endsAt: { type: Date, required: true },
        status: { type: String, enum: ['draft', 'published', 'paused', 'cancelled'], default: 'draft' },
    },
    { collection: 'grocery_campaigns', timestamps: true },
);
campaignSchema.index({ status: 1, startsAt: 1, endsAt: 1 });

const campaignEntrySchema = new Schema(
    {
        campaignId: { type: ObjectId, ref: 'GroceryCampaign', required: true },
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true },
        status: { type: String, enum: ['joined', 'declined'], required: true },
        productIds: { type: [ObjectId], ref: 'GroceryProduct', default: [] },
    },
    { collection: 'grocery_campaign_entries', timestamps: true },
);
campaignEntrySchema.index({ campaignId: 1, sellerId: 1 }, { unique: true });
campaignEntrySchema.index({ productIds: 1 });

const bannerSchema = new Schema({
    // photo: the picture fills the banner. card: a coloured card with the picture on the right.
    style: { type: String, enum: ['photo', 'card'], default: 'photo' },
    image: { type: String, required: true },
    backgroundColor: { type: String, trim: true, default: '' }, // card only; empty = gold
    buttonText: { type: String, trim: true, default: '' },
    startsAt: { type: Date, default: null }, // empty = shown right away
    endsAt: { type: Date, default: null }, // empty = until switched off
    title: { type: String, trim: true, default: '' },
    subtitle: { type: String, trim: true, default: '' },
    linkType: { type: String, enum: ['none', 'header', 'category', 'subcategory', 'product', 'seller', 'campaign', 'url'], default: 'none' },
    linkValue: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
});

/** Blocks of the grocery home page, or of one header tab when headerId is set. */
const homeSectionSchema = new Schema(
    {
        headerId: { type: ObjectId, ref: 'GroceryCategory', default: null },
        type: { type: String, enum: ['hero', 'banners', 'notice', 'categories', 'products', 'offer', 'campaign', 'coupons', 'brands', 'sellers', 'again'], required: true },
        title: { type: String, trim: true, default: '' },
        subtitle: { type: String, trim: true, default: '' },
        image: { type: String, trim: true, default: '' },
        backgroundColor: { type: String, trim: true, default: '' },
        banners: { type: [bannerSchema], default: [] },
        autoplaySeconds: { type: Number, default: 4, min: 0, max: 30 }, // 0 = moves only by hand
        messages: { type: [String], default: [] }, // lines of a notice
        categoryIds: { type: [ObjectId], ref: 'GroceryCategory', default: [] },
        productIds: { type: [ObjectId], ref: 'GroceryProduct', default: [] },
        sellerIds: { type: [ObjectId], ref: 'GrocerySeller', default: [] },
        brandIds: { type: [ObjectId], ref: 'GroceryBrand', default: [] }, // empty = every brand sold nearby
        campaignId: { type: ObjectId, ref: 'GroceryCampaign', default: null }, // empty = every running sale
        sort: { type: String, enum: ['popular', 'newest', 'price_low', 'discount'], default: 'popular' },
        limit: { type: Number, default: 12, min: 1, max: 40 },
        layout: { type: String, enum: ['row', 'grid'], default: 'row' },
        columns: { type: Number, default: 4, min: 1, max: 8 },
        order: { type: Number, default: 0 },
        isActive: { type: Boolean, default: true },
    },
    { collection: 'grocery_home_sections', timestamps: true },
);
homeSectionSchema.index({ headerId: 1, isActive: 1, order: 1 });

export const GroceryCoupon = mongoose.model('GroceryCoupon', couponSchema);
export const GroceryCouponUse = mongoose.model('GroceryCouponUse', couponUseSchema);
export const GroceryCampaign = mongoose.model('GroceryCampaign', campaignSchema);
export const GroceryCampaignEntry = mongoose.model('GroceryCampaignEntry', campaignEntrySchema);
export const GroceryHomeSection = mongoose.model('GroceryHomeSection', homeSectionSchema);
