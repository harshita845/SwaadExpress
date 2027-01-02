import { z } from 'zod';
import { STAFF_PERMISSIONS } from '../constants.js';
import { t } from '../utils/http.js';

/** The shape of every request body. Anything not listed here is dropped. */
const bool = z.boolean();
const images = (max) => z.array(t.url).max(max);
const quantity = z.coerce.number().int().min(1).max(1000);
const weight = z.coerce.number().min(0.001).max(1_000_000);
const point = z.object({ lat: t.lat, lng: t.lng });
const dateOrNull = z.union([z.null(), z.literal('').transform(() => null), t.date]);
const password = z.string().min(6, 'Use at least 6 characters').max(72);
const otp = z.coerce.string().trim().min(4).max(8);

export const address = z.object({
    label: t.text(30).default('Home'), name: t.text(80).default(''), phone: t.text(20).default(''), line: t.name(500), landmark: t.text(200).default(''),
    city: t.text(80).default(''), pincode: t.text(10).default(''), lat: t.lat, lng: t.lng,
});

export const quote = z.object({ address: point.passthrough().nullish(), couponCode: t.text(30).default(''), tip: t.money.max(5000).default(0), useWallet: bool.default(false) });
export const cartItem = z.object({ productId: t.id, variantId: t.id, quantity: z.coerce.number().int().min(0).max(1000) });
export const checkout = z.object({
    idempotencyKey: z.string().trim().min(8).max(100), address, paymentMethod: z.enum(['cod', 'online', 'wallet']), useWallet: bool.default(false),
    couponCode: t.text(30).default(''), tip: t.money.max(5000).default(0), instructions: t.text(500).default(''), expectedTotal: t.money.optional(),
});
export const payment = z.object({ paymentId: z.string().trim().min(1).max(100), signature: z.string().trim().min(1).max(300) });
export const reason = z.object({ reason: t.text(300).default('') });
export const reasonNeeded = z.object({ reason: t.name(300) });
export const note = z.object({ note: t.text(500).default('') });
export const noteNeeded = z.object({ note: t.name(500) });
export const returnRequest = z.object({ items: z.array(z.object({ itemId: t.id, quantity })).min(1, 'Choose at least one item').max(100), reason: t.name(500), images: images(6).default([]) });
export const review = z.object({ orderId: t.id, productId: t.id, rating: z.coerce.number().int().min(1).max(5), comment: t.text(1000).default(''), images: images(5).default([]) });
export const ticket = z.object({ subject: t.name(160), category: t.text(40).default('general'), text: t.name(2000), image: t.url.default(''), orderId: t.idOrNull });
export const message = z.object({ text: t.text(2000).default(''), image: t.url.default('') }).refine((m) => m.text || m.image, 'Write a message');
export const readIds = z.object({ ids: z.array(t.id).max(200).optional() });

export const pushToken = z.object({
    token: z.string().trim().min(10).max(4096),
    platform: z.enum(['web', 'mobile']).default('web'),
    // The SwaadExpress Seller app: which phone, and whether it rings natively for new orders.
    deviceId: z.string().trim().max(200).optional(),
    nativeAlert: z.boolean().optional(),
});

/* sellers */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the 24-hour format, like 09:30');
const shopFields = {
    ownerName: t.name(80), shopName: t.name(120), email: t.text(120).email().or(z.literal('')), logo: t.url, coverImage: t.url, description: t.text(1000),
    address: z.object({ line: t.text(300).default(''), locality: t.text(120).default(''), city: t.text(80).default(''), state: t.text(80).default(''), pincode: t.text(10).default('') }),
    location: point, serviceRadiusKm: z.coerce.number().min(1).max(100), gstin: t.text(20),
    documents: z.object({ tradeLicense: t.url, gstCertificate: t.url, idProof: t.url, fssaiLicense: t.url, other: t.url }).partial(),
    bank: z.object({ accountHolder: t.text(120), accountNumber: t.text(30), ifsc: t.text(15), bankName: t.text(80), upiId: t.text(80) }).partial(),
};
const newShop = z.object(shopFields).partial().required({ ownerName: true, shopName: true, location: true, address: true }).extend({ phone: t.phone, password });
export const sellerOtp = z.object({ phone: t.phone, purpose: z.enum(['signup', 'reset']) });
export const sellerRegister = newShop.extend({ otp });
export const sellerCreate = newShop;
export const sellerLogin = z.object({ phone: t.phone, password: z.string().min(1).max(72) });
export const sellerReset = z.object({ phone: t.phone, otp, password });
export const accountDelete = z.object({ password: z.string().min(1).max(72) });
export const passwordChange = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password });
export const sellerProfile = z.object(shopFields).partial();
export const sellerAdminUpdate = z.object({ ...shopFields, phone: t.phone, isActive: bool }).partial();
export const sellerReview = z.object({ status: z.enum(['approved', 'rejected']), reason: t.text(500).default('') });
export const sellerAvailability = z.object({
    isOpen: bool, useHours: bool, hours: z.object({ open: hhmm, close: hhmm, days: z.array(z.number().int().min(0).max(6)).max(7) }),
    holiday: z.object({ from: dateOrNull, to: dateOrNull, message: t.text(200).default('') }),
}).partial();
export const staff = z.object({ name: t.name(80), phone: t.phone, roleName: t.text(40), permissions: z.array(z.enum(STAFF_PERMISSIONS)), isActive: bool, password });
export const staffNew = staff.partial({ roleName: true, isActive: true });
export const staffEdit = staff.partial();
export const staffCash = z.object({ staffId: t.id, amount: t.money.min(0.01), note: t.text(200).default('') });
export const withdrawal = z.object({ amount: t.money.min(1), idempotencyKey: z.string().trim().min(8).max(100).optional() });
export const withdrawalDecision = z.object({ status: z.enum(['approved', 'rejected']), reference: t.text(120).default(''), note: t.text(300).default('') });
export const campaignAnswer = z.object({ join: bool, productIds: z.array(t.id).max(500).default([]) });
export const returnCheck = z.object({ restock: z.array(z.object({ itemId: t.id, quantity: z.coerce.number().int().min(0) })).max(100).default([]) });

/* products */
const variant = z.object({
    _id: t.id.optional(), name: t.text(80).default(''), sku: t.text(60).default(''), barcode: t.text(60).default(''), mrp: t.money, price: t.money,
    wholesalePrice: t.money.default(0), purchaseRate: t.money.default(0), stock: z.coerce.number().min(0).max(1_000_000).default(0), lowStockAt: z.coerce.number().min(0).default(5), rackCode: t.text(40).default(''),
});
const productFields = z.object({
    name: t.name(160), description: t.text(5000), brand: t.text(80), images: images(10), tags: z.array(t.text(40)).max(20), categoryId: t.id, subcategoryId: t.idOrNull,
    variants: z.array(variant).min(1, 'Add at least one price').max(30), maxPerOrder: z.coerce.number().int().min(1).max(1000), hsnCode: t.text(12), gstRate: z.coerce.number().min(0).max(100),
    isReturnable: bool, isActive: bool, manufacturedAt: dateOrNull, expiresAt: dateOrNull, showDates: bool,
});
export const productNew = productFields.partial().required({ name: true, categoryId: true, variants: true });
export const productEdit = productFields.partial();
export const productByAdmin = productNew.extend({ sellerId: t.id });
export const productReview = z.object({ status: z.enum(['approved', 'rejected']), note: t.text(300).default('') });
export const productFeature = z.object({ isFeatured: bool, isActive: bool }).partial();
export const stockSet = z.object({ variantId: t.id, stock: z.coerce.number().min(0).max(1_000_000), note: t.text(200).default('') });
export const stockCount = z.object({ items: z.array(z.object({ productId: t.id, variantId: t.id, stock: z.coerce.number().min(0).max(1_000_000) })).min(1).max(500), note: t.text(200).default('') });

/* delivery */
export const otpOnly = z.object({ otp });
export const deliverDone = z.object({ otp, cashCollected: bool.default(false) });
export const assign = z.object({ kind: z.enum(['delivery', 'return']).default('delivery'), deliveryPartnerId: t.idOrNull });

/* admin */
const categoryFields = z.object({
    name: t.name(80), type: z.enum(['header', 'category', 'subcategory']), parentId: t.idOrNull, description: t.text(500), image: t.url, icon: t.text(500),
    headerColor: t.text(60), headerTextColor: t.text(60), commissionType: z.enum(['inherit', 'percent', 'per_unit']), commissionValue: t.money,
    handlingFeeType: z.enum(['none', 'fixed', 'percent']), handlingFeeValue: t.money, sortOrder: z.coerce.number(), isActive: bool,
});
export const categoryNew = categoryFields.partial().required({ name: true, type: true });
export const categoryEdit = categoryFields.partial();
export const order = z.object({ ids: z.array(t.id).min(1).max(500) });
export const brandNew = z.object({ name: t.name(80), logo: t.url.optional(), isActive: bool.optional() });
export const brandEdit = brandNew.partial();

const period = (schema) => schema.refine((v) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt, 'The end must be after the start');
const percentOk = (type, value) => (schema) => schema.refine((v) => v[type] !== 'percent' || v[value] === undefined || v[value] <= 100, 'A percentage cannot be more than 100');
const couponFields = z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, 'Use 3 to 30 letters and numbers'), title: t.text(120), description: t.text(500), type: z.enum(['percent', 'flat', 'free_delivery']),
    value: t.money, maxDiscount: t.money, minOrder: t.money, usageLimit: z.coerce.number().int().min(0), perUserLimit: z.coerce.number().int().min(0), firstOrderOnly: bool,
    categoryIds: z.array(t.id).max(100), startsAt: t.date, endsAt: t.date, isActive: bool, isHidden: bool,
});
export const couponNew = percentOk('type', 'value')(period(couponFields.partial().required({ code: true, type: true, startsAt: true, endsAt: true })));
export const couponEdit = percentOk('type', 'value')(period(couponFields.partial()));
const campaignFields = z.object({
    name: t.name(120), description: t.text(500), bannerImage: t.url, categoryIds: z.array(t.id).max(100), discountType: z.enum(['percent', 'flat']), discountValue: t.money.min(0.01), maxDiscount: t.money,
    joinBy: t.date, startsAt: t.date, endsAt: t.date, status: z.enum(['draft', 'published', 'paused', 'cancelled']),
});
export const campaignNew = percentOk('discountType', 'discountValue')(period(campaignFields.partial().required({ name: true, discountType: true, discountValue: true, joinBy: true, startsAt: true, endsAt: true })));
export const campaignEdit = percentOk('discountType', 'discountValue')(period(campaignFields.partial()));
const colour = t.text(7).refine((v) => !v || /^#[0-9a-f]{6}$/i.test(v), 'Use a colour like #F6EDCF');
const banner = z.object({
    style: z.enum(['photo', 'card']).default('photo'), backgroundColor: colour.default(''), buttonText: t.text(30).default(''), startsAt: dateOrNull.default(null), endsAt: dateOrNull.default(null),
    image: t.url.refine(Boolean, 'Add an image'), title: t.text(120).default(''), subtitle: t.text(200).default(''),
    linkType: z.enum(['none', 'header', 'category', 'subcategory', 'product', 'seller', 'campaign', 'url']).default('none'), linkValue: t.text(500).default(''), isActive: bool.default(true),
}).refine((b) => b.linkType !== 'url' || /^(https?:\/\/|\/)/i.test(b.linkValue), 'Enter a full link').refine((b) => !b.startsAt || !b.endsAt || b.endsAt > b.startsAt, 'A banner has to end after it starts');
const sectionFields = z.object({
    headerId: t.idOrNull, type: z.enum(['hero', 'banners', 'notice', 'categories', 'products', 'offer', 'campaign', 'coupons', 'brands', 'sellers', 'again']), title: t.text(120), subtitle: t.text(200), image: t.url, backgroundColor: colour,
    autoplaySeconds: z.coerce.number().int().min(0).max(30), messages: z.array(t.name(160)).max(10), brandIds: z.array(t.id).max(60), campaignId: t.idOrNull,
    banners: z.array(banner).max(20), categoryIds: z.array(t.id).max(60), productIds: z.array(t.id).max(60), sellerIds: z.array(t.id).max(60), sort: z.enum(['popular', 'newest', 'price_low', 'discount']),
    limit: z.coerce.number().int().min(1).max(40), layout: z.enum(['row', 'grid']), columns: z.coerce.number().int().min(1).max(8), order: z.coerce.number(), isActive: bool,
});
export const sectionNew = sectionFields.partial().required({ type: true });
export const sectionEdit = sectionFields.partial();
export const reviewDecision = z.object({ status: z.enum(['approved', 'rejected']) });
export const ticketStatus = z.object({ status: z.enum(['open', 'in_progress', 'closed']) });
export const returnDecision = z.object({ approve: bool, note: t.text(500).default('') });
export const returnSettle = z.object({ refund: bool, note: t.text(500).default('') });
const seconds = (min, max) => z.coerce.number().int().min(min).max(max);
export const settings = z.object({
    searchHints: z.array(t.name(40)).max(12), isEnabled: bool, etaLabel: t.name(40), codEnabled: bool, onlineEnabled: bool, walletEnabled: bool, minOrderValue: t.money, maxCodOrder: t.money, deliveryMode: z.enum(['fixed', 'distance']),
    fixedDeliveryFee: t.money, baseDeliveryFee: t.money, baseDistanceKm: t.money, perKmFee: t.money, freeDeliveryAbove: t.money, platformFee: t.money, handlingFeeStrategy: z.enum(['none', 'highest', 'sum']),
    riderBasePay: t.money, riderBaseKm: t.money, riderPerKm: t.money, returnPickupPay: t.money, sellerAcceptSeconds: seconds(30, 1800), riderOfferSeconds: seconds(15, 600),
    dispatchRadiusKm: z.array(z.coerce.number().min(0.5).max(50)).min(1).max(10), paymentMinutes: seconds(5, 60), returnsEnabled: bool, returnWindowHours: seconds(0, 720), newProductNeedsApproval: bool,
    editedProductNeedsApproval: bool, minSellerWithdrawal: t.money.min(1),
}).partial();

/* shop counter */
const mode = z.enum(['cash', 'upi', 'card']);
const signed = z.coerce.number().finite().min(-10_000_000).max(10_000_000);
export const party = z.object({ kind: z.enum(['customer', 'supplier']), name: t.name(120), phone: t.text(15), email: t.text(120), address: t.text(300), gstin: t.text(20), creditLimit: t.money });
export const partyNew = party.partial().required({ kind: true, name: true });
export const partyEdit = party.partial();
export const partyPayment = z.object({ amount: t.money.min(0.01), mode: mode.default('cash'), note: t.text(200).default('') });
export const partyAdjust = z.object({ amount: signed.refine((v) => v !== 0, 'Enter an amount'), note: t.name(200) });
export const bill = z.object({
    clientId: z.string().trim().min(8).max(100).optional(), customerId: t.idOrNull, customerName: t.text(120).default(''), customerPhone: t.text(15).default(''),
    items: z.array(z.object({
        productId: t.idOrNull, variantId: t.idOrNull, name: t.text(160).default(''), quantity: weight, price: t.money.optional(), discount: t.money.default(0), gstRate: z.coerce.number().min(0).max(100).optional(),
    })).max(300).default([]),
    billDiscount: t.money.default(0),
    exchange: z.object({ billId: t.id, items: z.array(z.object({ itemId: t.id, quantity: weight, restock: bool.default(true) })).min(1).max(300) }).nullish(),
    payments: z.array(z.object({ mode: z.enum(['cash', 'upi', 'card', 'credit']), amount: signed })).max(10).default([]), note: t.text(300).default(''), billedAt: t.date.optional(),
});
export const purchase = z.object({
    supplierId: t.idOrNull, invoiceNumber: t.text(60).default(''), note: t.text(300).default(''), purchasedAt: t.date.optional(), paid: t.money.default(0), complete: bool.default(false),
    items: z.array(z.object({ productId: t.id, variantId: t.id, quantity: weight, rate: t.money, gstRate: z.coerce.number().min(0).max(100).optional() })).min(1, 'Add at least one item').max(500),
});
export const posSettings = z.object({
    invoicePrefix: t.text(12), footerNote: t.text(200), paperWidth: z.enum(['58mm', '80mm', 'A4']), showGst: bool, roundToRupee: bool, heldBills: z.array(z.record(z.any())).max(50),
}).partial();
