/** Shops work on India time whatever the server's own clock zone is. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const istParts = (date) => {
    const shifted = new Date(date.getTime() + IST_OFFSET_MS);
    return { day: shifted.getUTCDay(), minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() };
};
const toMinutes = (hhmm) => {
    const [hours, minutes] = String(hhmm || '').split(':').map(Number);
    return (hours || 0) * 60 + (minutes || 0);
};

export function isSellerOpen(seller, now = new Date()) {
    if (!seller?.isOpen) return false;
    const { from, to } = seller.holiday || {};
    if (from && to && now >= new Date(from) && now <= new Date(to)) return false;
    if (!seller.useHours) return true;

    const { day, minutes } = istParts(now);
    const open = toMinutes(seller.hours?.open);
    const close = toMinutes(seller.hours?.close);
    const days = seller.hours?.days?.length ? seller.hours.days : [0, 1, 2, 3, 4, 5, 6];
    if (open === close) return days.includes(day); // open all day
    if (open < close) return days.includes(day) && minutes >= open && minutes < close;
    // Past midnight: the early hours belong to the day before.
    return (days.includes(day) && minutes >= open) || (days.includes((day + 6) % 7) && minutes < close);
}

export const startOfIstDay = (date = new Date()) =>
    new Date(Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS);

/** { from, to } from query strings; a plain date means that whole day in India. Default: last 30 days. */
export function dateRange(query = {}, defaultDays = 30) {
    const plain = /^\d{4}-\d{2}-\d{2}$/;
    const read = (value, endOfDay) => {
        if (!value) return null;
        const date = new Date(plain.test(value) ? `${value}T00:00:00+05:30` : value);
        if (Number.isNaN(date.getTime())) return null;
        return plain.test(value) && endOfDay ? new Date(date.getTime() + DAY_MS - 1) : date;
    };
    const to = read(query.to, true) || new Date();
    const from = read(query.from, false) || startOfIstDay(new Date(to.getTime() - (defaultDays - 1) * DAY_MS));
    return { from, to };
}
