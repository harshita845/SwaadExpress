import { GroceryProduct, GroceryStockMovement } from '../models/catalog.model.js';
import { sessionOpts } from '../../../utils/dbTransaction.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { ConflictError, must } from '../utils/http.js';

/**
 * The only code that changes a stock number after a product is created. One atomic update, so two
 * buyers can never both get the last piece. `allowNegative` is for the shop counter, where the
 * goods are physically there even if the count says otherwise.
 */
export async function changeStock({ sellerId, productId, variantId, change, reason, referenceId = null, note = '', by = {}, allowNegative = false, label = '' }, session = null) {
    if (!change) return;
    const variant = { _id: variantId };
    if (change < 0 && !allowNegative) variant.stock = { $gte: -change };
    const product = await GroceryProduct.findOneAndUpdate(
        { _id: productId, sellerId, variants: { $elemMatch: variant } },
        { $inc: { 'variants.$.stock': change, totalStock: change, __v: 1 } },
        { projection: { name: 1 }, ...sessionOpts(session) },
    ).lean();
    if (!product) {
        // Giving stock back for a product option that no longer exists is not an error.
        if (change > 0) return;
        throw new ConflictError(`${label || 'An item'} just went out of stock`);
    }
    await GroceryStockMovement.create([{
        sellerId, productId, variantId, productName: product.name, change, reason, referenceId, note,
        byId: by.id || null, byName: by.name || '',
    }], sessionOpts(session));
}

/** Sets an exact count. Retries if a sale lands between reading and writing. */
export async function setStock({ sellerId, productId, variantId, stock, reason = 'manual', note = '', by = {} }) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const product = must(await GroceryProduct.findOne({ _id: productId, sellerId, isDeleted: false }).lean(), 'Product');
        const variant = product.variants.find((v) => String(v._id) === String(variantId));
        if (!variant) throw new ValidationError('This product option does not exist');
        const change = stock - variant.stock;
        if (!change) return { productId, variantId, stock };
        const result = await GroceryProduct.updateOne(
            { _id: productId, sellerId, variants: { $elemMatch: { _id: variantId, stock: variant.stock } } },
            { $set: { 'variants.$.stock': stock }, $inc: { totalStock: change, __v: 1 } },
        );
        if (result.modifiedCount) {
            await GroceryStockMovement.create({
                sellerId, productId, variantId, productName: product.name, change, reason, note,
                byId: by.id || null, byName: by.name || '',
            });
            return { productId, variantId, stock };
        }
    }
    throw new ConflictError('Stock is changing right now. Please try again');
}
