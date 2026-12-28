import mongoose from 'mongoose';
import {
    listHeroBanners,
    createHeroBannersFromFiles,
    deleteHeroBanner,
    updateHeroBannerOrder,
    toggleHeroBannerStatus,
    linkRestaurantsToBanner
} from '../services/heroBanner.service.js';
import { FoodHeroBanner } from '../models/heroBanner.model.js';
import { sendResponse, sendError } from '../../../../utils/response.js';
import { ValidationError } from '../../../../core/auth/errors.js';

export const listHeroBannersController = async (req, res, next) => {
    try {
        const filter = {};
        // An explicit ?zoneId (incl. "all" from the admin list) wins over the X-Zone-Id header,
        // which the zone middleware copies into req.query only when no query value was sent.
        const zoneId = req.query.zoneId || req.zoneId;
        if (zoneId && zoneId !== 'all') {
            if (zoneId === 'global') {
                filter.$or = [{ zoneId: null }, { zoneId: { $exists: false } }];
            } else if (mongoose.Types.ObjectId.isValid(zoneId)) {
                filter.zoneId = new mongoose.Types.ObjectId(zoneId);
            }
        }
        const data = await listHeroBanners(filter);
        // Wrap in { banners } to match LandingPageManagement.jsx expectations
        return sendResponse(res, 200, 'Hero banners fetched successfully', { banners: data });
    } catch (error) {
        next(error);
    }
};

export const uploadHeroBannersController = async (req, res, next) => {
    try {
        if (!req.files || !req.files.length) {
            throw new ValidationError('No files uploaded');
        }

        let resolvedZoneId = null;
        const rawZoneId = (req.body.zoneId && req.body.zoneId !== "null" && req.body.zoneId !== "undefined" && req.body.zoneId !== "global")
            ? req.body.zoneId
            : (req.zoneId || null);
        resolvedZoneId = (rawZoneId && mongoose.Types.ObjectId.isValid(rawZoneId))
            ? new mongoose.Types.ObjectId(rawZoneId)
            : null;

        const meta = {
            title: req.body.title,
            ctaText: req.body.ctaText,
            ctaLink: req.body.ctaLink,
            zoneId: resolvedZoneId
        };

        const results = await createHeroBannersFromFiles(req.files, meta);
        const banners = (results || []).filter(r => r.success && r.banner).map(r => r.banner);
        const errors = (results || []).filter(r => !r.success).map(r => r.error);
        return sendResponse(res, 201, 'Hero banners uploaded', { banners, results, errors });
    } catch (error) {
        next(error);
    }
};

export const deleteHeroBannerController = async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            throw new ValidationError('Banner id is required');
        }


        const result = await deleteHeroBanner(id);
        return sendResponse(res, 200, result.deleted ? 'Hero banner deleted' : 'Hero banner not found', result);
    } catch (error) {
        next(error);
    }
};

export const updateHeroBannerOrderController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const sortOrder = Number(req.body.order ?? req.body.sortOrder);
        if (!id || Number.isNaN(sortOrder)) {
            throw new ValidationError('id and numeric order are required');
        }


        const updated = await updateHeroBannerOrder(id, sortOrder);
        return sendResponse(res, 200, 'Hero banner order updated', updated);
    } catch (error) {
        next(error);
    }
};

export const toggleHeroBannerStatusController = async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            throw new ValidationError('Banner id is required');
        }

        const banner = await FoodHeroBanner.findById(id).select('isActive').lean();
        if (!banner) {
            throw new ValidationError('Hero banner not found');
        }
        const updated = await toggleHeroBannerStatus(id, !banner.isActive);
        return sendResponse(res, 200, 'Hero banner status updated', updated);
    } catch (error) {
        next(error);
    }
};

export const linkRestaurantsToBannerController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { restaurantIds } = req.body;
        if (!id || !Array.isArray(restaurantIds)) {
            throw new ValidationError('id and restaurantIds array are required');
        }


        const updated = await linkRestaurantsToBanner(id, restaurantIds);
        return sendResponse(res, 200, 'Restaurants linked to banner successfully', updated);
    } catch (error) {
        next(error);
    }
};


