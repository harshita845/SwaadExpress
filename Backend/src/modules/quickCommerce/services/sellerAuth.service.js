import ms from 'ms';
import { GrocerySeller, GrocerySellerStaff } from '../models/seller.model.js';
import { FoodRefreshToken } from '../../../core/refreshTokens/refreshToken.model.js';
import { signAccessToken, signRefreshToken } from '../../../core/auth/token.util.js';
import { createOrUpdateOtp, verifyOtp } from '../../../core/otp/otp.service.js';
import { AuthError, ForbiddenError, ValidationError } from '../../../core/auth/errors.js';
import { config } from '../../../config/env.js';
import { SELLER_ROLE, SELLER_STAFF_ROLE, STAFF_PERMISSIONS } from '../constants.js';
import { ConflictError } from '../utils/http.js';
import { notifyAdmins } from './notify.service.js';

/** Own key, so a seller code can never log someone in as a customer with the same number. */
const otpKey = (phone) => `seller:${phone}`;

export async function phoneInUse(phone) {
    const [seller, staff] = await Promise.all([GrocerySeller.exists({ phone }), GrocerySellerStaff.exists({ phone })]);
    return Boolean(seller || staff);
}

export async function requestOtp({ phone, purpose }) {
    const taken = await phoneInUse(phone);
    if (purpose === 'signup' && taken) throw new ConflictError('This number already has a seller account. Please log in');
    if (purpose === 'reset' && !taken) throw new ValidationError('No seller account uses this number');
    await createOrUpdateOtp(otpKey(phone));
    return { sent: true };
}

async function useOtp(phone, otp) {
    const result = await verifyOtp(otpKey(phone), String(otp));
    if (!result.valid) throw new ValidationError(result.reason === 'Invalid OTP' ? 'The code is wrong' : 'The code has expired. Ask for a new one');
}

const publicSeller = (doc) => {
    const { password, fcmTokens, fcmTokenMobile, pushDevices, payoutSeq, sessionsValidFrom, __v, ...seller } = doc.toObject ? doc.toObject() : doc;
    return seller;
};
export { publicSeller };

async function openSession(account, role, seller) {
    const payload = { userId: String(account._id), role };
    const refreshToken = signRefreshToken(payload);
    await FoodRefreshToken.updateOne(
        { token: refreshToken },
        { $set: { userId: account._id, expiresAt: new Date(Date.now() + ms(config.jwtRefreshExpiresIn || '365d')) } },
        { upsert: true },
    );
    return {
        accessToken: signAccessToken(payload),
        refreshToken,
        role,
        seller: publicSeller(seller),
        staff: role === SELLER_STAFF_ROLE ? { _id: account._id, name: account.name, roleName: account.roleName } : null,
        permissions: role === SELLER_ROLE ? STAFF_PERMISSIONS : account.permissions,
    };
}

export async function register({ otp, password, location, ...data }) {
    if (await phoneInUse(data.phone)) throw new ConflictError('This number already has a seller account. Please log in');
    await useOtp(data.phone, otp);
    const seller = await GrocerySeller.create({
        ...data, password, location: { type: 'Point', coordinates: [location.lng, location.lat] }, status: 'pending',
    });
    notifyAdmins({ title: 'New seller application', body: `${seller.shopName} wants to sell groceries.`, push: true });
    return openSession(seller, SELLER_ROLE, seller);
}

export async function login({ phone, password }) {
    const wrong = new AuthError('Wrong mobile number or password');
    const seller = await GrocerySeller.findOne({ phone }).select('+password');
    if (seller) {
        if (!(await seller.comparePassword(password))) throw wrong;
        if (!seller.isActive) throw new ForbiddenError('This account is switched off. Please contact SwaadExpress');
        await GrocerySeller.updateOne({ _id: seller._id }, { $set: { lastLoginAt: new Date() } });
        return openSession(seller, SELLER_ROLE, seller);
    }
    const staff = await GrocerySellerStaff.findOne({ phone }).select('+password');
    if (!staff || !(await staff.comparePassword(password))) throw wrong;
    const shop = await GrocerySeller.findById(staff.sellerId);
    if (!staff.isActive || !shop?.isActive) throw new ForbiddenError('This account is switched off. Please contact the shop owner');
    await GrocerySellerStaff.updateOne({ _id: staff._id }, { $set: { lastLoginAt: new Date() } });
    return openSession(staff, SELLER_STAFF_ROLE, shop);
}

/** Every device is signed out when the password changes. */
async function setPassword(account, password) {
    account.password = password;
    await account.save();
    await FoodRefreshToken.deleteMany({ userId: account._id });
}

export async function resetPassword({ phone, otp, password }) {
    const account = (await GrocerySeller.findOne({ phone })) || (await GrocerySellerStaff.findOne({ phone }));
    if (!account) throw new ValidationError('No seller account uses this number');
    await useOtp(phone, otp);
    await setPassword(account, password);
    return { changed: true };
}

export async function changePassword({ role, accountId }, { currentPassword, newPassword }) {
    const Model = role === SELLER_ROLE ? GrocerySeller : GrocerySellerStaff;
    const account = await Model.findById(accountId).select('+password');
    if (!account || !(await account.comparePassword(currentPassword))) throw new ValidationError('The current password is wrong');
    await setPassword(account, newPassword);
    const seller = role === SELLER_ROLE ? account : await GrocerySeller.findById(account.sellerId);
    return openSession(account, role, seller);
}

export const setStaffPassword = setPassword;

export async function logout(refreshToken) {
    if (refreshToken) await FoodRefreshToken.deleteOne({ token: String(refreshToken) });
    return { loggedOut: true };
}
