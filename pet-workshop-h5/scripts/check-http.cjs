'use strict';
const assert = require('node:assert/strict'),
  { randomBytes, randomUUID } = require('node:crypto');
(async () => {
  const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8767';
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname))
    throw Error(
      'This disposable HTTP smoke test only runs against loopback hosts',
    );
  const username = 'http_' + randomBytes(5).toString('hex'),
    password = randomBytes(24).toString('base64url');
  let cookie,
    created = false;
  async function req(url, method = 'GET', body) {
    const r = await fetch(origin + url, {
      method,
      headers: {
        'content-type': 'application/json',
        origin,
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await r.json();
    return { status: r.status, data };
  }
  try {
    assert.equal((await req('/healthz')).status, 200);
    assert.equal((await req('/api/save')).status, 401);
    let r = await req('/api/auth/register', 'POST', { username, password });
    assert.equal(r.status, 201);
    created = true;
    const id = r.data.user.id;
    let rev = r.data.revision;
    for (const kind of ['jump', 'sit', 'bath', 'drink']) {
      r = await req('/api/commands', 'POST', {
        requestId: randomUUID(),
        expectedRevision: rev,
        type: 'pet.interact',
        payload: { kind },
      });
      assert.equal(r.status, 200);
      rev = r.data.revision;
      assert.equal(r.data.state.careCounts[kind], 1);
      assert.equal(r.data.state.coins, 280);
    }
    const op = {
      requestId: randomUUID(),
      expectedRevision: rev,
      type: 'decor.apply',
      payload: { itemId: 'roof_blue', equip: true },
    };
    r = await req('/api/commands', 'POST', op);
    assert.equal(r.status, 200);
    assert.equal(r.data.state.coins, 160);
    rev = r.data.revision;
    r = await req('/api/commands', 'POST', op);
    assert.equal(r.data.replayed, true);
    assert.equal(r.data.state.coins, 160);
    await req('/api/auth/logout', 'POST', {});
    assert.equal((await req('/api/save')).status, 401);
    r = await req('/api/auth/login', 'POST', { username, password });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.id, id);
    assert.equal(r.data.revision, rev);
    assert(r.data.state.placed.includes('roof_blue'));
    console.log(
      'PASS: real HTTP health, registration, session Cookie, new care actions, server purchase, idempotent retry, logout and login restoring the same save.',
    );
  } finally {
    if (created) {
      const login = await req('/api/auth/login', 'POST', {
        username,
        password,
      });
      if (login.status === 200) {
        const removed = await req('/api/auth/delete', 'POST', {
          password,
          confirmation: 'DELETE',
        });
        assert.equal(removed.status, 200);
        console.log('Disposable HTTP fixture account removed.');
      }
    }
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
