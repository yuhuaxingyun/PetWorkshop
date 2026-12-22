'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { GameService } = require('../server/service.cjs');
const { createApplication } = require('../server/app.cjs');
class El {
  constructor() {
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.value = '';
    this.classList = { add() {}, remove() {}, toggle() {} };
  }
  set innerHTML(s) {
    this.html = s;
  }
  querySelector(k) {
    return (this[k] ??= new El());
  }
  append(...a) {
    this.children.push(...a);
  }
  replaceChildren(...a) {
    this.children = a;
  }
  setAttribute() {}
  getBoundingClientRect() {
    return {};
  }
  remove() {}
  focus() {}
  select() {}
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  addEventListener() {}
  click() {
    this.onclick?.();
  }
}
async function settle(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail('client did not settle');
}
test('cloud client uses authenticated snapshots, recovers unknown results and keeps local demo isolated', async () => {
  let now = Date.parse('2026-12-16T09:00:00Z');
  const service = new GameService({ now: () => now });
  try {
    const auth = await service.register(
      'client_fixture',
      'test-password-123',
      'client-fixture',
    );
    let cookie = 'lp_session=' + auth.token;
    const app = createApplication({
      service,
      origin: 'http://127.0.0.1:8767',
      staticRoot: path.resolve(__dirname, '..'),
    });
    const nodes = new Map(),
      store = new Map(),
      q = (s) => {
        if (!nodes.has(s)) nodes.set(s, new El());
        return nodes.get(s);
      };
    let loseNext = false;
    const fetch = async (url, options = {}) => {
      const result = await app({
        method: options.method || 'GET',
        url,
        headers: {
          origin: 'http://127.0.0.1:8767',
          'content-type': 'application/json',
          cookie,
        },
        ip: 'client-fixture',
        body: options.body || '',
      });
      if (result.headers['Set-Cookie'])
        cookie = result.headers['Set-Cookie'].split(';')[0];
      if (loseNext && url === '/api/commands') {
        loseNext = false;
        throw new Error('simulated lost response after server commit');
      }
      return {
        ok: result.status < 400,
        status: result.status,
        json: async () => JSON.parse(result.body),
      };
    };
    const context = vm.createContext({
      console,
      fetch,
      crypto: webcrypto,
      AbortController,
      performance: { now: () => now },
      location: { protocol: 'http:' },
      document: {
        hidden: false,
        querySelector: q,
        querySelectorAll: () => [],
        createElement: () => new El(),
        body: new El(),
        addEventListener() {},
      },
      localStorage: {
        getItem: (k) => store.get(k) || null,
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
      },
      setTimeout: () => 1,
      clearTimeout() {},
      setInterval: () => 1,
      URL: { createObjectURL: () => '', revokeObjectURL() {} },
      Blob: function () {},
      addEventListener() {},
      scrollTo() {},
    });
    context.window = context;
    const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
    vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], context);
    const originalDemo = store.get('little-paw-days-v1');
    vm.runInContext(
      fs.readFileSync(path.join(__dirname, '../cloud-client.js'), 'utf8'),
      context,
    );
    await settle(() => context.CloudGame.mode === 'cloud');
    assert.equal(context.CloudGame.user.username, 'client_fixture');
    assert.equal(
      store.get('little-paw-days-v1'),
      originalDemo,
      'cloud apply does not overwrite local demo',
    );
    const run = (s) => vm.runInContext(s, context);
    loseNext = true;
    assert.equal(
      await context.CloudGame.command('pet.interact', { kind: 'feed' }),
      false,
    );
    assert(context.CloudGame.pending, 'unknown result retained');
    assert.equal(service.snapshot(auth.user.id).state.coins, 295);
    assert(store.has('little-paw-cloud-outbox:' + auth.user.id));
    await q('#cloud-retry').onclick();
    assert.equal(context.CloudGame.pending, null);
    assert.equal(run('state.coins'), 295, 'replay did not double award');
    assert(!store.has('little-paw-cloud-outbox:' + auth.user.id));
    // A second device updates before the current client writes.
    let snap = service.snapshot(auth.user.id);
    service.execute(auth.user.id, {
      requestId: webcrypto.randomUUID(),
      expectedRevision: snap.revision,
      type: 'pet.rename',
      payload: { name: '云端麦麦' },
    });
    assert.equal(
      await context.CloudGame.command('pet.interact', { kind: 'play' }),
      false,
    );
    assert.equal(run('state.name'), '云端麦麦');
    assert.equal(context.CloudGame.pending, null);
    assert.equal(
      context.CloudGame.revision,
      service.snapshot(auth.user.id).revision,
    );
    await context.CloudGame.command('production.start');
    now += 45000;
    assert.equal(run('income().bread'), 3);
    await context.CloudGame.command('production.collect');
    assert.equal(run('state.bread'), 3);
    assert.equal(
      run('state.coins'),
      310,
      'only two task bonuses, no sale duplication',
    );
    assert.equal(run('state.workStart'), null);
    // Browser-side tampering is replaced by the server result, never uploaded as a save.
    run('state.coins=999999');
    await context.CloudGame.command('pet.rename', { name: '麦麦' });
    assert.equal(run('state.coins'), 310);
    assert.equal(store.get('little-paw-days-v1'), originalDemo);
    for (const [key, value] of store) {
      assert(!value.includes('test-password-123'));
      assert(!value.includes(auth.token));
    }
    await q('#cloud-logout').onclick();
    assert.equal(context.CloudGame.mode, 'local');
    assert.equal(run('state.coins'), 280);
    assert.equal(service.snapshot(auth.user.id).state.coins, 310);
  } finally {
    service.close();
  }
});
