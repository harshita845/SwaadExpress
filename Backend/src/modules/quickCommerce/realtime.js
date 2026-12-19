import { GrocerySellerStaff } from './models/seller.model.js';
import { SELLER_ROLE, SELLER_STAFF_ROLE } from './constants.js';

/** Puts a seller's (or their staff's) socket in the shop's room, so new orders ring at once. */
export async function joinSellerRoom(socket, roomName) {
    const { userId, role } = socket.user || {};
    if (role === SELLER_ROLE) socket.join(roomName(userId));
    if (role === SELLER_STAFF_ROLE) {
        const staff = await GrocerySellerStaff.findOne({ _id: userId, isActive: true }).select('sellerId').lean();
        if (staff) socket.join(roomName(staff.sellerId));
    }
}
