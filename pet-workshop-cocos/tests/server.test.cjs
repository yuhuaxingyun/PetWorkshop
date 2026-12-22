'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { GameService } = require('../server/service.cjs');
const { createApplication } = require('../server/app.cjs');
test('account, authoritative economy and durable cloud-save contract', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'little-paw-test-')),
    filename = path.join(dir, 'game.sqlite');
  let now = Date.parse('2026-12-16T08:00:00Z'),
    service = new GameService({ filename, now: () => now });
  const origin = 'http://127.0.0.1:8765',
    root = path.resolve(__dirname, '..');
  let app = createApplication({ service, origin, staticRoot: root });
  let aliceCookie,
    bobCookie,
    alice2,
    aliceId,
    rev = 0;
  const request = async (method, url, data, cookie, overrides = {}) => {
    const res = await app({
      method,
      url,
      headers: {
        origin,
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {}),
        ...overrides,
      },
      body: data === undefined ? '' : JSON.stringify(data),
      ip: 'test-fixture',
    });
    let json;
    try {
      json = JSON.parse(res.body);
    } catch (e) {}
    return { ...res, json };
  };
  const command = (
    type,
    payload = {},
    expectedRevision = rev,
    requestId = randomUUID(),
  ) => ({ type, payload, expectedRevision, requestId });
  try {
    await t.test(
      'registration, cookie flags, unique account, password hash and account isolation',
      async () => {
        const a = await request('POST', '/api/auth/register', {
          username: 'alice_test',
          password: 'fixture-password-123',
        });
        assert.equal(a.status, 201);
        assert.match(a.headers['Set-Cookie'], /HttpOnly/);
        assert.match(a.headers['Set-Cookie'], /SameSite=Strict/);
        assert(!JSON.stringify(a.json).includes('token'));
        aliceCookie = a.headers['Set-Cookie'].split(';')[0];
        aliceId = a.json.user.id;
        assert.equal(a.json.state.coins, 280);
        const stored = service.db
          .prepare('SELECT password FROM users WHERE id=?')
          .get(aliceId).password;
        assert(!stored.includes('fixture-password'));
        assert.equal(JSON.parse(stored).N, 131072);
        const b = await request('POST', '/api/auth/register', {
          username: 'bob_test',
          password: 'fixture-password-456',
        });
        assert.equal(b.status, 201);
        bobCookie = b.headers['Set-Cookie'].split(';')[0];
        assert.notEqual(a.json.user.id, b.json.user.id);
        assert.equal(
          (
            await request('POST', '/api/auth/register', {
              username: 'ALICE_TEST',
              password: 'fixture-password-123',
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await request('POST', '/api/auth/login', {
              username: 'alice_test',
              password: 'wrong-password-123',
            })
          ).status,
          401,
        );
        assert.equal((await request('GET', '/api/save')).status, 401);
      },
    );
    await t.test(
      'origin, JSON/body limits, private static files and opaque errors',
      async () => {
        assert.equal(
          (
            await request(
              'POST',
              '/api/auth/login',
              { username: 'alice_test', password: 'fixture-password-123' },
              null,
              { origin: 'https://attacker.invalid' },
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await request('POST', '/api/auth/login', {}, null, {
              'content-type': 'text/plain',
            })
          ).status,
          415,
        );
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              { data: 'x'.repeat(9000) },
              aliceCookie,
            )
          ).status,
          413,
        );
        for (const url of [
          '/server/service.cjs',
          '/.local-data/game.sqlite',
          '/package.json',
          '/tests/server.test.cjs',
          '/prototypes/../../server/service.cjs',
        ])
          assert.equal((await request('GET', url)).status, 404);
        const rootPage = await request('GET', '/');
        assert.equal(rootPage.status, 308);
        assert.equal(rootPage.headers.Location, '/play/');
        assert.equal(
          (await request('GET', '/index.html')).headers.Location,
          '/play/',
        );
        assert.equal(rootPage.headers['X-Content-Type-Options'], 'nosniff');
      },
    );
    await t.test(
      'server decides resources; no arbitrary save upload, foreign owner or clock input',
      async () => {
        assert.equal(
          (await request('POST', '/api/save', { coins: 999999 }, aliceCookie))
            .status,
          404,
        );
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              { ...command('pet.rename', { name: '小麦' }), userId: 'bob' },
              aliceCookie,
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              command('production.start', { startedAt: 1 }),
              aliceCookie,
            )
          ).status,
          400,
        );
        const r = await request(
          'POST',
          '/api/commands',
          command('pet.rename', { name: '小麦' }),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(r.json.state.name, '小麦');
        assert.equal(
          (
            await request(
              'GET',
              '/api/save?userId=' + aliceId,
              undefined,
              bobCookie,
            )
          ).json.state.name,
          '麦麦',
        );
      },
    );
    await t.test(
      'server-time production, early claim rejection, idempotent retry and order delivery',
      async () => {
        let r = await request(
          'POST',
          '/api/commands',
          command('production.start'),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(r.json.state.workStart, now);
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              command('production.collect'),
              aliceCookie,
            )
          ).json.error.code,
          'NOT_READY',
        );
        now += 45000;
        const op = command('production.collect');
        r = await request('POST', '/api/commands', op, aliceCookie);
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(r.json.state.bread, 3);
        assert.equal(
          r.json.state.coins,
          295,
          'only limited task bonus, no duplicate sales income',
        );
        const again = await request('POST', '/api/commands', op, aliceCookie);
        assert.equal(again.status, 200);
        assert.equal(again.json.replayed, true);
        assert.equal(again.json.state.bread, 3);
        assert.equal(again.json.revision, rev);
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              { ...op, type: 'production.start' },
              aliceCookie,
            )
          ).json.error.code,
          'REQUEST_REUSED',
        );
        r = await request(
          'POST',
          '/api/commands',
          command('order.deliver', { orderId: 'order-0' }),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(r.json.state.bread, 0);
        assert.equal(r.json.state.coins, 330);
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              command('order.deliver', { orderId: 'order-0' }),
              aliceCookie,
            )
          ).json.error.code,
          'ORDER_CHANGED',
        );
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              command('order.deliver', { orderId: 'order-1' }),
              aliceCookie,
            )
          ).json.error.code,
          'INSUFFICIENT_BREAD',
        );
      },
    );
    await t.test(
      'multi-device revision conflicts and concurrent writes never overwrite each other',
      async () => {
        const login = await request('POST', '/api/auth/login', {
          username: 'alice_test',
          password: 'fixture-password-123',
        });
        assert.equal(login.status, 200);
        alice2 = login.headers['Set-Cookie'].split(';')[0];
        assert.equal(login.json.revision, rev);
        assert.equal(login.json.state.name, '小麦');
        const base = rev;
        const responses = await Promise.all([
          request(
            'POST',
            '/api/commands',
            command('pet.interact', { kind: 'feed' }, base),
            aliceCookie,
          ),
          request(
            'POST',
            '/api/commands',
            command('pet.interact', { kind: 'play' }, base),
            alice2,
          ),
        ]);
        assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
        assert(
          responses.find((r) => r.status === 409).json.error.code ===
            'REVISION_CONFLICT',
        );
        rev = responses.find((r) => r.status === 200).json.revision;
        assert.equal(
          (await request('GET', '/api/save', undefined, alice2)).json.revision,
          rev,
        );
      },
    );
    await t.test(
      'appearance ownership, fixed server price and restore; export excludes credentials',
      async () => {
        let r = await request(
          'POST',
          '/api/commands',
          command('decor.apply', { itemId: 'roof_blue', equip: true }),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        const coins = r.json.state.coins;
        assert(r.json.state.placed.includes('roof_blue'));
        r = await request(
          'POST',
          '/api/commands',
          command('decor.apply', { itemId: 'roof_blue', equip: false }),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(r.json.state.coins, coins);
        assert(!r.json.state.placed.includes('roof_blue'));
        assert.equal(
          (
            await request(
              'POST',
              '/api/commands',
              command('decor.apply', { itemId: 'sofa', equip: true, price: 0 }),
              aliceCookie,
            )
          ).status,
          400,
        );
        const exported = await request(
          'GET',
          '/api/save/export',
          undefined,
          aliceCookie,
        );
        assert.equal(exported.status, 200);
        assert.equal(exported.json.state.name, '小麦');
        assert(!String(exported.body).includes('password'));
        assert(!String(exported.body).includes('token'));
        assert(!String(exported.body).includes('salt'));
      },
    );
    await t.test(
      'database restart restores users, sessions and save revisions',
      async () => {
        service.close();
        service = new GameService({ filename, now: () => now });
        app = createApplication({ service, origin, staticRoot: root });
        const r = await request('GET', '/api/session', undefined, aliceCookie);
        assert.equal(r.status, 200);
        assert.equal(r.json.user.id, aliceId);
        assert.equal(r.json.revision, rev);
        assert(r.json.state.owned.includes('roof_blue'));
      },
    );
    await t.test(
      'offline cap and daily rewards use server time and Shanghai day',
      async () => {
        let r = await request(
          'POST',
          '/api/commands',
          command('production.start'),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        now += 10 * 3600000;
        r = await request(
          'POST',
          '/api/commands',
          command('production.collect'),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(r.json.effects.bread, 640 * 3);
        const before = r.json.state.coins;
        r = await request(
          'POST',
          '/api/commands',
          command('pet.interact', { kind: 'feed' }),
          aliceCookie,
        );
        assert.equal(r.status, 200);
        rev = r.json.revision;
        assert.equal(
          r.json.state.coins,
          before + 15,
          'new Shanghai date resets task once',
        );
      },
    );
    await t.test(
      'rate limit and Secure cookie production configuration',
      async () => {
        service.limit('fixture-limit', 2);
        service.limit('fixture-limit', 2);
        assert.throws(
          () => service.limit('fixture-limit', 2),
          (e) => e.status === 429,
        );
        const secureApp = createApplication({
          service,
          origin: 'https://game.example',
          staticRoot: root,
          secure: true,
        });
        const r = await secureApp({
          method: 'POST',
          url: '/api/auth/login',
          ip: 'secure-fixture',
          headers: {
            origin: 'https://game.example',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            username: 'bob_test',
            password: 'fixture-password-456',
          }),
        });
        assert.equal(r.status, 200);
        assert.match(r.headers['Set-Cookie'], /; Secure/);
        assert(r.headers['Strict-Transport-Security']);
      },
    );
    await t.test(
      'password rotation revokes other devices, logout and deletion remove access',
      async () => {
        let r = await request(
          'POST',
          '/api/auth/password',
          {
            currentPassword: 'fixture-password-123',
            newPassword: 'new-fixture-password-789',
          },
          aliceCookie,
        );
        assert.equal(r.status, 200);
        const fresh = r.headers['Set-Cookie'].split(';')[0];
        assert.equal(
          (await request('GET', '/api/save', undefined, aliceCookie)).status,
          401,
        );
        assert.equal(
          (await request('GET', '/api/save', undefined, alice2)).status,
          401,
        );
        assert.equal(
          (await request('GET', '/api/save', undefined, fresh)).status,
          200,
        );
        assert.equal(
          (
            await request(
              'POST',
              '/api/auth/delete',
              { password: 'new-fixture-password-789', confirmation: 'no' },
              fresh,
            )
          ).status,
          400,
        );
        r = await request(
          'POST',
          '/api/auth/delete',
          { password: 'new-fixture-password-789', confirmation: 'DELETE' },
          fresh,
        );
        assert.equal(r.status, 200);
        assert.equal(
          (await request('GET', '/api/save', undefined, fresh)).status,
          401,
        );
        assert.equal(
          service.db
            .prepare('SELECT count(*) AS n FROM games WHERE user_id=?')
            .get(aliceId).n,
          0,
        );
        assert.equal(
          service.db
            .prepare('SELECT count(*) AS n FROM commands WHERE user_id=?')
            .get(aliceId).n,
          0,
        );
        const logout = await request('POST', '/api/auth/logout', {}, bobCookie);
        assert.equal(logout.status, 200);
        assert.equal(
          (await request('GET', '/api/save', undefined, bobCookie)).status,
          401,
        );
      },
    );
    await t.test(
      'absolute session expiry survives server restart',
      async () => {
        const r = await request('POST', '/api/auth/login', {
          username: 'bob_test',
          password: 'fixture-password-456',
        });
        assert.equal(r.status, 200);
        now += 8 * 86400000;
        assert.equal(
          (
            await request(
              'GET',
              '/api/session',
              undefined,
              r.headers['Set-Cookie'].split(';')[0],
            )
          ).status,
          401,
        );
      },
    );
  } finally {
    service.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
