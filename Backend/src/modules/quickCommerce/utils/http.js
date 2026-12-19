import mongoose from 'mongoose';
import { z } from 'zod';
import { sendResponse } from '../../../utils/response.js';
import { ValidationError, NotFoundError } from '../../../core/auth/errors.js';

export class ConflictError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ConflictError';
        this.statusCode = 409;
    }
}

/** Turns database errors into messages a person can act on; anything else passes through. */
function translate(err) {
    if (err?.statusCode) return err;
    if (err?.code === 11000) {
        const field = Object.keys(err.keyPattern || {}).filter((k) => k !== 'sellerId' && k !== 'kind').pop() || 'value';
        return new ConflictError(`This ${field} is already in use`);
    }
    if (err?.name === 'InsufficientBalanceError') return new ValidationError('Not enough money in the wallet');
    if (err instanceof mongoose.Error.VersionError) return new ConflictError('This was changed by someone else. Please try again');
    if (err instanceof mongoose.Error.ValidationError) return new ValidationError(Object.values(err.errors)[0]?.message || 'Invalid data');
    if (err instanceof mongoose.Error.CastError) return new ValidationError(`Invalid ${err.path}`);
    return err;
}

/** Route handler: return the data, or throw. */
export const h = (fn, { status = 200, message = 'OK' } = {}) => async (req, res, next) => {
    try {
        const data = await fn(req, res);
        return sendResponse(res, status, message, data ?? null);
    } catch (err) {
        return next(translate(err));
    }
};
export const created = (fn, message = 'Created') => h(fn, { status: 201, message });

/** Same error translation for middleware. */
export const mw = (fn) => async (req, res, next) => {
    try {
        await fn(req, res);
        return next();
    } catch (err) {
        return next(translate(err));
    }
};

export function parse(schema, value) {
    const result = schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const issue = result.error.issues[0];
    const path = issue.path.join('.');
    throw new ValidationError(path ? `${path}: ${issue.message}` : issue.message);
}

export const isId = (value) => /^[a-f\d]{24}$/i.test(String(value ?? ''));
export const oid = (value) => {
    if (value instanceof mongoose.Types.ObjectId) return value;
    if (!isId(value)) throw new ValidationError('Invalid id');
    return new mongoose.Types.ObjectId(String(value));
};

/** "id1,id2" from a query string. */
export const idList = (text) => String(text).split(',').filter(isId).slice(0, 100).map(oid);

/** Throws 404 when a lookup came back empty. */
export const must = (doc, what = 'Record') => {
    if (!doc) throw new NotFoundError(`${what} not found`);
    return doc;
};

export const paging = (query = {}, { max = 100, size = 20 } = {}) => {
    const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
    const limit = Math.min(max, Math.max(1, Math.trunc(Number(query.limit)) || size));
    return { page, limit, skip: (page - 1) * limit };
};

export async function listPage(Model, filter, query, { sort = { createdAt: -1 }, select, populate, max, size } = {}) {
    const { page, limit, skip } = paging(query, { max, size });
    let cursor = Model.find(filter).sort({ ...sort, _id: -1 }).skip(skip).limit(limit);
    if (select) cursor = cursor.select(select);
    if (populate) cursor = cursor.populate(populate);
    const [items, total] = await Promise.all([cursor.lean(), Model.countDocuments(filter)]);
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const searchRegex = (text) => new RegExp(escapeRegex(String(text).trim().slice(0, 80)), 'i');

export const slugify = (text) =>
    String(text || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';

/** Field types shared by the request schemas. */
export const t = {
    id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id'),
    idOrNull: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id').nullish().or(z.literal('')).transform((v) => v || null),
    text: (max = 200) => z.string().trim().max(max),
    name: (max = 120) => z.string().trim().min(1, 'is required').max(max),
    money: z.coerce.number().finite().min(0).max(10_000_000),
    phone: z.coerce.string().transform((v) => v.replace(/\D/g, '').slice(-10)).refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number'),
    url: z.string().trim().max(2000).refine((v) => !v || /^(https?:\/\/|\/)/i.test(v), 'Invalid link'),
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    date: z.coerce.date(),
};
