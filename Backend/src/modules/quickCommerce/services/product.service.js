import { GroceryBrand, GroceryCategory, GroceryProduct, GroceryStockMovement } from '../models/catalog.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { gtMoney } from '../../../utils/money.js';
import { ConflictError, idList, listPage, must, oid, searchRegex } from '../utils/http.js';
import { ensureBrand, freeSlug } from './catalog.service.js';
import { notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';

/** Works out the category chain from the deepest level, so the three ids always agree. */
async function readCategories({ categoryId, subcategoryId }) {
    const category = await GroceryCategory.findOne({ _id: categoryId, type: 'category' }).lean();
    if (!category) throw new ValidationError('Choose a category');
    if (subcategoryId && !(await GroceryCategory.exists({ _id: subcategoryId, type: 'subcategory', parentId: category._id }))) {
        throw new ValidationError('The subcategory does not belong to this category');
    }
    return { headerId: category.parentId, categoryId: category._id, subcategoryId: subcategoryId || null };
}

function checkVariants(variants) {
    for (const variant of variants) {
        if (!(variant.price > 0)) throw new ValidationError('The selling price must be more than 0');
        if (gtMoney(variant.price, variant.mrp)) throw new ValidationError('The selling price cannot be more than the MRP');
    }
    const codes = variants.map((v) => v.barcode).filter(Boolean);
    if (new Set(codes).size !== codes.length) throw new ValidationError('Two options have the same barcode');
}

async function checkBarcodes(sellerId, variants, exceptId = null) {
    const codes = variants.map((v) => v.barcode).filter(Boolean);
    if (!codes.length) return;
    const clash = await GroceryProduct.findOne({ sellerId, isDeleted: false, 'variants.barcode': { $in: codes }, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select('name').lean();
    if (clash) throw new ConflictError(`${clash.name} already uses this barcode`);
}

/** A product added or edited by an admin needs no approval. */
export async function createProduct(sellerId, data, by, { byAdmin = false } = {}) {
    const settings = await getSettings();
    checkVariants(data.variants);
    await checkBarcodes(sellerId, data.variants);
    const approved = byAdmin || !settings.newProductNeedsApproval;
    const product = await GroceryProduct.create({
        ...data, ...(await readCategories(data)), sellerId, brand: await ensureBrand(data.brand, sellerId),
        slug: await freeSlug(GroceryProduct, data.name),
        approvalStatus: approved ? 'approved' : 'pending', approvedAt: approved ? new Date() : null,
    });
    const opening = product.variants.filter((v) => v.stock > 0);
    if (opening.length) {
        await GroceryStockMovement.insertMany(opening.map((v) => ({
            sellerId, productId: product._id, variantId: v._id, productName: product.name, change: v.stock, reason: 'manual', note: 'Opening stock',
            byId: by.id, byName: by.name,
        })));
    }
    if (!approved) notifyAdmins({ title: 'Product waiting for approval', body: product.name });
    return product.toObject();
}

/**
 * Edits everything except the stock of options that already exist: stock has its own endpoint, so
 * saving a form that was open for an hour cannot undo the sales made meanwhile.
 */
export async function updateProduct(sellerId, productId, data, { byAdmin = false } = {}) {
    const settings = await getSettings();
    if (data.variants) {
        checkVariants(data.variants);
        await checkBarcodes(sellerId, data.variants, productId);
    }
    const { variants, categoryId, subcategoryId, brand, ...rest } = data;
    for (let attempt = 0; ; attempt += 1) {
        const product = must(await GroceryProduct.findOne({ _id: productId, sellerId, isDeleted: false }), 'Product');
        product.set(rest);
        if (brand !== undefined) product.brand = await ensureBrand(brand, sellerId);
        if (categoryId !== undefined || subcategoryId !== undefined) {
            product.set(await readCategories({
                categoryId: categoryId ?? product.categoryId,
                subcategoryId: subcategoryId !== undefined ? subcategoryId : product.subcategoryId,
            }));
        }
        if (variants) {
            const keep = new Set(variants.filter((v) => v._id).map((v) => String(v._id)));
            for (const old of [...product.variants]) if (!keep.has(String(old._id))) product.variants.pull(old._id);
            for (const { _id, stock, ...fields } of variants) {
                const existing = _id && product.variants.id(_id);
                if (_id && !existing) throw new ValidationError('A product option was not found. Please reload the page');
                if (existing) existing.set(fields);
                else product.variants.push({ ...fields, stock: stock || 0 });
            }
        }
        // Switching a product on or off does not need a fresh approval; changing what it is does.
        const contentChanged = !byAdmin && product.modifiedPaths().some((path) => !['isActive'].includes(path));
        if (product.approvalStatus === 'rejected' && contentChanged) Object.assign(product, { approvalStatus: 'pending', approvalNote: '' });
        else if (settings.editedProductNeedsApproval && contentChanged && product.approvalStatus === 'approved') product.approvalStatus = 'pending';
        try {
            await product.save();
            return product.toObject();
        } catch (err) {
            if (err.name !== 'VersionError' || attempt >= 4) throw err; // a sale changed the stock: load and try again
        }
    }
}

export async function deleteProduct(filter) {
    const result = await GroceryProduct.updateOne({ ...filter, isDeleted: false }, { $set: { isDeleted: true, isActive: false } });
    must(result.matchedCount, 'Product');
    return { deleted: true };
}

export async function manageProducts(base, query) {
    const filter = { ...base, isDeleted: false };
    if (query.sellerId && !base.sellerId) filter.sellerId = oid(query.sellerId);
    if (query.ids) filter._id = { $in: idList(query.ids) };
    if (query.approvalStatus) filter.approvalStatus = String(query.approvalStatus);
    if (query.isActive) filter.isActive = query.isActive === 'true';
    for (const level of ['headerId', 'categoryId', 'subcategoryId']) if (query[level]) filter[level] = oid(query[level]);
    if (query.stock === 'out') filter.totalStock = { $lte: 0 };
    if (query.stock === 'low') {
        filter.$expr = {
            $anyElementTrue: { $map: { input: '$variants', as: 'v', in: { $and: [{ $gt: ['$$v.stock', 0] }, { $lte: ['$$v.stock', '$$v.lowStockAt'] }] } } },
        };
    }
    if (query.q) {
        const q = searchRegex(query.q);
        filter.$or = [{ name: q }, { brand: q }, { 'variants.sku': q }, { 'variants.barcode': String(query.q).trim() }];
    }
    return listPage(GroceryProduct, filter, query, {
        populate: [{ path: 'categoryId', select: 'name' }, { path: 'subcategoryId', select: 'name' }, ...(base.sellerId ? [] : [{ path: 'sellerId', select: 'shopName phone' }])],
    });
}

export const getProduct = async (filter) => must(await GroceryProduct.findOne({ ...filter, isDeleted: false }).lean(), 'Product');

export async function reviewProduct(productId, { status, note }) {
    const product = must(await GroceryProduct.findOneAndUpdate(
        { _id: productId, isDeleted: false },
        { $set: { approvalStatus: status, approvalNote: note || '', approvedAt: status === 'approved' ? new Date() : null } },
        { new: true },
    ).lean(), 'Product');
    await notify({
        ownerType: 'SELLER', ownerId: product.sellerId, type: 'grocery_product', title: status === 'approved' ? 'Product approved' : 'Product not approved',
        body: note ? `${product.name}: ${note}` : product.name,
    });
    return product;
}

export function stockMovements(sellerId, query) {
    const filter = { sellerId };
    if (query.productId) filter.productId = oid(query.productId);
    if (query.reason) filter.reason = String(query.reason);
    return listPage(GroceryStockMovement, filter, query, { size: 50 });
}

export const listBrands = (query) => listPage(GroceryBrand, {
    ...(query.q ? { name: searchRegex(query.q) } : {}), ...(query.ids ? { _id: { $in: idList(query.ids) } } : {}), ...(query.all === 'true' ? {} : { isActive: true }),
}, query, { sort: { name: 1 }, size: 50, max: 200 });
