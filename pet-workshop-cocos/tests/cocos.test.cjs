'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { GameService, initial } = require('../server/service.cjs');
const { createApplication } = require('../server/app.cjs');
const { createWorld } = require('../.local-test/cocos/domain/WorldKernel.js');
const { CATALOG } = require('../.local-test/cocos/generated/Catalog.js');
const {
  GameRepository,
} = require('../.local-test/cocos/domain/GameRepository.js');
const { ApiError } = require('../.local-test/cocos/domain/Contracts.js');
const root = path.resolve(__dirname, '..');
function storage() {
  const map = new Map();
  return {
    get: (key) => (map.has(key) ? structuredClone(map.get(key)) : null),
    set: (key, value) => map.set(key, structuredClone(value)),
    remove: (key) => map.delete(key),
  };
}
function platform(kind = 'web') {
  return {
    kind,
    storage: storage(),
    now: () => Date.now(),
    requestId: randomUUID,
    request: async () => {
      throw new ApiError('请先登录', 401);
    },
  };
}

test('Cocos kernel preserves every decoration preview, mesh and indoor/outdoor action without a browser', () => {
  const state = { ...initial(Date.now()), catalog: CATALOG.goods };
  const base = createWorld();
  for (const mesh of Object.values(base.meshes)) {
    assert(mesh.positions.length > 0);
    assert.equal(mesh.positions.length, mesh.normals.length);
    assert(mesh.positions.every(Number.isFinite));
    assert(mesh.normals.every(Number.isFinite));
  }
  for (const item of CATALOG.goods) {
    const preview = createWorld();
    const equipped = createWorld();
    preview.sync(state);
    preview.preview(item.id);
    equipped.sync({ ...state, placed: [item.id] });
    assert.deepEqual(
      preview.tick(0),
      equipped.tick(0),
      item.id + ' uses identical model data',
    );
  }
  for (const zone of ['yard', 'inside']) {
    for (const kind of ['jump', 'sit', 'eat', 'bath', 'drink', 'play']) {
      const world = createWorld();
      world.brain.setZone(zone);
      world.sync({ ...state, workStart: Date.now() });
      world.brain.act(kind);
      for (let i = 0; i < 1400 && world.brain.mode !== kind; i++)
        world.brain.tick(0.033);
      assert.equal(world.brain.mode, kind, zone + ' ' + kind);
      const frame = world.tick(0.033);
      assert(frame.dynamic.length > 20);
      for (const piece of [...frame.statics, ...frame.dynamic]) {
        assert.equal(piece.m.length, 16);
        assert(piece.m.every(Number.isFinite));
      }
      for (let i = 0; i < 1800 && world.brain.mode !== 'work'; i++)
        world.brain.tick(0.033);
      assert.equal(world.brain.mode, 'work');
    }
  }
  base.brain.portal();
  for (let i = 0; i < 1600 && base.brain.zone !== 'inside'; i++)
    base.brain.tick(0.033);
  assert.equal(base.brain.zone, 'inside', 'same clear doorway and traversal');
});

test('Cocos local migration copies existing progress, preserves the source and never uploads it', async () => {
  const adapter = platform();
  const old = initial(Date.now());
  old.coins = 901;
  old.owned = ['roof_blue'];
  old.placed = ['roof_blue'];
  adapter.storage.set('little-paw-days-v1', old);
  const repository = new GameRepository(adapter);
  assert.equal(repository.state.coins, 901);
  await repository.command('pet.rename', { name: '原来的麦麦' });
  assert.equal(repository.state.coins, 901);
  assert.deepEqual(adapter.storage.get('little-paw-days-v1'), old);
  const restarted = new GameRepository(adapter);
  assert.equal(restarted.state.name, '原来的麦麦');
  assert(restarted.state.placed.includes('roof_blue'));
  await restarted.resume();
  assert.equal(restarted.cloud, false);
});

test('Cocos H5 reuses the original cookie account and legacy pending command across restart and expiry', async () => {
  const service = new GameService();
  const adapter = platform('web');
  const app = createApplication({
    service,
    origin: 'https://game.test',
    staticRoot: root,
  });
  let cookie = '';
  let lose = false;
  let throttle = false;
  adapter.request = async (route, method = 'GET', body) => {
    const response = await app({
      method,
      url: '/api' + route,
      headers: {
        origin: 'https://game.test',
        'content-type': 'application/json',
        cookie,
      },
      body: body === undefined ? '' : JSON.stringify(body),
      ip: 'cocos-web',
    });
    if (response.headers['Set-Cookie'])
      cookie = response.headers['Set-Cookie'].split(';')[0];
    if (route === '/commands' && lose) {
      lose = false;
      throw new ApiError('响应丢失');
    }
    if (route === '/commands' && throttle) {
      throttle = false;
      throw new ApiError('稍后重试', 429);
    }
    const data = JSON.parse(response.body);
    if (response.status >= 400)
      throw new ApiError(data.error.message, response.status, data.error.code);
    return data;
  };
  try {
    await adapter.request('/auth/register', 'POST', {
      username: 'original_user',
      password: 'original-password-123',
    });
    const auth = await adapter.request('/session');
    const pending = {
      requestId: randomUUID(),
      expectedRevision: 0,
      type: 'decor.apply',
      payload: { itemId: 'roof_blue', equip: true },
    };
    await adapter.request('/commands', 'POST', pending); // Old H5 committed; acknowledgement was lost.
    adapter.storage.set('little-paw-cloud-outbox:' + auth.user.id, pending);
    const repository = new GameRepository(adapter);
    await repository.resume();
    assert.equal(repository.user.id, auth.user.id);
    assert.equal(repository.state.coins, 160);
    assert(repository.state.placed.includes('roof_blue'));
    assert.equal(repository.waiting, false);
    assert.equal(
      adapter.storage.get('little-paw-cloud-outbox:' + auth.user.id),
      null,
    );
    lose = true;
    await assert.rejects(
      repository.command('pet.interact', { kind: 'feed' }),
      /响应丢失/,
    );
    const restarted = new GameRepository(adapter);
    assert(restarted.waiting);
    throttle = true;
    await assert.rejects(restarted.resume(), /稍后重试/);
    assert(restarted.waiting);
    await restarted.resume();
    assert.equal(restarted.state.coins, 175);
    service.logout(cookie.slice('lp_session='.length));
    await assert.rejects(
      restarted.command('pet.interact', { kind: 'play' }),
      /登录/,
    );
    assert(restarted.waiting);
    await restarted.connect('original_user', 'original-password-123');
    assert.equal(restarted.state.coins, 190);
    assert.equal(restarted.waiting, false);
  } finally {
    service.close();
  }
});

test('native App signs into existing H5 accounts and preserves durable database state on reopen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-db-'));
  const filename = path.join(dir, 'game.sqlite');
  let service = new GameService({ filename });
  try {
    const user = await service.register(
      'shared_player',
      'fixture-password-123',
      'fixture',
    );
    service.execute(user.user.id, {
      requestId: randomUUID(),
      expectedRevision: 0,
      type: 'decor.apply',
      payload: { itemId: 'plant', equip: true },
    });
    const before = service.db
      .prepare('SELECT * FROM games ORDER BY user_id')
      .all();
    service.close();
    service = new GameService({ filename });
    assert.deepEqual(
      service.db.prepare('SELECT * FROM games ORDER BY user_id').all(),
      before,
    );
    const app = createApplication({
      service,
      origin: 'https://game.test',
      staticRoot: root,
    });
    async function request(route, method = 'GET', body, token, cookie) {
      const result = await app({
        method,
        url: '/api/native' + route,
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: 'Bearer ' + token } : {}),
          ...(cookie ? { cookie } : {}),
        },
        body: body === undefined ? '' : JSON.stringify(body),
        ip: 'native-app',
      });
      return { ...result, data: JSON.parse(result.body) };
    }
    const login = await request('/auth/login', 'POST', {
      username: 'shared_player',
      password: 'fixture-password-123',
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.id, user.user.id);
    assert.equal(login.data.state.coins, 210);
    assert(login.data.state.placed.includes('plant'));
    assert(!login.headers['Set-Cookie']);
    assert.equal(
      (
        await request(
          '/save',
          'GET',
          undefined,
          undefined,
          'lp_session=' + login.data.token,
        )
      ).status,
      401,
    );
    const session = await request('/save', 'GET', undefined, login.data.token);
    assert.equal(session.status, 200);
    const rotated = await request(
      '/auth/password',
      'POST',
      {
        currentPassword: 'fixture-password-123',
        newPassword: 'fixture-password-456',
      },
      login.data.token,
    );
    assert(rotated.data.token);
    assert(!rotated.headers['Set-Cookie']);
    assert.equal(
      (await request('/save', 'GET', undefined, login.data.token)).status,
      401,
    );
    assert.equal(
      (await request('/save', 'GET', undefined, rotated.data.token)).status,
      200,
    );
    assert.equal(
      (await request('/auth/wechat', 'POST', { code: 'forged' })).status,
      404,
    );
  } finally {
    service.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Cocos Web serves only its build output; editor CORS requires an explicit allowlist', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-public-'));
  const service = new GameService();
  try {
    const app = createApplication({
      service,
      origin: 'https://game.test',
      staticRoot: dir,
      webOrigins: ['http://127.0.0.1:7456'],
    });
    const request = (url, method = 'GET', headers = {}, body = '') =>
      app({ url, method, headers, body });
    assert.equal((await request('/play')).status, 308);
    assert.equal((await request('/play/')).status, 503);
    const publicDir = path.join(dir, 'cocos-client/build/web-mobile');
    fs.mkdirSync(publicDir, { recursive: true });
    fs.writeFileSync(
      path.join(publicDir, 'index.html'),
      '<html>Cocos test artifact</html>',
    );
    fs.writeFileSync(
      path.join(publicDir, 'game.wasm'),
      Buffer.from([0, 97, 115, 109]),
    );
    fs.writeFileSync(path.join(dir, 'private.txt'), 'private');
    fs.symlinkSync(
      path.join(dir, 'private.txt'),
      path.join(publicDir, 'escape.json'),
    );
    assert.equal((await request('/play/')).status, 200);
    assert.equal(
      (await request('/play/game.wasm')).headers['Content-Type'],
      'application/wasm',
    );
    assert.equal((await request('/play/escape.json')).status, 404);
    assert.equal(
      (await request('/play/%2e%2e/.local-data/game.sqlite')).status,
      404,
    );
    const preflight = await request('/api/auth/login', 'OPTIONS', {
      origin: 'http://127.0.0.1:7456',
    });
    assert.equal(preflight.status, 204);
    assert.equal(
      preflight.headers['Access-Control-Allow-Origin'],
      'http://127.0.0.1:7456',
    );
    assert.equal(
      (
        await request('/api/auth/login', 'OPTIONS', {
          origin: 'https://unknown.test',
        })
      ).status,
      403,
    );
    const login = await request(
      '/api/auth/login',
      'POST',
      { origin: 'http://127.0.0.1:7456', 'content-type': 'application/json' },
      JSON.stringify({
        username: 'missing_user',
        password: 'fixture-password-123',
      }),
    );
    assert.equal(
      login.status,
      401,
      'allowed editor origin reaches auth without disabling CSRF globally',
    );
  } finally {
    service.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Cocos platform transport selects Web cookies, WeChat requests and native App bearer separately', async () => {
  const vm = require('node:vm');
  const code = fs.readFileSync(
    path.join(root, '.local-test/cocos/platform/PlatformAdapter.js'),
    'utf8',
  );
  function adapterFor(kind, config, location, response = '{"ok":true}') {
    let last;
    const values = new Map();
    const sys = {
      isNative: kind === 'native',
      localStorage: {
        getItem: (key) => values.get(key) || null,
        setItem: (key, value) => values.set(key, value),
        removeItem: (key) => values.delete(key),
      },
    };
    class XHR {
      headers = {};
      status = 200;
      responseText = response;
      open(method, url) {
        this.method = method;
        this.url = url;
      }
      setRequestHeader(key, value) {
        this.headers[key] = value;
      }
      send(body) {
        last = this;
        this.body = body;
        this.onload();
      }
    }
    const wx =
      kind === 'wechat'
        ? {
            request(options) {
              last = options;
              options.success({ statusCode: 200, data: { ok: true } });
            },
            login({ success }) {
              success({ code: 'wx-code' });
            },
            getStorageSync: (key) => values.get(key),
            setStorageSync: (key, value) => values.set(key, value),
            removeStorageSync: (key) => values.delete(key),
          }
        : undefined;
    const module = { exports: {} };
    const factory = vm.runInNewContext(
      '(function(require,module,exports){' + code + '\n})',
      { wx, XMLHttpRequest: XHR, console, location },
    );
    factory(
      (name) =>
        name === 'cc'
          ? { sys }
          : require('../.local-test/cocos/domain/Contracts.js'),
      module,
      module.exports,
    );
    const port = module.exports.createPlatform(config);
    return {
      port,
      get last() {
        return last;
      },
    };
  }
  const web = adapterFor('web', { apiOrigin: '', allowLocalHttp: false });
  await web.port.request('/session', 'GET', undefined, 'ignored-token');
  assert.equal(web.last.url, '/api/session');
  assert.equal(web.last.withCredentials, true);
  assert.equal(web.last.headers.Authorization, undefined);
  const local = { protocol: 'http:', hostname: 'localhost', port: '7456' };
  const editor = adapterFor(
    'web',
    { apiOrigin: '', allowLocalHttp: false },
    local,
  );
  await editor.port.request('/session');
  assert.equal(editor.last.url, 'http://localhost:8765/api/session');
  const wrong = adapterFor(
    'web',
    { apiOrigin: '', allowLocalHttp: false },
    local,
    '<!doctype html>',
  );
  await assert.rejects(wrong.port.request('/session'), /游戏服务响应异常/);
  const native = adapterFor('native', {
    apiOrigin: 'https://game.test',
    allowLocalHttp: false,
  });
  await native.port.request('/save', 'GET', undefined, 'native-token');
  assert.equal(native.last.url, 'https://game.test/api/native/save');
  assert.equal(native.last.headers.Authorization, 'Bearer native-token');
  assert.notEqual(native.last.withCredentials, true);
  const wechat = adapterFor('wechat', {
    apiOrigin: 'https://game.test',
    allowLocalHttp: false,
  });
  assert.equal(await wechat.port.loginCode(), 'wx-code');
  await wechat.port.request('/save', 'GET', undefined, 'wx-token');
  assert.equal(wechat.last.url, 'https://game.test/api/minigame/save');
  assert.equal(wechat.last.header.Authorization, 'Bearer wx-token');
  for (const fixture of [web, native, wechat]) {
    fixture.port.storage.set('sample', { count: 3 });
    assert.equal(fixture.port.storage.get('sample').count, 3);
  }
  const invalid = adapterFor('native', {
    apiOrigin: '',
    allowLocalHttp: false,
  });
  await assert.rejects(invalid.port.request('/save'), /HTTPS/);
});

test('Cocos module rules catch CJS exports and missing JavaScript extensions before editor import', () => {
  const { checkCocosModules } = require('../scripts/check-cocos-modules.cjs');
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-modules-'));
  try {
    fs.mkdirSync(path.join(fixture, 'assets'));
    fs.writeFileSync(path.join(fixture, 'package.json'), '{}');
    fs.writeFileSync(
      path.join(fixture, 'assets/kernel.js'),
      'export const value = 1;',
    );
    assert.throws(() => checkCocosModules(fixture), /CommonJS/);
    fs.writeFileSync(path.join(fixture, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(
      path.join(fixture, 'assets/main.ts'),
      "import { value } from './kernel';",
    );
    assert.throws(() => checkCocosModules(fixture), /explicit extension/);
    fs.writeFileSync(
      path.join(fixture, 'assets/main.ts'),
      "import { value } from './kernel.js';",
    );
    assert.deepEqual(checkCocosModules(fixture), { files: 2, imports: 1 });
    const actual = checkCocosModules(path.join(root, 'cocos-client'));
    assert(actual.files >= 9 && actual.imports >= 12);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

test('Cocos renderables receive ready materials before activation and keep unchanged meshes between frames', () => {
  const vm = require('node:vm');
  const ts = require('typescript');
  const filename = path.join(
    root,
    'cocos-client/assets/scripts/presentation/WorldView.ts',
  );
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  let meshAssignments = 0;
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
      Object.assign(this, { x, y, z });
    }
    set(x, y, z) {
      Object.assign(this, { x, y, z });
      return this;
    }
  }
  class Material {
    passes = [];
    references = 0;
    addRef() {
      this.references++;
    }
    decRef() {
      this.references--;
    }
    copy(base) {
      assert(base.passes.length);
      this.passes = [...base.passes];
    }
    setProperty() {}
    destroy() {}
  }
  class MeshRenderer {
    static ShadowCastingMode = { OFF: 0, ON: 1 };
    static ShadowReceivingMode = { OFF: 0, ON: 1 };
    _mesh = null;
    shared = null;
    get mesh() {
      return this._mesh;
    }
    set mesh(value) {
      assert.equal(
        this.node.active,
        false,
        'a mesh rebuild must not expose a partial submodel to the render scene',
      );
      assert(
        this.shared?.passes.length,
        'material passes exist before assigning the mesh',
      );
      assert(
        !this._mesh,
        'Creator retains the first mesh when reassigned on a disabled renderer',
      );
      this._mesh = value;
      meshAssignments++;
    }
    setSharedMaterial(value) {
      this.shared = value;
    }
  }
  class Node {
    _active = true;
    children = [];
    components = [];
    set active(value) {
      if (value)
        for (const component of this.components) {
          if (component instanceof MeshRenderer && component.mesh)
            assert(component.shared?.passes.length);
        }
      this._active = value;
    }
    get active() {
      return this._active;
    }
    addChild(child) {
      this.children.push(child);
    }
    addComponent(Class) {
      const value = new Class();
      value.node = this;
      this.components.push(value);
      return value;
    }
    setPosition() {}
    setRotationFromEuler() {}
    lookAt() {}
    setRTS() {}
    destroy() {}
  }
  class Camera {
    static ProjectionType = { ORTHO: 1, PERSPECTIVE: 0 };
  }
  class Color {
    static fromHEX(color) {
      return color;
    }
  }
  class Texture2D {
    static PixelFormat = { RGBA8888: 1 };
    static Filter = { LINEAR: 1 };
    static WrapMode = { REPEAT: 1 };
    reset(info) {
      this.width = info.width;
      this.height = info.height;
    }
    setFilters() {}
    setMipFilter() {}
    setWrapMode() {}
    uploadData(data, level = 0) {
      const w = Math.max(1, this.width >> level);
      const h = Math.max(1, this.height >> level);
      assert.equal(data.length, w * h * 4);
    }
    destroy() {}
  }
  const cc = {
    Texture2D,
    Vec4: class {},
    Node,
    Camera,
    Color,
    Material,
    MeshRenderer,
    DirectionalLight: class {},
    Vec3,
    Quat: class {},
    Mat4: class {
      static fromArray(_, matrix) {
        assert(matrix.every(Number.isFinite));
      }
      static toRTS() {}
    },
    gfx: { CullMode: { NONE: 0 } },
    Layers: { Enum: { DEFAULT: 1 } },
    utils: { createMesh: () => ({ destroy() {} }) },
    view: {
      getScaleX: () => 1,
      getVisibleSize: () => ({ width: 390, height: 844 }),
    },
  };
  const module = { exports: {} };
  const factory = vm.runInNewContext(
    '(function(require,module,exports){' + code + '\n})',
    { console },
  );
  factory(
    (name) =>
      name === 'cc'
        ? cc
        : require(path.resolve(root, '.local-test/cocos/presentation', name)),
    module,
    module.exports,
  );
  const standard = new Material();
  standard.passes = [{}];
  const unlit = new Material();
  unlit.passes = [{}];
  const world = new module.exports.WorldView(new Node(), { standard, unlit });
  world.sync(initial(Date.now()));
  assert(
    (world.camera.orthoHeight * 390) / 844 >= 6.49,
    'portrait camera fits both courtyard edges',
  );
  world.tick(0);
  // At narrow portrait scale both tap circles overlap the opposite bowl.
  world.camera.worldToScreen = ({ x, z }) => ({ x: x * 20, y: z * 20 });
  for (const [kind, action] of [
    ['eat', 'feed'],
    ['drink', 'drink'],
  ]) {
    const target = world.runtime.stations.yard[kind];
    assert.equal(world.tap(target.x * 20, target.bowlZ * 20), action);
  }
  const initialAssignments = meshAssignments;
  assert(initialAssignments > 100);
  world.tick(0);
  assert.equal(
    meshAssignments,
    initialAssignments,
    'idle animation must not rebuild every MeshRenderer each frame',
  );
  const overview = world.camera.orthoHeight;
  world.preview('coat_gray');
  world.tick(0);
  assert(world.camera.orthoHeight < overview / 3);
  world.preview('roof_blue');
  world.tick(0);
  assert(world.camera.orthoHeight < overview);
  world.preview(null);
  world.tick(0);
  assert.equal(world.camera.orthoHeight, overview);
  assert.equal(world.camera.near, 0.1);
  world.runtime.brain.setZone('inside');
  world.tick(0);
  const verifyModels = () => {
    for (const [i, p] of world.staticPieces.entries()) {
      assert.equal(
        world.staticItems[i].renderer.mesh,
        world.meshes.get(p.shape),
        p.shape,
      );
    }
  };
  verifyModels();
  assert(
    world.staticPieces.some(
      (p) => p.texture === 'roomFloor' && p.shape === 'box',
    ),
  );
  const count = meshAssignments;
  for (let n = 0; n < 3; n++) {
    world.runtime.brain.setZone('yard');
    world.tick(0);
    verifyModels();
    world.runtime.brain.setZone('inside');
    world.tick(0);
    verifyModels();
  }
  assert(
    meshAssignments - count < 10,
    'repeated portal transitions must reuse configured models',
  );
  world.toggleView();
  world.tick(0);
  assert.equal(world.camera.projection, Camera.ProjectionType.PERSPECTIVE);
  world.zoomBy(-200);
  world.tick(0);
  assert(world.camera.fov < 64);
  world.home();
  world.tick(0);
  assert.equal(world.camera.projection, Camera.ProjectionType.ORTHO);
  world.dispose();
  assert.equal(standard.references, 0);
  assert.equal(unlit.references, 0);
});

test('Cocos courtyard detail follows every preview and equipment without occupying the door corridor', () => {
  const { createWorld } = require('../.local-test/cocos/domain/WorldKernel.js');
  const {
    dressCourtyard,
    surfacePixels,
    textureSize,
    meshWithUVs,
  } = require('../.local-test/cocos/presentation/SceneArt.js');
  const world = createWorld();
  const state = { ...initial(Date.now()), catalog: CATALOG.goods };
  world.sync(state);
  const original = world.tick(0).statics;
  const baseline = dressCourtyard(original, [], world.piece);
  assert(baseline.length > original.length);
  assert(baseline.length < 750, 'static detail budget stays bounded');
  for (const good of CATALOG.goods) {
    world.sync(state);
    world.preview(good.id);
    const preview = dressCourtyard(
      world.tick(0).statics,
      world.effectivePlaced(),
      world.piece,
    );
    world.preview(null);
    world.sync({ ...state, placed: [good.id] });
    const equipped = dressCourtyard(
      world.tick(0).statics,
      world.effectivePlaced(),
      world.piece,
    );
    assert.deepEqual(
      preview,
      equipped,
      good.id + ' detail preview differs from placement',
    );
  }
  const oldMatrices = new Set(original.map((p) => JSON.stringify(p.m)));
  for (const part of baseline) {
    assert(part.m.every(Number.isFinite));
    if (oldMatrices.has(JSON.stringify(part.m))) continue;
    if (part.group === 'path') {
      assert(
        part.m[13] + Math.abs(part.m[5]) / 2 <= 0.02,
        'pavers must stay flush with the walking surface',
      );
      continue;
    }
    const [x, z] = [part.m[12], part.m[14]];
    assert(
      !(x > 1.55 && x < 2.65 && z > -1.5 && z < 1.5),
      'new detail blocks the entrance',
    );
  }
  for (const kind of [
    'wood',
    'linen',
    'grass',
    'leaves',
    'roof',
    'stone',
    'plaster',
    'glaze',
    'water',
  ]) {
    const size = textureSize(kind);
    const pixels = surfacePixels(kind);
    assert.equal(pixels.length, size * size * 4);
    assert.deepEqual(pixels, surfacePixels(kind));
    const values = new Set();
    for (let i = 0; i < pixels.length; i += 4) {
      values.add(pixels[i]);
      assert.equal(pixels[i + 3], 255);
    }
    assert(values.size > 2, kind + ' should have visible material variation');
  }
  for (const geometry of Object.values(world.meshes)) {
    const textured = meshWithUVs(geometry);
    assert.equal(textured.uvs.length, (geometry.positions.length / 3) * 2);
    assert(textured.uvs.every(Number.isFinite));
  }
});

test('Natural meshes provide a hollow tub in both zones and a continuous pond edge', () => {
  const { createWorld } = require('../.local-test/cocos/domain/WorldKernel.js');
  const {
    naturalMeshes,
    fitBath,
    dressCourtyard,
  } = require('../.local-test/cocos/presentation/SceneArt.js');
  const world = createWorld();
  world.sync({ ...initial(Date.now()), catalog: CATALOG.goods });
  const meshes = naturalMeshes();
  for (const mesh of Object.values(meshes)) {
    assert(
      mesh.positions.length > 0 &&
        mesh.positions.length === mesh.normals.length,
    );
    assert(
      mesh.positions.every(Number.isFinite) &&
        mesh.normals.every(Number.isFinite),
    );
    assert(mesh.positions.length / 3 < 65536);
  }
  for (const zone of ['yard', 'inside']) {
    world.brain.setZone(zone);
    const source = world.tick(0).statics;
    const parts =
      zone === 'inside'
        ? fitBath(source, world.piece)
        : dressCourtyard(source, [], world.piece);
    assert(!parts.some((p) => p.group === 'bath'));
    for (const name of ['enamel', 'tap', 'water']) {
      const part = parts.find((p) => p.shape === name);
      assert(Math.abs(part.m[12] - world.stations[zone].bath.x) < 0.001);
      assert(Math.abs(part.m[14] - world.stations[zone].bath.z - 0.65) < 0.001);
    }
  }
  const levels = (mesh) => mesh.positions.filter((_, i) => i % 3 === 1);
  assert(
    Math.max(...levels(meshes.water)) < Math.max(...levels(meshes.enamel)),
  );
  assert(
    Math.min(...levels(meshes.water)) > Math.min(...levels(meshes.enamel)),
  );
  assert.deepEqual(
    new Set(levels(meshes.deep)),
    new Set(levels(meshes.shallows)),
  );
});

test('Indoor finish previews survive equipment changes and wall fittings follow cutaway walls', () => {
  const { createWorld } = require('../.local-test/cocos/domain/WorldKernel.js');
  const {
    dressRoom,
  } = require('../.local-test/cocos/presentation/SceneArt.js');
  const world = createWorld();
  const state = { ...initial(Date.now()), catalog: CATALOG.goods, placed: [] };
  world.sync(state);
  world.brain.setZone('inside');
  const room = () =>
    dressRoom(world.tick(0).statics, world.effectivePlaced(), world.piece);
  const base = room();
  assert(base.some((p) => p.texture === 'roomFloor'));
  assert(base.some((p) => p.cut === 'left' && p.surface === 3));
  assert(base.some((p) => p.cut === 'back' && p.texture === 'linen'));
  for (const id of ['wall_mint', 'floor_oak', 'sofa_rose', 'bed_linen']) {
    world.sync(state);
    world.preview(id);
    const preview = room();
    assert.notDeepEqual(preview, base, id);
    world.preview(null);
    world.sync({ ...state, placed: [id] });
    assert.deepEqual(room(), preview, id);
  }
});

test('Furnished living room keeps the entry, wash area and dining work point connected', () => {
  const {
    dressRoom,
    naturalMeshes,
  } = require('../.local-test/cocos/presentation/SceneArt.js');
  const world = createWorld();
  const placed = ['plant', 'flowers', 'books', 'sofa', 'rug', 'lamp'];
  world.sync({ ...initial(Date.now()), placed, catalog: CATALOG.goods });
  world.brain.setZone('inside');
  const room = dressRoom(world.tick(0).statics, placed, world.piece);
  const meshes = { ...world.meshes, ...naturalMeshes() };
  for (const part of room) {
    assert(meshes[part.shape], part.shape);
    assert(part.m.every(Number.isFinite));
  }
  assert(!world.walkable(0.46, -0.65), 'coffee table footprint');
  assert(!world.walkable(-3.21, 1.05), 'TV cabinet footprint');
  assert(!world.walkable(1.69, -1.48), 'chaise footprint');
  for (const kind of ['bath', 'eat', 'drink']) {
    assert(world.brain.act(kind), kind);
    for (let i = 0; i < 600 && world.brain.mode !== kind; i++)
      world.brain.tick(1 / 30);
    assert.equal(world.brain.mode, kind);
  }
  assert(world.brain.go(world.brain.workPoint(), 'work'));
  for (let i = 0; i < 600 && world.brain.mode !== 'work'; i++)
    world.brain.tick(1 / 30);
  assert.equal(world.brain.mode, 'work');
  assert(world.brain.portal());
  for (let i = 0; i < 600 && world.brain.zone === 'inside'; i++)
    world.brain.tick(1 / 30);
  assert.equal(world.brain.zone, 'yard');
});

test('Both feeder positions are blocked to walking and reachable with the muzzle', () => {
  const {
    dressRoom,
    dressCourtyard,
  } = require('../.local-test/cocos/presentation/SceneArt.js');
  for (const zone of ['inside', 'yard']) {
    const w = createWorld();
    w.sync({ ...initial(Date.now()), catalog: CATALOG.goods });
    w.brain.setZone(zone);
    const dress = zone === 'yard' ? dressCourtyard : dressRoom;
    const parts = dress(w.tick(0).statics, [], w.piece);
    assert.equal(parts.filter((p) => p.shape === 'porcelain').length, 2);
    for (const kind of ['eat', 'drink']) {
      const s = w.stations[zone][kind];
      const bowl = parts.find(
        (p) => p.group === kind && p.shape === 'porcelain',
      );
      assert(!w.walkable(bowl.m[12], bowl.m[14]));
      assert(w.brain.act(kind));
      let closest = Infinity,
        frames = 0;
      for (let i = 0; i < 400; i++) {
        const f = w.tick(0.03);
        if (
          w.brain.mode !== kind ||
          w.brain.modeTime < 1 ||
          w.brain.timer < 0.5
        )
          continue;
        const tongue = f.dynamic.find((p) => p.c === 'da9c93');
        assert(
          Math.hypot(tongue.m[12] - bowl.m[12], tongue.m[14] - bowl.m[14]) <
            0.12,
        );
        const surface = s.y + (kind === 'eat' ? 0.31 : 0.246);
        closest = Math.min(closest, Math.abs(tongue.m[13] - surface));
        frames++;
      }
      assert(frames > 50 && closest < 0.012, zone + ' ' + kind);
    }
  }
});

test('panel art keeps labels inside the hit area and distinguishes care actions and states', () => {
  const {
    paintControl,
    careNames,
  } = require('../.local-test/cocos/presentation/PanelArt.js');
  function draw(name, w, h, disabled = false, selected = false) {
    const shapes = [];
    const painter = {
      disk: (...args) => shapes.push(['disk', ...args]),
      rect: (...args) => shapes.push(['rect', ...args]),
      path: (...args) => shapes.push(['path', ...args]),
    };
    const label = paintControl(painter, name, w, h, disabled, selected);
    assert.ok(Math.abs(label.x) + label.width / 2 <= w / 2);
    assert.ok(Math.abs(label.y) + label.size / 2 <= h / 2);
    assert.ok(shapes.length > 3);
    return JSON.stringify(shapes);
  }
  assert.equal(
    new Set(careNames.map((name) => draw(name, 326 / 3, 84))).size,
    6,
  );
  for (const [name, width] of [
    ['复位', 51],
    ['关闭', 56],
    ['家具', 65.2],
    ['下一页', 82],
    ['注册新账号', 167],
    ['购买并装备 120币', 342],
  ]) {
    const normal = draw(name, width, 40);
    assert.notEqual(normal, draw(name, width, 40, true));
    assert.notEqual(normal, draw(name, width, 40, false, true));
  }
});
