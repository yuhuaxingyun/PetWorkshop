'use strict';
const fs = require('node:fs');

// Reuse geometry accessors across nodes. Each file embeds its PNG textures.
module.exports = function exportModel(file, pieces, origin, meshes, art, png) {
  const doc = {
    asset: { version: '2.0', generator: 'Little Paw Days' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    images: [],
    textures: [],
  };
  const chunks = [];
  let offset = 0;
  function append(bytes, target) {
    const id =
      doc.bufferViews.push({
        buffer: 0,
        byteOffset: offset,
        byteLength: bytes.length,
        target,
      }) - 1;
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    offset += bytes.length + pad;
    return id;
  }
  function floats(values, width) {
    const data = Float32Array.from(values);
    const min = Array(width).fill(Infinity),
      max = Array(width).fill(-Infinity);
    data.forEach((v, i) => {
      if (!Number.isFinite(v)) throw Error('Invalid mesh data');
      min[i % width] = Math.min(min[i % width], v);
      max[i % width] = Math.max(max[i % width], v);
    });
    return (
      doc.accessors.push({
        bufferView: append(Buffer.from(data.buffer), 34962),
        componentType: 5126,
        count: data.length / width,
        type: 'VEC' + width,
        min,
        max,
      }) - 1
    );
  }
  const shapes = new Map(),
    maps = new Map(),
    materials = new Map(),
    instances = new Map();
  for (const p of pieces) {
    if (!shapes.has(p.shape)) {
      const g = art.meshWithUVs(meshes[p.shape]);
      shapes.set(p.shape, {
        POSITION: floats(g.positions, 3),
        NORMAL: floats(g.normals, 3),
        TEXCOORD_0: floats(g.uvs, 2),
      });
    }
    const kind =
      p.texture ||
      { 1: 'wood', 2: 'linen', 3: 'glaze', 5: 'roof' }[p.surface] ||
      'plaster';
    if (!maps.has(kind)) {
      const pixels = art.surfacePixels(kind);
      const size = Math.sqrt(pixels.length / 4);
      const source =
        doc.images.push({
          name: kind,
          mimeType: 'image/png',
          bufferView: append(png(size, size, Buffer.from(pixels))),
        }) - 1;
      maps.set(kind, doc.textures.push({ source }) - 1);
    }
    const key = [kind, p.c, p.surface].join('-');
    if (!materials.has(key)) {
      const rgb = p.c
        .match(/../g)
        .map((c) => Math.pow(parseInt(c, 16) / 255, 2.2));
      materials.set(
        key,
        doc.materials.push({
          name: key,
          doubleSided: true,
          pbrMetallicRoughness: {
            baseColorFactor: [...rgb, 1],
            baseColorTexture: { index: maps.get(kind) },
            metallicFactor: p.surface === 4 ? 0.65 : 0,
            roughnessFactor: p.surface === 3 ? 0.23 : 0.79,
          },
        }) - 1,
      );
    }
    const variant = p.shape + key;
    if (!instances.has(variant))
      instances.set(
        variant,
        doc.meshes.push({
          name: p.shape,
          primitives: [
            { attributes: shapes.get(p.shape), material: materials.get(key) },
          ],
        }) - 1,
      );
    const matrix = Array.from(p.m);
    origin.forEach((x, i) => (matrix[12 + i] -= x));
    doc.scenes[0].nodes.push(
      doc.nodes.push({ name: p.shape, mesh: instances.get(variant), matrix }) -
        1,
    );
  }
  doc.buffers.push({ byteLength: offset });
  const json = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.concat([
    json,
    Buffer.alloc((4 - (json.length % 4)) % 4, 32),
  ]);
  const words = (...values) => Buffer.from(Uint32Array.from(values).buffer);
  fs.writeFileSync(
    file,
    Buffer.concat([
      words(
        0x46546c67,
        2,
        28 + padded.length + offset,
        padded.length,
        0x4e4f534a,
      ),
      padded,
      words(offset, 0x004e4942),
      ...chunks,
    ]),
  );
};
