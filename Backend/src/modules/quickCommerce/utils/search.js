import { escapeRegex } from './http.js';

const FILLERS = new Set(['and', 'of', 'the', 'for', 'with']);

/** "Besan & Flours" -> ["besan", "flour"]: no signs, no fillers, no plurals. */
export function searchWords(text) {
    const all = String(text || '').slice(0, 80).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    const useful = all.filter((w) => w.length > 1 && !FILLERS.has(w));
    return (useful.length ? useful : all).slice(0, 6).map(singular);
}

function singular(word) {
    if (word.length < 4 || !word.endsWith('s') || word.endsWith('ss')) return word;
    if (word.length > 5 && word.endsWith('ies')) return word.slice(0, -3); // berries -> berr(y)
    if (/(ch|sh|x|s|z|o)es$/.test(word)) return word.slice(0, -2); // boxes, tomatoes
    return word.slice(0, -1);
}

/** Short words only match at the start of a word, so "oil" does not find "foil". */
export const wordRegex = (word) => new RegExp((word.length < 4 ? '(^|[^a-z0-9])' : '') + escapeRegex(word), 'i');

/** Letters to add, drop, change or swap to get from one word to the other. */
function distance(a, b) {
    const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
    for (let i = 1; i <= a.length; i += 1) {
        rows[i] = [i];
        for (let j = 1; j <= b.length; j += 1) {
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
        }
    }
    return rows[a.length][b.length];
}

/** Replaces misspelt words with the nearest known one. Null when there is nothing to correct. */
export function correctWords(words, texts) {
    const known = new Set(texts.flatMap((text) => searchWords(text)));
    let changed = false;
    const fixed = words.map((word) => {
        if (word.length < 4 || [...known].some((k) => k.includes(word))) return word;
        let best = null;
        for (const k of known) {
            if (k.length < 3 || Math.abs(k.length - word.length) > 2) continue;
            const d = distance(word, k);
            const allowed = word.length > 5 && k[0] === word[0] ? 2 : 1;
            if (d <= allowed && (!best || d < best.d)) best = { k, d };
        }
        if (best) changed = true;
        return best ? best.k : word;
    });
    return changed ? fixed : null;
}
