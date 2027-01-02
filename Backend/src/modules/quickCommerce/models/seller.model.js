import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from '../../../config/env.js';
import { roundMoneyPaths } from '../../../utils/moneySchema.js';
import { STAFF_PERMISSIONS } from '../constants.js';

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

/** Password hashing shared by sellers and their staff. Changing a password ends older sessions. */
function withPassword(schema) {
    schema.add({
        password: { type: String, required: true, select: false },
        sessionsValidFrom: { type: Date, default: null },
    });
    schema.pre('save', async function hashPassword(next) {
        if (!this.isModified('password')) return next();
        this.password = await bcrypt.hash(this.password, config.bcryptSaltRounds || 10);
        if (!this.isNew) this.sessionsValidFrom = new Date();
        return next();
    });
    schema.methods.comparePassword = function comparePassword(candidate) {
        return bcrypt.compare(String(candidate || ''), this.password);
    };
}

const pushDeviceSchema = new Schema(
    {
        fcmToken: { type: String, trim: true },
        voipToken: { type: String, trim: true },
        pushPlatform: { type: String, enum: ['web', 'mobile'], default: 'mobile' },
        devicePlatform: { type: String, enum: ['ios', 'android', 'web', 'unknown'], default: 'unknown' },
        appRole: { type: String, trim: true },
        deviceId: { type: String, trim: true },
        nativeAlert: { type: Boolean, default: false },
        lastSeenAt: { type: Date, default: Date.now },
    },
    { _id: true },
);

const sellerSchema = new Schema(
    {
        ownerName: { type: String, required: true, trim: true, maxlength: 80 },
        shopName: { type: String, required: true, trim: true, maxlength: 120 },
        phone: { type: String, required: true, trim: true }, // 10 digits
        email: { type: String, trim: true, lowercase: true, default: '' },
        logo: { type: String, trim: true, default: '' },
        coverImage: { type: String, trim: true, default: '' },
        description: { type: String, trim: true, default: '', maxlength: 1000 },
        address: {
            line: { type: String, trim: true, default: '' },
            locality: { type: String, trim: true, default: '' },
            city: { type: String, trim: true, default: '' },
            state: { type: String, trim: true, default: '' },
            pincode: { type: String, trim: true, default: '' },
        },
        location: {
            type: { type: String, enum: ['Point'], default: 'Point' },
            coordinates: { type: [Number], required: true }, // [lng, lat]
        },
        serviceRadiusKm: { type: Number, default: 5, min: 1, max: 100 },
        gstin: { type: String, trim: true, uppercase: true, default: '' },
        documents: {
            tradeLicense: { type: String, default: '' },
            gstCertificate: { type: String, default: '' },
            idProof: { type: String, default: '' },
            fssaiLicense: { type: String, default: '' },
            other: { type: String, default: '' },
        },
        bank: {
            accountHolder: { type: String, trim: true, default: '' },
            accountNumber: { type: String, trim: true, default: '' },
            ifsc: { type: String, trim: true, uppercase: true, default: '' },
            bankName: { type: String, trim: true, default: '' },
            upiId: { type: String, trim: true, default: '' },
        },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
        rejectionReason: { type: String, trim: true, default: '' },
        reviewedAt: { type: Date, default: null },
        reviewedBy: { type: ObjectId, ref: 'FoodAdmin', default: null },
        isActive: { type: Boolean, default: true }, // admin switch
        /** The seller's own open/closed switch; hours are applied on top when useHours is on. */
        isOpen: { type: Boolean, default: true },
        useHours: { type: Boolean, default: false },
        hours: {
            open: { type: String, default: '09:00' },
            close: { type: String, default: '22:00' },
            days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] }, // 0 = Sunday
        },
        holiday: {
            from: { type: Date, default: null },
            to: { type: Date, default: null },
            message: { type: String, trim: true, default: '' },
        },
        ratingAverage: { type: Number, default: 0 },
        ratingCount: { type: Number, default: 0 },
        fcmTokens: { type: [String], default: [] },
        fcmTokenMobile: { type: [String], default: [] },
        pushDevices: { type: [pushDeviceSchema], default: [] },
        /** Touched by every payout write, so two withdrawals for one seller cannot run at once. */
        payoutSeq: { type: Number, default: 0 },
        lastLoginAt: { type: Date, default: null },
        /** Set once the account is deleted: the row then only ties old orders and payouts together. */
        deletedAt: { type: Date, default: null },
    },
    { collection: 'grocery_sellers', timestamps: true },
);
withPassword(sellerSchema);
sellerSchema.index({ phone: 1 }, { unique: true });
sellerSchema.index({ location: '2dsphere' });
sellerSchema.index({ status: 1, isActive: 1 });

const staffSchema = new Schema(
    {
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true, index: true },
        name: { type: String, required: true, trim: true, maxlength: 80 },
        phone: { type: String, required: true, trim: true },
        roleName: { type: String, trim: true, default: 'Staff' },
        permissions: { type: [String], enum: STAFF_PERMISSIONS, default: [] },
        isActive: { type: Boolean, default: true },
        lastLoginAt: { type: Date, default: null },
    },
    { collection: 'grocery_seller_staff', timestamps: true },
);
withPassword(staffSchema);
staffSchema.index({ phone: 1 }, { unique: true });

const staffActivitySchema = new Schema(
    {
        sellerId: { type: ObjectId, required: true },
        staffId: { type: ObjectId, required: true },
        staffName: { type: String, default: '' },
        method: { type: String, default: '' },
        path: { type: String, default: '' },
    },
    { collection: 'grocery_staff_activity', timestamps: { createdAt: true, updatedAt: false } },
);
staffActivitySchema.index({ sellerId: 1, createdAt: -1 });
staffActivitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

/** Cash a staff member handed over to the owner from counter sales. */
const staffCashSchema = new Schema(
    {
        sellerId: { type: ObjectId, required: true, index: true },
        staffId: { type: ObjectId, ref: 'GrocerySellerStaff', required: true },
        amount: { type: Number, required: true, min: 0.01 },
        note: { type: String, trim: true, default: '' },
    },
    { collection: 'grocery_staff_cash', timestamps: true },
);
roundMoneyPaths(staffCashSchema, ['amount']);

const sellerWithdrawalSchema = new Schema(
    {
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true },
        amount: { type: Number, required: true, min: 1 },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
        bank: { type: Schema.Types.Mixed, default: {} },
        reference: { type: String, trim: true, default: '' },
        note: { type: String, trim: true, default: '' },
        processedBy: { type: ObjectId, ref: 'FoodAdmin', default: null },
        processedAt: { type: Date, default: null },
        idempotencyKey: { type: String, default: undefined },
    },
    { collection: 'grocery_seller_withdrawals', timestamps: true },
);
sellerWithdrawalSchema.index({ sellerId: 1, createdAt: -1 });
sellerWithdrawalSchema.index({ status: 1, createdAt: -1 });
sellerWithdrawalSchema.index(
    { sellerId: 1, idempotencyKey: 1 },
    { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);
roundMoneyPaths(sellerWithdrawalSchema, ['amount']);

export const GrocerySeller = mongoose.model('GrocerySeller', sellerSchema);
export const GrocerySellerStaff = mongoose.model('GrocerySellerStaff', staffSchema);
export const GroceryStaffActivity = mongoose.model('GroceryStaffActivity', staffActivitySchema);
export const GroceryStaffCash = mongoose.model('GroceryStaffCash', staffCashSchema);
export const GrocerySellerWithdrawal = mongoose.model('GrocerySellerWithdrawal', sellerWithdrawalSchema);
