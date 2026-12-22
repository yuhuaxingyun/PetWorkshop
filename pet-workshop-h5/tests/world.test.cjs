const vm = require('vm'),
  fs = require('fs'),
  assert = require('assert');
const src = fs.readFileSync(
  require('path').join(__dirname, '../courtyard3d.js'),
  'utf8',
);
const ctx = vm.createContext({ console });
vm.runInContext(src, ctx);
const { M, route, walkable, Brain } = ctx.CourtyardMath;
const t = M.mul(M.translation(2, 3, 4), M.mul(M.ry(0.4), M.scale(1, 2, 3)));
const result = M.point(M.mul(M.inverse(t), t), [1, 2, 3]);
assert(result.every((v, i) => Math.abs(v - [1, 2, 3][i]) < 1e-8));
for (const target of [
  { x: 1.55, z: 0.42 },
  { x: -0.75, z: 2.15 },
  { x: -1.7, z: -0.7 },
  { x: 0.2, z: 2.8 },
  { x: 2.65, z: 1.7 },
  { x: -1.8, z: 2.8 },
  { x: -0.5, z: -2.8 },
  { x: 3.7, z: 3.1 },
]) {
  const p = route({ x: -0.6, z: 1 }, target);
  assert(p && p.length, 'reachable target ' + JSON.stringify(target));
  for (const q of p) assert(walkable(q.x, q.z));
}
assert.equal(
  route({ x: 0, z: 1 }, { x: 2.65, z: 2.5 }),
  null,
  'bath footprint is not free ground',
);
assert.equal(route({ x: 0, z: 1 }, { x: 2.2, z: -3 }), null);
assert.equal(route({ x: 0, z: 1 }, { x: -3.3, z: 1.5 }), null);
const b = new Brain();
b.sync(true);
for (let i = 0; i < 1000 && b.mode !== 'work'; i++) {
  b.tick(0.033);
  assert(walkable(b.x, b.z), 'work route collision');
}
assert.equal(b.mode, 'work');
b.act('eat');
for (let i = 0; i < 1000 && b.mode !== 'eat'; i++) b.tick(0.033);
assert.equal(b.mode, 'eat');
for (let i = 0; i < 1200 && b.mode !== 'work'; i++) b.tick(0.033);
assert.equal(b.mode, 'work', 'returns to work after feeding');
b.sync(false);
b.act('play');
assert.equal(b.mode, 'play');
for (let i = 0; i < 150; i++) b.tick(0.033);
assert(['idle', 'walk'].includes(b.mode));
// Door-to-room traversal and indoor activities must remain physically reachable.
const indoor = new Brain();
assert(indoor.portal());
for (let i = 0; i < 1600 && indoor.zone !== 'inside'; i++) {
  indoor.tick(0.033);
  assert(walkable(indoor.x, indoor.z, indoor.zone));
}
assert.equal(indoor.zone, 'inside');
assert(walkable(indoor.x, indoor.z, 'inside'));
indoor.sync(true);
for (let i = 0; i < 1400 && indoor.mode !== 'work'; i++) indoor.tick(0.033);
assert.equal(indoor.mode, 'work');
indoor.act('eat');
for (let i = 0; i < 1400 && indoor.mode !== 'eat'; i++) indoor.tick(0.033);
assert.equal(indoor.mode, 'eat');
for (let i = 0; i < 1400 && indoor.mode !== 'work'; i++) indoor.tick(0.033);
assert.equal(indoor.mode, 'work');
assert(indoor.portal());
for (let i = 0; i < 1600 && indoor.zone !== 'yard'; i++) indoor.tick(0.033);
assert.equal(indoor.zone, 'yard');
for (let i = 0; i < 1400 && indoor.mode !== 'work'; i++) indoor.tick(0.033);
assert.equal(indoor.mode, 'work');
assert(Math.abs(indoor.x + 1.7) < 0.1, 'outdoor workstation relocated');
assert(route({ x: 2.1, z: 2 }, { x: 2.1, z: -1 }), 'door corridor clear');
// Run geometry generation, shader setup and real animation paths against a strict GL interface stub.
const html = fs.readFileSync(
  require('path').join(__dirname, '../index.html'),
  'utf8',
);
const indexScene = html.match(
  /<script id="courtyard-3d">([\s\S]*?)<\/script>/,
)[1];
for (const scene of [src, indexScene]) {
  const enhanced = scene === indexScene;
  const maps = new Set();
  let draws = 0,
    nextFrame,
    webglLost,
    attrs = {},
    uploaded = 0;
  let photoReads = 0;
  let lastPhotoData;
  const context2d = {
    createImageData(width, height) {
      return { data: new Uint8ClampedArray(width * height * 4) };
    },
    putImageData(image) {
      lastPhotoData = image.data;
    },
  };
  const gl = new Proxy(
    {},
    {
      get(o, k) {
        if (k === 'getShaderParameter' || k === 'getProgramParameter')
          return () => true;
        if (k === 'checkFramebufferStatus') return () => 1;
        if (k === 'readPixels')
          return (x, y, w, h, format, type, pixels) => {
            photoReads++;
            for (let row = 0; row < h; row++)
              pixels.fill(row, row * w * 4, (row + 1) * w * 4);
          };
        if (k === 'getAttribLocation') return () => 1;
        if (k === 'getUniformLocation') return () => ({});
        if (
          k === 'createBuffer' ||
          k === 'createProgram' ||
          k === 'createShader'
        )
          return () => ({});
        if (k === 'texImage2D')
          return (...args) => {
            if (args[8]) {
              assert.equal(args[8].length, args[3] * args[4] * 4);
              maps.add(args[3]);
            }
          };
        if (k === 'drawArrays') return () => draws++;
        if (k === 'bufferData')
          return (_, arr) => {
            assert(arr.length > 0);
            assert(Array.from(arr).every(Number.isFinite));
            uploaded++;
          };
        if (k === 'uniformMatrix4fv' || k === 'uniformMatrix3fv')
          return (_, transpose, arr) =>
            assert(Array.from(arr).every(Number.isFinite));
        if (k.startsWith('create')) return () => ({});
        if (k.toUpperCase() === k) return 1;
        return () => {};
      },
    },
  );
  function el() {
    return {
      id: '',
      style: {},
      hidden: false,
      textContent: '',
      innerHTML: '',
      clientWidth: 420,
      clientHeight: 800,
      classList: {
        add(x) {
          attrs[x] = true;
        },
      },
      setAttribute() {},
      insertBefore() {},
      append() {},
      remove() {},
      addEventListener(n, fn) {
        if (n === 'webglcontextlost') webglLost = fn;
      },
      getContext(kind) {
        return kind === '2d' ? context2d : gl;
      },
      toDataURL() {
        return 'data:image/png;base64,dGVzdA==';
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, width: 420, height: 800 };
      },
      setPointerCapture() {},
    };
  }
  const nodes = new Map();
  const doc = {
    hidden: false,
    querySelector(s) {
      if (!nodes.has(s)) nodes.set(s, el());
      return nodes.get(s);
    },
    createElement: el,
    addEventListener() {},
  };
  const browser = vm.createContext({
    console,
    atob,
    document: doc,
    MutationObserver: class {
      observe() {}
    },
    requestAnimationFrame(fn) {
      nextFrame = fn;
      return 1;
    },
    cancelAnimationFrame() {},
  });
  browser.window = browser;
  browser.devicePixelRatio = 2;
  browser.matchMedia = () => ({ matches: false });
  vm.runInContext(scene, browser);
  assert(browser.PetWorld, 'renderer initialized');
  assert(attrs['has-3d']);
  for (let i = 0; i < 180; i++) nextFrame(i * 16);
  browser.PetWorld.sync({
    name: '麦麦',
    working: true,
    placed: ['plant', 'rug', 'lamp', 'flowers', 'books', 'sofa'],
  });
  for (let i = 180; i < 800; i++) nextFrame(i * 16);
  assert.equal(browser.PetWorld.getState().mode, 'work');
  browser.PetWorld.act('eat');
  for (let i = 800; i < 1100; i++) nextFrame(i * 16);
  browser.PetWorld.preview('sofa');
  nextFrame(17600);
  browser.PetWorld.preview('roof_blue');
  nextFrame(17616);
  browser.PetWorld.preview('wall_mint');
  nextFrame(17632);
  browser.PetWorld.preview('coat_gray');
  nextFrame(17648);
  browser.PetWorld.preview(null);
  assert(browser.PetWorld.portal());
  for (let i = 1101; i < 2000; i++) nextFrame(i * 16);
  assert.equal(browser.PetWorld.getState().zone, 'inside');
  browser.PetWorld.preview('floor_oak');
  nextFrame(32016);
  browser.PetWorld.home();
  browser.PetWorld.reset();
  assert.equal(browser.PetWorld.getState().mode, 'idle');
  assert(draws > 1000);
  if (enhanced) {
    assert(uploaded > 60);
    assert(maps.has(512) && maps.has(64) && maps.has(256));
  } else assert.equal(uploaded, 10);
  let actionFrame = 2200;
  for (const action of ['jump', 'sit', 'eat', 'drink', 'bath']) {
    browser.PetWorld.reset();
    assert.equal(browser.PetWorld.act(action), true);
    for (let i = 0; i < 900 && browser.PetWorld.getState().mode !== action; i++)
      nextFrame(actionFrame++ * 16);
    assert.equal(browser.PetWorld.getState().mode, action);
    for (let i = 0; i < 60; i++) nextFrame(actionFrame++ * 16);
  }
  // Every catalogue item must resolve to an actual world/pet model and preserve live state.
  const catalog = require('../server/catalog.json').goods;
  browser.PetWorld.sync({
    name: '麦麦',
    working: false,
    placed: ['roof_blue', 'plant'],
    catalog,
  });
  const beforePhoto = JSON.stringify(browser.PetWorld.getState());
  for (const item of catalog) {
    if (enhanced && !['hat', 'coat', 'outfit'].includes(item.slot))
      assert(browser.PetWorld.getPreviewInfo(item.id).partCount > 0, item.id);
    const photo = browser.PetWorld.thumbnail(item.id);
    assert(photo?.startsWith('data:image/png'), item.id + ' thumbnail failed');
    assert.equal(JSON.stringify(browser.PetWorld.getState()), beforePhoto);
  }
  assert.equal(
    lastPhotoData[0],
    149,
    'WebGL photo rows must be flipped for the UI',
  );
  const reads = photoReads;
  browser.PetWorld.thumbnail('roof_blue');
  assert.equal(photoReads, reads, 'matching selection should reuse the photo');
  assert.equal(browser.PetWorld.thumbnail('missing-item'), null);
  assert.equal(
    browser.PetWorld.getPreviewInfo('rug').modelSource,
    'shared-prop',
  );
  assert.equal(
    browser.PetWorld.getPreviewInfo('coat_gray').modelSource,
    'shared-pet',
  );
  assert.equal(
    browser.PetWorld.getPreviewInfo('roof_blue').colors.d88f62,
    '7899ad',
  );
  nextFrame(actionFrame++ * 16);
  browser.PetWorld.dispose();
  console.log(
    'PASS: matrix inverse, A* routes and collision bounds, indoor/outdoor portals, clear door corridor, work/eat/play transitions, indoor return to work, procedural mesh data, 2000+ render frames, all decoration models, camera reset and disposal. Draws:',
    draws,
  );
}
