/**
 * The home page (banners, tiles, gourmet list, settings) is changed by the admin only. These addresses used to
 * accept anybody, even without a login. Needs no database.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ||= 'home-page-admin-test';

let server, base, routes, signAccessToken;
const PUBLIC = /\/public$/;

before(async () => {
    ({ signAccessToken } = await import('../src/core/auth/token.util.js'));
    const { default: landingRoutes } = await import('../src/modules/food/landing/routes/landing.routes.js');
    routes = landingRoutes.stack
        .filter((layer) => /^\/(hero-banners|explore-icons|landing\/settings)/.test(layer.route?.path || ''))
        .flatMap(({ route }) => Object.keys(route.methods).map((method) => ({ method: method.toUpperCase(), path: route.path, handlers: route.stack.length })));
    server = express().use(express.json()).use(landingRoutes).listen(0, '127.0.0.1');
    await new Promise((resolve) => { server.once('listening', resolve); });
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

const ask = ({ method, path }, token, body = {}) => fetch(base + path.replace(/:\w+/g, '000000000000000000000000'), {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: ['GET', 'DELETE'].includes(method) ? undefined : JSON.stringify(body),
}).then((res) => res.status);

test('nobody but the admin can list or change what is on the home page', async () => {
    const locked = routes.filter(({ path }) => !PUBLIC.test(path));
    assert.ok(locked.some(({ method }) => method === 'PATCH') && locked.some(({ method }) => method === 'DELETE'));
    const partner = signAccessToken({ userId: '000000000000000000000001', role: 'RESTAURANT' });
    for (const route of locked) {
        assert.equal(await ask(route), 401, `${route.method} ${route.path} without a login`);
        assert.equal(await ask(route, partner), 403, `${route.method} ${route.path} as a restaurant`);
    }
});

test('the switch and the arrows of the admin panel work for the home page banners', async (t) => {
    const { FoodHeroBanner } = await import('../src/modules/food/landing/models/heroBanner.model.js');
    const saved = [];
    t.mock.method(FoodHeroBanner, 'findById', () => ({ select: () => ({ lean: async () => ({ isActive: true }) }) }));
    t.mock.method(FoodHeroBanner, 'findByIdAndUpdate', (_id, change) => {
        saved.push(change);
        return { lean: async () => change };
    });
    const admin = signAccessToken({ userId: '000000000000000000000002', role: 'ADMIN' });
    assert.equal(await ask({ method: 'PATCH', path: '/hero-banners/:id/status' }, admin), 200);
    assert.equal(await ask({ method: 'PATCH', path: '/hero-banners/:id/order' }, admin, { order: 2 }), 200);
    assert.equal(await ask({ method: 'PATCH', path: '/hero-banners/:id/order' }, admin, { order: 'x' }), 400);
    assert.deepEqual(saved, [{ isActive: false }, { sortOrder: 2 }]);
});

test('customers still see the home page without a login', () => {
    const open = routes.filter(({ path }) => PUBLIC.test(path));
    assert.ok(open.length >= 6);
    for (const route of open) assert.equal(route.handlers, 1, `${route.path} has no check in front of it`);
});
