import { GrocerySettings } from '../models/settings.model.js';

export async function getSettings() {
    const found = await GrocerySettings.findOne({ key: 'grocery' }).lean();
    if (found) return found;
    try {
        return (await GrocerySettings.create({ key: 'grocery' })).toObject();
    } catch (err) {
        if (err?.code !== 11000) throw err; // another request created it first
        return GrocerySettings.findOne({ key: 'grocery' }).lean();
    }
}

export async function updateSettings(changes) {
    await getSettings();
    return GrocerySettings.findOneAndUpdate({ key: 'grocery' }, { $set: changes }, { new: true, runValidators: true }).lean();
}

export const publicSettings = (s) => ({
    isEnabled: s.isEnabled,
    etaLabel: s.etaLabel,
    codEnabled: s.codEnabled,
    onlineEnabled: s.onlineEnabled,
    walletEnabled: s.walletEnabled,
    minOrderValue: s.minOrderValue,
    maxCodOrder: s.maxCodOrder,
    freeDeliveryAbove: s.freeDeliveryAbove,
    returnsEnabled: s.returnsEnabled,
    returnWindowHours: s.returnWindowHours,
});
