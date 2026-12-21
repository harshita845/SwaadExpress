import mongoose from 'mongoose';

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

const cartSchema = new Schema(
    {
        userId: { type: ObjectId, ref: 'FoodUser', required: true, unique: true },
        /** Active store locking the grocery cart; null when empty. Legacy carts derive it from items. */
        storeId: { type: ObjectId, ref: 'GrocerySeller', default: null },
        items: {
            type: [{
                _id: false,
                productId: { type: ObjectId, ref: 'GroceryProduct', required: true },
                variantId: { type: ObjectId, required: true },
                quantity: { type: Number, required: true, min: 1 },
            }],
            default: [],
        },
    },
    { collection: 'grocery_carts', timestamps: true },
);

const wishlistSchema = new Schema(
    {
        userId: { type: ObjectId, ref: 'FoodUser', required: true, unique: true },
        productIds: { type: [ObjectId], ref: 'GroceryProduct', default: [] },
    },
    { collection: 'grocery_wishlists', timestamps: true },
);

const reviewSchema = new Schema(
    {
        productId: { type: ObjectId, ref: 'GroceryProduct', required: true },
        sellerId: { type: ObjectId, ref: 'GrocerySeller', required: true },
        userId: { type: ObjectId, ref: 'FoodUser', required: true },
        orderId: { type: ObjectId, ref: 'GroceryOrder', required: true },
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String, trim: true, default: '', maxlength: 1000 },
        images: { type: [String], default: [] },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    },
    { collection: 'grocery_reviews', timestamps: true },
);
reviewSchema.index({ userId: 1, productId: 1 }, { unique: true });
reviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });

const ticketSchema = new Schema(
    {
        ownerType: { type: String, enum: ['USER', 'SELLER'], required: true },
        ownerId: { type: ObjectId, required: true },
        orderId: { type: ObjectId, ref: 'GroceryOrder', default: null },
        subject: { type: String, required: true, trim: true, maxlength: 160 },
        category: { type: String, trim: true, default: 'general' },
        status: { type: String, enum: ['open', 'in_progress', 'closed'], default: 'open' },
        messages: {
            type: [{
                from: { type: String, enum: ['OWNER', 'ADMIN'], required: true },
                text: { type: String, trim: true, default: '', maxlength: 2000 },
                image: { type: String, default: '' },
                at: { type: Date, default: Date.now },
            }],
            default: [],
        },
        lastMessageAt: { type: Date, default: Date.now },
    },
    { collection: 'grocery_tickets', timestamps: true },
);
ticketSchema.index({ ownerType: 1, ownerId: 1, lastMessageAt: -1 });
ticketSchema.index({ status: 1, lastMessageAt: -1 });

/** Grocery notification list for customers and sellers. Rows delete themselves after 30 days. */
const notificationSchema = new Schema(
    {
        ownerType: { type: String, enum: ['USER', 'SELLER'], required: true },
        ownerId: { type: ObjectId, required: true },
        type: { type: String, default: 'info' },
        title: { type: String, required: true },
        body: { type: String, default: '' },
        orderId: { type: ObjectId, default: null },
        isRead: { type: Boolean, default: false },
    },
    { collection: 'grocery_notifications', timestamps: true },
);
notificationSchema.index({ ownerType: 1, ownerId: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const GroceryCart = mongoose.model('GroceryCart', cartSchema);
export const GroceryWishlist = mongoose.model('GroceryWishlist', wishlistSchema);
export const GroceryReview = mongoose.model('GroceryReview', reviewSchema);
export const GroceryTicket = mongoose.model('GroceryTicket', ticketSchema);
export const GroceryNotification = mongoose.model('GroceryNotification', notificationSchema);
