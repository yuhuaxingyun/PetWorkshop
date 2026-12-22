'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const { GameService } = require('../server/service.cjs');
const { createApplication } = require('../server/app.cjs');
const { createWechatExchange } = require('../server/wechat.cjs');
const { GameStore } = require('../minigame/runtime/store.js');
const { createPlatform } = require('../minigame/runtime/platform.js');
const root = path.resolve(__dirname, '..');
function storage() {
  const data = new Map();
  return {
    getStorageSync: (key) =>
      data.has(key) ? structuredClone(data.get(key)) : '',
    setStorageSync: (key, value) => data.set(key, structuredClone(value)),
    removeStorageSync: (key) => data.delete(key),
  };
}
function api(service) {
  const app = createApplication({
    service,
    origin: 'https://game.example',
    staticRoot: root,
    wechat: async (code) => {
      if (code !== 'valid-a' && code !== 'valid-b')
        throw new (require('../server/service.cjs').AppError)(
          401,
          'WECHAT_LOGIN_FAILED',
          '登录失败',
        );
      return { appId: 'wx-fixture', openId: code };
    },
  });
  return async (method, route, body, token, extra = {}) => {
    const result = await app({
      method,
      url: '/api/minigame' + route,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...extra,
      },
      body: body === undefined ? '' : JSON.stringify(body),
      ip: 'mini-test',
    });
    return { ...result, json: JSON.parse(result.body) };
  };
}

test('native login trusts exchanged identity only, isolates cookie/bearer and keeps authoritative economy', async () => {
  const service = new GameService();
  const request = api(service);
  try {
    assert.equal(
      (
        await request('POST', '/auth/wechat', {
          code: 'valid-a',
          openId: 'forged',
        })
      ).status,
      400,
    );
    assert.equal(
      (await request('POST', '/auth/wechat', { code: 'invalid' })).status,
      401,
    );
    const a = await request('POST', '/auth/wechat', { code: 'valid-a' });
    assert.equal(a.status, 200);
    assert(!a.headers['Set-Cookie']);
    assert(a.json.token);
    assert(!a.body.includes('session_key'));
    const a2 = await request('POST', '/auth/wechat', { code: 'valid-a' });
    const b = await request('POST', '/auth/wechat', { code: 'valid-b' });
    assert.equal(a.json.user.id, a2.json.user.id);
    assert.notEqual(a.json.user.id, b.json.user.id);
    assert.equal(
      service.db.prepare('SELECT count(*) AS n FROM wechat_identities').get().n,
      2,
    );
    const cmd = {
      requestId: randomUUID(),
      expectedRevision: 0,
      type: 'pet.interact',
      payload: { kind: 'feed' },
    };
    const result = await request('POST', '/commands', cmd, a.json.token);
    assert.equal(result.json.state.coins, 295);
    assert.equal(
      (await request('POST', '/commands', cmd, a.json.token)).json.replayed,
      true,
    );
    assert.equal(
      (await request('GET', '/save', undefined, b.json.token)).json.state.coins,
      280,
    );
    assert.equal(
      (
        await request('GET', '/save', undefined, undefined, {
          cookie: 'lp_session=' + a.json.token,
        })
      ).status,
      401,
    );
    const app = createApplication({
      service,
      origin: 'https://game.example',
      staticRoot: root,
    });
    const h5 = await app({
      method: 'GET',
      url: '/api/save',
      headers: { authorization: 'Bearer ' + a.json.token },
    });
    assert.equal(h5.status, 401);
    assert.equal(
      (
        await request(
          'POST',
          '/commands',
          { ...cmd, requestId: randomUUID(), coins: 9999 },
          a.json.token,
        )
      ).status,
      400,
    );
    assert.equal(
      (await request('POST', '/auth/password', {}, a.json.token)).status,
      404,
    );
    await request('POST', '/auth/logout', {}, a.json.token);
    assert.equal(
      (await request('GET', '/save', undefined, a.json.token)).status,
      401,
    );
  } finally {
    service.close();
  }
});

test('code exchange handles invalid or failed upstream without exposing secrets', async () => {
  assert.equal(createWechatExchange(), null);
  let requested;
  const exchange = createWechatExchange({
    appId: 'wx-fixture',
    secret: 'fixture-secret',
    fetcher: async (url) => {
      requested = url;
      return {
        ok: true,
        json: async () => ({
          openid: 'server-openid',
          session_key: 'never-return',
        }),
      };
    },
  });
  assert.deepEqual(await exchange('one-time-code'), {
    appId: 'wx-fixture',
    openId: 'server-openid',
  });
  assert.equal(new URL(requested).searchParams.get('js_code'), 'one-time-code');
  for (const response of [
    { ok: true, json: async () => ({ errcode: 40029 }) },
    { ok: false },
  ]) {
    const invalid = createWechatExchange({
      appId: 'wx-fixture',
      secret: 'fixture-secret',
      fetcher: async () => response,
    });
    await assert.rejects(
      invalid('bad'),
      (error) =>
        !error.message.includes('fixture-secret') &&
        ['WECHAT_LOGIN_FAILED', 'WECHAT_UNAVAILABLE'].includes(error.code),
    );
  }
});

test('local Mini Game commands persist, reject overspending and stay separate from cloud', async () => {
  const wx = storage();
  const store = new GameStore(wx, { apiOrigin: '' });
  await store.command('decor.apply', { itemId: 'sofa', equip: true });
  assert.equal(store.state.coins, 60);
  assert(store.state.placed.includes('sofa'));
  await assert.rejects(
    store.command('decor.apply', { itemId: 'roof_blue', equip: true }),
    /金币不足/,
  );
  assert.equal(store.state.coins, 60);
  const again = new GameStore(wx, { apiOrigin: '' });
  assert.equal(again.state.coins, 60);
  await again.command('pet.interact', { kind: 'bath' });
  assert.equal(again.state.careCounts.bath, 1);
  assert.equal(again.state.coins, 60);
  await assert.rejects(again.request('/save'), /HTTPS/);
});

test('lost cloud acknowledgements survive restart and expired login without duplicate rewards', async () => {
  const service = new GameService();
  const request = api(service);
  const wx = storage();
  let loseNext = false;
  let throttleNext = false;
  wx.login = ({ success }) => success({ code: 'valid-a' });
  wx.request = (options) => {
    const route = new URL(options.url).pathname.slice('/api/minigame'.length);
    if (route === '/commands' && throttleNext) {
      throttleNext = false;
      options.success({
        statusCode: 429,
        data: { error: { code: 'RATE_LIMIT', message: '稍后重试' } },
      });
      return;
    }
    request(
      options.method,
      route,
      options.data,
      options.header.Authorization?.slice(7),
    ).then((res) => {
      if (route === '/commands' && loseNext) {
        loseNext = false;
        options.fail({});
      } else options.success({ statusCode: res.status, data: res.json });
    }, options.fail);
  };
  const config = { apiOrigin: 'https://game.example' };
  try {
    const store = new GameStore(wx, config);
    await store.command('decor.apply', { itemId: 'plant', equip: true });
    const localCoins = store.state.coins;
    await store.login();
    assert.equal(store.state.coins, 280);
    loseNext = true;
    await assert.rejects(
      store.command('pet.interact', { kind: 'feed' }),
      /网络/,
    );
    const pendingId = store.pending.requestId;
    await assert.rejects(
      store.command('pet.interact', { kind: 'play' }),
      /先重试/,
    );
    const resumed = new GameStore(wx, config);
    assert.equal(resumed.pending.requestId, pendingId);
    throttleNext = true;
    await assert.rejects(resumed.refresh(), /稍后重试/);
    assert.equal(resumed.pending.requestId, pendingId);
    await resumed.refresh();
    assert.equal(resumed.state.coins, 295);
    assert.equal(resumed.pending, null);
    const other = await request('POST', '/auth/wechat', { code: 'valid-a' });
    await request(
      'POST',
      '/commands',
      {
        requestId: randomUUID(),
        expectedRevision: resumed.snapshot.revision,
        type: 'pet.rename',
        payload: { name: '另端改名' },
      },
      other.json.token,
    );
    await assert.rejects(
      resumed.command('pet.interact', { kind: 'play' }),
      /另一设备/,
    );
    assert.equal(resumed.pending, null);
    assert.equal(resumed.state.name, '另端改名');
    service.logout(resumed.session.token);
    await assert.rejects(
      resumed.command('pet.interact', { kind: 'play' }),
      /登录/,
    );
    assert(resumed.pending);
    await resumed.reconnect();
    assert.equal(resumed.pending, null);
    assert.equal(resumed.state.coins, 310);
    await resumed.logout();
    assert.equal(resumed.state.coins, localCoins);
    assert(resumed.state.owned.includes('plant'));
  } finally {
    service.close();
  }
});

function runtimeFixture() {
  const handlers = {};
  let nextFrame;
  let draws = 0;
  const texts = [];
  const context2d = new Proxy(
    {
      clearRect: () => {
        texts.length = 0;
      },
      measureText: (text) => ({ width: text.length * 7 }),
      fillText: (text, x, y) => texts.push({ text, x, y }),
    },
    { get: (obj, key) => obj[key] || (() => {}) },
  );
  const constants = new Map();
  const gl = new Proxy(
    {},
    {
      get(_, key) {
        if (key === 'getShaderParameter' || key === 'getProgramParameter')
          return () => true;
        if (key === 'getAttribLocation')
          return (_, name) => (name === 'aPosition' ? 0 : 1);
        if (key === 'getUniformLocation') return () => ({});
        if (key === 'drawArrays')
          return () => {
            draws++;
          };
        if (key === 'bufferData')
          return (_, values) =>
            assert(Array.from(values).every(Number.isFinite));
        if (key === 'uniformMatrix4fv' || key === 'uniformMatrix3fv')
          return (_, __, values) =>
            assert(Array.from(values).every(Number.isFinite));
        if (key.startsWith('create')) return () => ({});
        if (key === key.toUpperCase()) {
          if (!constants.has(key)) constants.set(key, constants.size + 1);
          return constants.get(key);
        }
        return () => {};
      },
    },
  );
  let canvases = 0;
  let size = {
    windowWidth: 390,
    windowHeight: 844,
    pixelRatio: 2,
    safeArea: { top: 44, bottom: 810 },
  };
  const wx = {
    ...storage(),
    createCanvas: () => {
      canvases++;
      return {
        width: 0,
        height: 0,
        getContext: (type) => (type === '2d' ? context2d : gl),
      };
    },
    getWindowInfo: () => size,
    getMenuButtonBoundingClientRect: () => ({ bottom: 80 }),
    showModal: (options) => {
      if (options.success) options.success({ confirm: true });
      else assert.fail(options.content);
    },
  };
  for (const name of [
    'WindowResize',
    'TouchStart',
    'TouchMove',
    'TouchEnd',
    'TouchCancel',
    'Hide',
    'Show',
  ])
    wx['on' + name] = (callback) => {
      handlers[name] = callback;
    };
  const scope = {
    requestAnimationFrame: (callback) => {
      nextFrame = callback;
      return 1;
    },
    cancelAnimationFrame() {},
  };
  const sandbox = vm.createContext({ console, wx, GameGlobal: scope });
  const cache = new Map();
  const base = path.join(root, 'minigame');
  function load(filename) {
    filename = path.resolve(filename);
    assert(filename.startsWith(base + path.sep));
    if (cache.has(filename)) return cache.get(filename).exports;
    if (filename.endsWith('.json'))
      return JSON.parse(fs.readFileSync(filename, 'utf8'));
    const module = { exports: {} };
    cache.set(filename, module);
    const factory = vm.runInContext(
      '(function(require,module,exports){\n' +
        fs.readFileSync(filename, 'utf8') +
        '\n})',
      sandbox,
      { filename },
    );
    factory(
      (name) => {
        assert(name.startsWith('.'));
        return load(path.resolve(path.dirname(filename), name));
      },
      module,
      module.exports,
    );
    return module.exports;
  }
  let now = 0;
  const frame = () => {
    now += 33;
    assert(nextFrame);
    nextFrame(now);
  };
  const click = (label) => {
    const item = [...texts].reverse().find((text) => text.text === label);
    assert(item, 'visible UI button: ' + label);
    const touch = { identifier: 1, clientX: item.x + 1, clientY: item.y };
    handlers.TouchStart({ touches: [touch], changedTouches: [touch] });
    handlers.TouchEnd({ touches: [], changedTouches: [touch] });
  };
  return {
    wx,
    scope,
    handlers,
    frame,
    click,
    load: () => load(path.join(base, 'game.js')),
    get draws() {
      return draws;
    },
    get canvases() {
      return canvases;
    },
    resize(w, h) {
      size = {
        ...size,
        windowWidth: w,
        windowHeight: h,
        safeArea: { top: 44, bottom: h - 34 },
      };
      handlers.WindowResize();
    },
  };
}

test('built Mini Game boots without DOM, composites UI, routes touches and pauses across lifecycle', async () => {
  const fixture = runtimeFixture();
  fixture.load();
  assert(fixture.scope.PetWorld, 'shared WebGL renderer initialized');
  fixture.frame();
  assert.equal(
    fixture.canvases,
    2,
    'one on-screen WebGL and one offscreen 2D canvas',
  );
  fixture.click('互动');
  fixture.frame();
  fixture.click('跳跃');
  await new Promise(setImmediate);
  assert.equal(fixture.wx.getStorageSync('lp-wx-local-v1').careCounts.jump, 1);
  for (let i = 0; i < 40; i++) fixture.frame();
  fixture.click('关闭');
  fixture.frame();
  fixture.click('装扮');
  fixture.frame();
  fixture.click('窗边的小绿植 · 70币');
  fixture.frame();
  fixture.click('购买并装备 70币');
  await new Promise(setImmediate);
  assert(fixture.wx.getStorageSync('lp-wx-local-v1').placed.includes('plant'));
  assert.equal(fixture.wx.getStorageSync('lp-wx-local-v1').coins, 210);
  const before = fixture.scope.PetWorld.getState();
  fixture.handlers.Hide();
  for (let i = 0; i < 10; i++) fixture.frame();
  assert.deepEqual(fixture.scope.PetWorld.getState(), before);
  fixture.handlers.Show();
  fixture.resize(360, 800);
  for (let i = 0; i < 5; i++) fixture.frame();
  assert(fixture.draws > 1000);
});

test('touch adapter cancels world drag for pinch, swallows UI and clears interrupted touches', () => {
  const fixture = runtimeFixture();
  const host = createPlatform(fixture.wx, fixture.scope);
  const events = [];
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'wheel'])
    host.canvas.addEventListener(type, () => events.push(type));
  host.routeTouch((_, x) => x < 100);
  const a = { identifier: 1, clientX: 20, clientY: 200 };
  fixture.handlers.TouchStart({ touches: [a] });
  fixture.handlers.TouchEnd({ touches: [], changedTouches: [a] });
  assert.deepEqual(events, []);
  a.clientX = 200;
  fixture.handlers.TouchStart({ touches: [a] });
  const b = { identifier: 2, clientX: 280, clientY: 200 };
  fixture.handlers.TouchStart({ touches: [a, b] });
  fixture.handlers.TouchMove({ touches: [a, { ...b, clientX: 300 }] });
  fixture.handlers.TouchEnd({ touches: [], changedTouches: [a, b] });
  assert.deepEqual(events, ['pointerdown', 'pointercancel', 'wheel']);
  fixture.handlers.TouchStart({ touches: [a] });
  fixture.handlers.TouchCancel();
  fixture.handlers.TouchStart({ touches: [a] });
  assert.equal(events.at(-1), 'pointerdown');
});
