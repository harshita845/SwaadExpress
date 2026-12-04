import * as diningService from '../services/dining.service.js';
import { resolveRequestZoneId } from '../../../../services/zoneScope.service.js';

export async function getPublicDiningCategories(req, res, next) {
    try {
        const categories = await diningService.listDiningCategoriesPublic();
        res.status(200).json({ success: true, message: 'Dining categories fetched successfully', data: categories });
    } catch (error) {
        next(error);
    }
}

export async function getPublicDiningRestaurants(req, res, next) {
    try {
        // Dining restaurants of the customer's zone only; out of service = none.
        const zoneId = await resolveRequestZoneId(req);
        const restaurants = zoneId
            ? await diningService.listDiningRestaurantsPublic({ ...(req.query || {}), zoneId })
            : [];
        res.status(200).json({ success: true, message: 'Dining restaurants fetched successfully', data: restaurants });
    } catch (error) {
        next(error);
    }
}

export async function getPublicRestaurantOccupiedSeats(req, res, next) {
    try {
        const { restaurantId } = req.params;
        const occupiedSeats = await diningService.getRestaurantOccupiedSeats(restaurantId);
        res.status(200).json({ success: true, message: 'Occupied seats fetched successfully', data: { occupiedSeats } });
    } catch (error) {
        next(error);
    }
}
