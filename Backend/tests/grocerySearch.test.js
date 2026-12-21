import test from 'node:test';
import assert from 'node:assert/strict';
import { correctWords, searchWords, wordRegex } from '../src/modules/quickCommerce/utils/search.js';

test('search words: signs, fillers and plurals do not matter', () => {
    assert.deepEqual(searchWords('Cold Drinks & Juices'), ['cold', 'drink', 'juice']);
    assert.deepEqual(searchWords('tomatoes and berries'), ['tomato', 'berr']);
    assert.deepEqual(searchWords('lemongrass gas'), ['lemongrass', 'gas']);
    assert.deepEqual(searchWords(' && '), []);
    assert.deepEqual(searchWords('नमक'), ['नमक']);
});

test('short words match only at the start of a word', () => {
    assert.ok(wordRegex('oil').test('Masala, Salt & Oil'));
    assert.ok(!wordRegex('oil').test('Aluminium Foil'));
    assert.ok(wordRegex('milk').test('Buttermilk'));
    assert.doesNotThrow(() => wordRegex('a+(').test('x'));
});

test('small spelling mistakes are corrected, unknown words are not', () => {
    const texts = ['Fanta Orange', 'Sprite', 'Chocolates', 'Amul Lassi'];
    assert.deepEqual(correctWords(['fnta'], texts), ['fanta']);
    assert.deepEqual(correctWords(['srpite'], texts), ['sprite']);
    assert.deepEqual(correctWords(['amul', 'lasi'], texts), ['amul', 'lassi']);
    assert.deepEqual(correctWords(['choclate'], texts), ['chocolate']);
    assert.equal(correctWords(['television'], texts), null);
    assert.equal(correctWords(['lassi'], texts), null);
});
