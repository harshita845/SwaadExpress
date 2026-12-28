/** Driving distances: asked once, in parallel blocks, and a list never waits for a slow Google. */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.GOOGLE_MAPS_API_KEY = 'test-key';
process.env.REDIS_ENABLED = 'false';
const { getDrivingDistances } = await import('../src/services/googleMaps.service.js');

const shops = (count, from = 0) =>
    Array.from({ length: count }, (_, i) => ({ id: `shop${from + i}`, lat: 22.7 + (from + i) / 1000, lng: 75.8 }));

/** Google's route matrix: every place is 1000 m + its number away. */
function fakeGoogle({ delay = 0 } = {}) {
    const calls = [];
    globalThis.fetch = async (_url, { body }) => {
        const asked = JSON.parse(body);
        calls.push({ at: Date.now(), count: asked.destinations.length });
        await new Promise((resolve) => setTimeout(resolve, delay));
        return {
            ok: true,
            json: async () => asked.destinations.map((_, destinationIndex) => ({
                originIndex: 0, destinationIndex, condition: 'ROUTE_EXISTS', distanceMeters: 1000 + destinationIndex, duration: '120s',
            })),
        };
    };
    return calls;
}

test('the same distances are asked only once', async () => {
    const calls = fakeGoogle();
    const first = await getDrivingDistances({ lat: 22.71, lng: 75.81 }, shops(3));
    const again = await getDrivingDistances({ lat: 22.71, lng: 75.81 }, shops(3));
    assert.equal(calls.length, 1);
    assert.equal(first.get('shop1').distanceValue, 1001);
    assert.deepEqual([...again], [...first]);
});

test('60 places are asked in blocks of 25 at the same time', async () => {
    const calls = fakeGoogle({ delay: 60 });
    const start = Date.now();
    const all = await getDrivingDistances({ lat: 22.72, lng: 75.82 }, shops(60));
    assert.deepEqual(calls.map((call) => call.count), [25, 25, 10]);
    assert.equal(all.size, 60);
    assert.ok(Date.now() - start < 150, 'the blocks were asked one after the other');
});

test('for a list, a few metres are the same place; for a price they are not', async () => {
    const calls = fakeGoogle();
    await getDrivingDistances({ lat: 22.730001, lng: 75.83 }, shops(1), { list: true });
    await getDrivingDistances({ lat: 22.730009, lng: 75.83 }, shops(1), { list: true });
    assert.equal(calls.length, 1);
    await getDrivingDistances({ lat: 22.730001, lng: 75.83 }, shops(1));
    await getDrivingDistances({ lat: 22.730009, lng: 75.83 }, shops(1));
    assert.equal(calls.length, 3);
});

test('a list does not wait for a slow Google, and has the distances the next time', async () => {
    fakeGoogle({ delay: 1900 });
    const start = Date.now();
    const early = await getDrivingDistances({ lat: 22.74, lng: 75.84 }, shops(2), { list: true });
    assert.equal(early.size, 0);
    assert.ok(Date.now() - start < 1800);
    await new Promise((resolve) => setTimeout(resolve, 700));
    assert.equal(early.size, 0, 'an answer already given must not change afterwards');
    const next = await getDrivingDistances({ lat: 22.74, lng: 75.84 }, shops(2), { list: true });
    assert.equal(next.size, 2);
});

test('a price waits for Google', async () => {
    fakeGoogle({ delay: 1700 });
    const found = await getDrivingDistances({ lat: 22.75, lng: 75.85 }, shops(1));
    assert.equal(found.size, 1);
});
