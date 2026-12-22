'use strict';
// Offline geometry review, not a Creator screenshot or release-build proof.
const fs = require('node:fs');
const zlib = require('node:zlib');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { createWorld } = require(
  path.join(root, '.local-test/cocos/domain/WorldKernel.js'),
);
const {
  naturalMeshes,
  dressRoom,
  sceneMotion,
  naturalFinish,
  dressCourtyard,
  islandGeometry,
  meshWithUVs,
  surfacePixels,
} = require(path.join(root, '.local-test/cocos/presentation/SceneArt.js'));
const catalog = require(path.join(root, 'server/catalog.json'));
const world = createWorld();
world.sync({
  name: '麦麦',
  placed: [],
  catalog: catalog.goods,
  workStart: null,
});
Object.assign(world.meshes, naturalMeshes());
world.meshes.island = islandGeometry(world.meshes.cyl);
const frame = world.tick(0);
const y = 0.48,
  e = 0.68;
const light = [-0.45, 0.79, 0.42];
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const normal = (v) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};
const textures = new Map();
function geometry(pieces, enhanced) {
  const triangles = [];
  for (const piece of pieces) {
    const mesh = meshWithUVs(world.meshes[piece.shape]);
    const m = piece.m;
    const transform = (x, y, z) => [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    ];
    const color = piece.c.match(/../g).map((v) => parseInt(v, 16));
    const kind =
      piece.texture ||
      (piece.surface === 1
        ? 'wood'
        : piece.surface === 2
          ? 'linen'
          : 'plaster');
    if (!textures.has(kind)) textures.set(kind, surfacePixels(kind));
    for (let i = 0; i < mesh.positions.length; i += 9) {
      const vertices = [],
        normals = [],
        uvs = [];
      for (let j = 0; j < 3; j++) {
        const k = i + j * 3;
        vertices.push(transform(...mesh.positions.slice(k, k + 3)));
        const n = mesh.normals.slice(k, k + 3);
        const lengthSquared = [0, 4, 8].map(
          (k) => m[k] ** 2 + m[k + 1] ** 2 + m[k + 2] ** 2,
        );
        normals.push(
          normal(
            [0, 1, 2].map(
              (row) =>
                (n[0] * m[row]) / lengthSquared[0] +
                (n[1] * m[row + 4]) / lengthSquared[1] +
                (n[2] * m[row + 8]) / lengthSquared[2],
            ),
          ),
        );
        uvs.push(mesh.uvs.slice((k / 3) * 2, (k / 3) * 2 + 2));
      }
      triangles.push({
        vertices,
        normals,
        color,
        uvs,
        flat: piece.flat,
        kind,
        cut: piece.cut,
        texture: enhanced ? textures.get(kind) : null,
      });
    }
  }
  return triangles;
}
function render(
  triangles,
  focus = null,
  scale = 58,
  azimuth = y,
  tilt = e,
  eye = null,
) {
  const right = [Math.cos(azimuth), 0, -Math.sin(azimuth)];
  const up = [
    -Math.sin(azimuth) * Math.sin(tilt),
    Math.cos(tilt),
    -Math.cos(azimuth) * Math.sin(tilt),
  ];
  const forward = [
    Math.sin(azimuth) * Math.cos(tilt),
    Math.sin(tilt),
    Math.cos(azimuth) * Math.cos(tilt),
  ];
  const width = 960,
    height = 744;
  const data = Buffer.alloc(width * height * 4);
  const depth = new Float32Array(width * height).fill(-Infinity);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 219;
    data[i * 4 + 1] = 222;
    data[i * 4 + 2] = 211;
    data[i * 4 + 3] = 255;
  }
  const depthOf = (p) => dot(eye, forward) - dot(p, forward);
  const project = eye
    ? (p) => {
        const distance = depthOf(p);
        return [
          width / 2 + ((dot(p, right) - dot(eye, right)) * scale) / distance,
          height / 2 - ((dot(p, up) - dot(eye, up)) * scale) / distance,
          1 / distance,
        ];
      }
    : (p) => [
        width / 2 + (dot(p, right) - (focus ? dot(focus, right) : 0)) * scale,
        height / 2 - (dot(p, up) - (focus ? dot(focus, up) : 0.4)) * scale,
        dot(p, forward),
      ];
  // Orthographic light-space depth pass for the offline comparison.
  const lightMap = new Float32Array(width * height).fill(-Infinity);
  const fromSun = (p) => [
    width / 2 + (p[0] - (p[1] * light[0]) / light[1]) * 56,
    height / 2 + (p[2] - (p[1] * light[2]) / light[1]) * 56,
    p[1],
  ];
  for (const shadowPass of [true, false]) {
    const buffer = shadowPass ? lightMap : depth;
    const queue = triangles.slice();
    for (const triangle of queue) {
      if (shadowPass && (triangle.cut === 'ceiling' || triangle.flat)) continue;
      if (
        eye &&
        !shadowPass &&
        !triangle.clipped &&
        triangle.vertices.some((p) => depthOf(p) < 0.08)
      ) {
        const polygon = [];
        for (let i = 0; i < 3; i++) {
          const j = (i + 1) % 3,
            a = depthOf(triangle.vertices[i]),
            b = depthOf(triangle.vertices[j]);
          if (a >= 0.08) polygon.push([i, j, 0]);
          if (a >= 0.08 !== b >= 0.08)
            polygon.push([i, j, (0.08 - a) / (b - a)]);
        }
        for (let k = 2; k < polygon.length; k++) {
          const clipped = { ...triangle, clipped: true };
          for (const key of ['vertices', 'normals', 'uvs']) {
            clipped[key] = [polygon[0], polygon[k - 1], polygon[k]].map(
              ([a, b, t]) =>
                triangle[key][a].map(
                  (v, j) => v * (1 - t) + triangle[key][b][j] * t,
                ),
            );
          }
          queue.push(clipped);
        }
        continue;
      }
      const v = triangle.vertices.map(shadowPass ? fromSun : project);
      const [a, b, c] = v;
      const denominator =
        (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(denominator) < 0.00001) continue;
      const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let py = minY; py <= maxY; py++)
        for (let px = minX; px <= maxX; px++) {
          const w0 =
            ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) /
            denominator;
          const w1 =
            ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) /
            denominator;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const index = py * width + px;
          const distance = w0 * a[2] + w1 * b[2] + w2 * c[2];
          if (distance <= buffer[index]) continue;
          buffer[index] = distance;
          if (shadowPass) continue;
          const weights = eye
            ? [
                (w0 * a[2]) / distance,
                (w1 * b[2]) / distance,
                (w2 * c[2]) / distance,
              ]
            : [w0, w1, w2];
          const n = normal(
            [0, 1, 2].map((axis) =>
              dot(
                weights,
                triangle.normals.map((v) => v[axis]),
              ),
            ),
          );
          const point = [0, 1, 2].map(
            (axis) =>
              triangle.vertices[0][axis] * weights[0] +
              triangle.vertices[1][axis] * weights[1] +
              triangle.vertices[2][axis] * weights[2],
          );
          const [sx, sy, h] = fromSun(point);
          let shadow = 0;
          if (sx > 1 && sx < width - 2 && sy > 1 && sy < height - 2) {
            for (let j = -1; j <= 1; j++)
              for (let i = -1; i <= 1; i++) {
                if (
                  lightMap[(Math.round(sy) + j) * width + Math.round(sx) + i] >
                  h + 0.045
                )
                  shadow += 1 / 9;
              }
          }
          const brightness = triangle.flat
            ? 1
            : 0.65 + 0.46 * Math.max(0, dot(n, light)) * (1 - shadow * 0.94);
          let offset = -1;
          if (
            triangle.texture &&
            (!triangle.flat || triangle.kind === 'view')
          ) {
            const uv = [0, 1].map((axis) =>
              dot(
                weights,
                triangle.uvs.map((v) => v[axis]),
              ),
            );
            const size = Math.sqrt(triangle.texture.length / 4);
            const tx = ((Math.floor(uv[0] * size) % size) + size) % size;
            const ty = ((Math.floor(uv[1] * size) % size) + size) % size;
            offset = (ty * size + tx) * 4;
          }
          for (let channel = 0; channel < 3; channel++)
            data[index * 4 + channel] = Math.min(
              255,
              triangle.color[channel] *
                brightness *
                (offset < 0 ? 1 : triangle.texture[offset + channel] / 255),
            );
        }
    }
  }
  return png(width, height, data);
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(kind, content) {
  const name = Buffer.from(kind),
    body = Buffer.concat([name, content]);
  let crc = 0xffffffff;
  for (const value of body) crc = crcTable[(crc ^ value) & 255] ^ (crc >>> 8);
  const start = Buffer.alloc(4),
    end = Buffer.alloc(4);
  start.writeUInt32BE(content.length);
  end.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([start, body, end]);
}
function png(width, height, data) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = [];
  for (let y = 0; y < height; y++)
    rows.push(
      Buffer.from([0]),
      data.subarray(y * width * 4, (y + 1) * width * 4),
    );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const out = path.join(root, 'docs/prototypes');
fs.writeFileSync(
  path.join(out, 'cocos-model-before.png'),
  render(geometry([...frame.statics, ...frame.dynamic], false)),
);

const models = dressCourtyard(frame.statics, [], world.piece);
fs.writeFileSync(
  path.join(out, 'cocos-model-refined.png'),
  render(
    geometry(
      [...models, ...sceneMotion(frame.dynamic, frame.zone).map(naturalFinish)],
      true,
    ),
  ),
);
for (const [name, focus, scale, radius] of [
  ['tree', [-3.5, 2, -2.9], 150, 1.3],
  ['house', [2.2, 1.95, -2.6], 142, 3.1],
  ['pond', [-3.3, 0.12, 1.5], 290, 1.42],
  ['bath', [2.65, 0.46, 2.5], 480, 0.69],
]) {
  const selected = models
    .filter((p) => p.group !== 'ground' && p.group !== 'fence')
    .filter((p) => Math.hypot(p.m[12] - focus[0], p.m[14] - focus[2]) < radius);
  fs.writeFileSync(
    path.join(out, 'detail-' + name + '.png'),
    render(
      geometry(selected, true),
      focus,
      scale,
      name === 'house' ? 0.29 : y,
      name === 'house' ? 0.24 : e,
    ),
  );
}

const portrait = createWorld();
portrait.sync({
  name: '麦麦',
  placed: [],
  catalog: catalog.goods,
  workStart: null,
});
portrait.brain.yaw = 0;
portrait.brain.mode = 'sit';
portrait.brain.timer = 2;
portrait.brain.modeTime = 1;
const cat = portrait.tick(0).dynamic.filter((p) => p.group === 'companion');
fs.writeFileSync(
  path.join(out, 'detail-companion.png'),
  render(
    geometry(cat, true),
    [portrait.brain.x, 0.8, portrait.brain.z],
    398,
    0.12,
    0.135,
  ),
);
world.brain.setZone('inside');
const room = world.tick(0);
const interior = dressRoom(room.statics, [], world.piece);
fs.writeFileSync(
  path.join(out, 'cocos-interior.png'),
  render(
    geometry(
      [
        ...interior.filter(
          (p) => !['ceiling', 'front', 'right'].includes(p.cut),
        ),
        ...room.dynamic.map(naturalFinish),
      ],
      true,
    ),
    [0, 1.35, 0],
    80,
  ),
);

const exportModel = require('./export-glb.cjs');
const art = require(
  path.join(root, '.local-test/cocos/presentation/SceneArt.js'),
);
const assets = path.join(root, 'docs/models');
fs.mkdirSync(assets, { recursive: true });
exportModel(
  path.join(assets, 'white-cat.glb'),
  cat,
  [portrait.brain.x, 0, portrait.brain.z],
  world.meshes,
  art,
  png,
);
const cottage = models.filter(
  (p) =>
    p.group !== 'ground' &&
    p.group !== 'path' &&
    p.group !== 'fence' &&
    p.m[12] > 0.1 &&
    p.m[12] < 4.35 &&
    p.m[14] < -0.65,
);
exportModel(
  path.join(assets, 'garden-cottage.glb'),
  cottage,
  [2.2, 0, -3],
  world.meshes,
  art,
  png,
);

const living = geometry(
  interior.filter((p) => p.cut !== 'front'),
  true,
);
fs.writeFileSync(
  path.join(out, 'living-eye.png'),
  render(living, null, 610, 0.46, 0.1, [2.19, 1.52, 3.31]),
);
exportModel(
  path.join(assets, 'living-room.glb'),
  interior.filter((p) => !['ceiling', 'front', 'right'].includes(p.cut)),
  [0, 0, 0],
  world.meshes,
  art,
  png,
);
for (const group of ['sectional', 'media', 'dining', 'coffee']) {
  exportModel(
    path.join(assets, group + '.glb'),
    interior.filter((p) => p.group === group),
    [0, 0, 0],
    world.meshes,
    art,
    png,
  );
}
exportModel(
  path.join(assets, 'living-full.glb'),
  interior,
  [0, 0, 0],
  world.meshes,
  art,
  png,
);

const feeder = models.filter((p) =>
  ['eat', 'drink', 'stand'].includes(p.group),
);
const centre = [
  (world.stations.yard.eat.x + world.stations.yard.drink.x) / 2,
  0,
  world.stations.yard.eat.bowlZ,
];
const board = world.piece(
  'box',
  'c39469',
  [centre[0], -0.055, centre[2]],
  [3.8, 0.11, 3.8],
);
board.texture = 'boards';
fs.writeFileSync(
  path.join(out, 'detail-feeder.png'),
  render(
    geometry([...feeder, board], true),
    [centre[0], 0.205, centre[2]],
    493,
    0.43,
    0.63,
  ),
);
for (const [name, selection, origin] of [
  ['cat-feeder', feeder, centre],
  [
    'food-bowl',
    feeder.filter((p) => p.group === 'eat'),
    [world.stations.yard.eat.x, 0.058, centre[2]],
  ],
  [
    'water-bowl',
    feeder.filter((p) => p.group === 'drink'),
    [world.stations.yard.drink.x, 0.058, centre[2]],
  ],
])
  exportModel(
    path.join(assets, name + '.glb'),
    selection,
    origin,
    world.meshes,
    art,
    png,
  );
