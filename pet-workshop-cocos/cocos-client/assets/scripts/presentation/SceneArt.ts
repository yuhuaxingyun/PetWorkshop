import { furnishRoom } from './LivingRoom';
/** Cocos presentation only: shared navigation, economy and saves stay unchanged. */
export interface ArtPiece {
  shape: string;
  c: string;
  m: number[];
  flat?: boolean;
  surface?: number;
  group?: string;
  texture?: string;
  door?: boolean;
  cut?: string;
}
type Triple = [number, number, number];
type MakePiece = (
  shape: string,
  color: string,
  position: Triple,
  scale: Triple,
  rotation?: Triple,
) => ArtPiece;

/** The same function receives effective equipment for both preview and placement. */
export function dressCourtyard(
  source: ArtPiece[],
  placed: string[],
  make: MakePiece,
): ArtPiece[] {
  const autumn = placed.includes('tree_autumn');
  const sage = placed.includes('ground_sage');
  const blueRoof = placed.includes('roof_blue');
  const pieces = fitBath(source, make)
    .filter((part) => !['tree', 'pond', 'ground'].includes(part.group || ''))
    .map((part) => {
      const out = { ...part };
      if (part.group === 'path') {
        const z = part.m[14];
        return {
          ...make(
            'softbox',
            part.c,
            [1.98 + 0.19 * Math.sin(z * 1.4), 0.005, z],
            [1.12, 0.025, 0.575],
            [0, 0.045 * Math.cos(z), 0],
          ),
          texture: 'stone',
          group: 'path',
        };
      }
      if (part.group === 'path') {
        out.texture = 'stone';
      } else if (part.group === 'house') {
        out.texture =
          part.surface === 5 ? 'roof' : part.surface === 1 ? 'wood' : 'plaster';
      } else if (part.group === 'fence') {
        out.texture = 'wood';
      }
      return out;
    });
  const add = (
    shape: string,
    color: string,
    position: Triple,
    scale: Triple,
    rotation: Triple = [0, 0, 0],
    texture = 'stone',
  ) => {
    const part = make(shape, color, position, scale, rotation);
    part.texture = texture;
    pieces.push(part);
    return part;
  };

  // A flush lawn continues beyond the fence. Keep the original navigation limits.
  const lawn = add(
    'box',
    sage ? '899479' : '879759',
    [0, -0.001, 0],
    [48, 0.002, 48],
    undefined,
    'lawn',
  );
  lawn.group = 'ground';
  const meadow = add(
    'box',
    sage ? '899479' : '879759',
    [0, -0.112, 0],
    [260, 0.22, 260],
    undefined,
    'grass',
  );
  meadow.group = 'ground';

  // The two roof halves share one curved tile mesh and a continuous ridge.
  for (const side of [-1, 1]) {
    add(
      'pantiles',
      blueRoof ? '78909b' : 'c99a76',
      [2.2 + side * 0.81, 2.893, -3],
      [1, 1, 1],
      [0, side < 0 ? Math.PI : 0, -0.54],
      'roof',
    );
  }
  for (let i = 0; i < 12; i++)
    add(
      'cyl',
      blueRoof ? '8198a0' : 'b68763',
      [2.2, 3.407, -4.49 + i * 0.27],
      [0.094, 0.29, 0.094],
      [Math.PI / 2, 0, 0],
      'roof',
    );
  // Stone foundation and timber lintel add scale without covering the entrance.
  for (let i = 0; i < 9; i++) {
    if (i >= 2 && i <= 5) continue;
    add(
      'softbox',
      i % 2 ? 'c8baa2' : 'bbaa91',
      [0.8 + i * 0.35, 0.16, -1.55],
      [0.32, 0.21, 0.17],
    );
  }
  add(
    'softbox',
    'ad8c69',
    [2.1, 1.96, -1.55],
    [1.08, 0.12, 0.16],
    [0, 0, 0],
    'wood',
  );

  const wall = placed.includes('house_pink') ? 'f0d0c6' : 'fff0ce';
  const frame = placed.includes('window_sage') ? '899e80' : '805637';
  add('gable', wall, [2.2, 2.49, -3], [1, 1, 1], undefined, 'plaster');
  for (const side of [-1, 1]) {
    const x = 2.2 + side * 1.46;
    for (const z of [-4.25, -1.75])
      add('box', '80573b', [x, 1.28, z], [0.13, 2.45, 0.14], undefined, 'wood');
    add('box', '80573b', [x, 2.25, -3], [0.15, 0.16, 2.94], undefined, 'wood');
    for (const z of [-3.56, -2.44]) {
      add('box', frame, [x, 1.34, z], [0.12, 1.27, 0.87], undefined, 'wood');
      add(
        'box',
        '648289',
        [x + side * 0.07, 1.35, z],
        [0.03, 1.08, 0.71],
      ).surface = 3;
      for (const y of [0.78, 1.35, 1.92])
        add('box', 'fff3d4', [x + side * 0.1, y, z], [0.07, 0.05, 0.78]);
      add('box', 'fff3d4', [x + side * 0.1, 1.35, z], [0.07, 1.15, 0.05]);
      add(
        'box',
        frame,
        [x + side * 0.09, 0.72, z],
        [0.28, 0.1, 0.98],
        undefined,
        'wood',
      );
    }
    for (const z of [-4.49, -1.51])
      add(
        'box',
        '785138',
        [2.2 + side * 0.8, 2.75, z],
        [1.98, 0.16, 0.13],
        [0, 0, -side * 0.54],
        'wood',
      );
  }
  for (const x of [1.58, 2.62])
    add('box', '795236', [x, 1, -1.6], [0.12, 2, 0.15], undefined, 'wood');
  for (let n = 0; n < 5; n++)
    add(
      'box',
      frame,
      [2.2, 2.58 + n * 0.073, -1.68],
      [0.51 - 0.065 * n, 0.04, 0.09],
      undefined,
      'wood',
    );
  for (let n = 0; n < 7; n++)
    add('box', 'a57454', [3.05, 3.0 + n * 0.11, -3.7], [0.44, 0.026, 0.45]);
  for (const [x, z, size, turn] of [
    [-3.5, -2.9, 1.05, 0],
    [4.1, 1.6, 0.78, 1.9],
    [-4.2, 3.5, 0.55, 4.2],
  ]) {
    const colors = autumn
      ? ['70462c', '9a4e22', 'ca732b', 'edaf46']
      : ['6e4930', '345b30', '618939', '9cba51'];
    ['trunk', 'shade', 'leaves', 'tips'].forEach((shape, i) => {
      add(
        shape,
        colors[i],
        [x, 0, z],
        [size, size, size],
        [0, turn, 0],
        i ? 'leaves' : 'wood',
      );
    });
  }
  const lotus = placed.includes('pond_lotus');
  add('shore', '967d56', [-3.3, 0, 1.5], [1, 1, 1]);
  for (const [shape, color] of [
    ['shallows', lotus ? '75bbae' : '78b7ae'],
    ['deep', lotus ? '317c73' : '376f76'],
  ]) {
    add(shape, color, [-3.3, 0, 1.5], [1, 1, 1], undefined, 'water').surface =
      3;
  }
  for (let i = 0; i < 31; i++) {
    const t = i * 2.4;
    const r =
      1 +
      0.105 * Math.sin(3 * t) +
      0.065 * Math.cos(5 * t) -
      0.04 * Math.sin(7 * t);
    const a = 0.108 + 0.065 * Math.sin(i * 7.5);
    add(
      'ball',
      ['908878', '777762', 'b9ae96'][i % 3],
      [-3.3 + 1.16 * r * Math.cos(t), 0.059, 1.5 + 0.91 * r * Math.sin(t)],
      [a * 1.5, a * 0.85, a],
      [0, -t, 0.24 * Math.cos(i)],
    );
  }
  for (let i = 0; i < 19; i++) {
    const t = i * 2.4;
    add(
      'cone',
      '587739',
      [-3.97 + 0.23 * Math.cos(t), 0.19, 1.04 + 0.12 * Math.sin(t)],
      [0.027, 0.38 + 0.24 * Math.cos(i), 0.018],
      [0.34 * Math.cos(t), 0, 0.36 * Math.sin(t)],
    );
  }
  for (let i = 0; i < (lotus ? 4 : 2); i++) {
    const x = -3.72 + i * 0.21,
      z = 1.72 + 0.18 * Math.sin(i * 4);
    add('ball', '659548', [x, 0.071, z], [0.146, 0.012, 0.115]);
    if (i % 2 === 0)
      for (let j = 0; j < 8; j++) {
        const t = (j * Math.PI) / 4;
        add(
          'ball',
          lotus ? 'f5a7bf' : 'fff2db',
          [x + 0.05 * Math.cos(t), 0.12, z + 0.05 * Math.sin(t)],
          [0.064, 0.026, 0.03],
          [0, -t, 0.54],
        );
      }
  }
  // Edge tufts avoid the existing walkable paths, care stations and doorway.
  for (let i = 0; i < 30; i++) {
    const angle = i * 2.39996;
    const radius = 4.7 + (i % 3) * 0.22;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (z < -3.9 || (x > 0.8 && x < 3.5 && z < 0)) continue;
    for (let blade = 0; blade < 3; blade++) {
      add(
        'cone',
        sage ? '759775' : '7c9d68',
        [x + blade * 0.065, 0.1, z],
        [0.055, 0.21 + blade * 0.035, 0.035],
        [0, angle, (blade - 1) * 0.25],
        'grass',
      );
    }
  }
  for (const x of [1.02, 3.25]) {
    add('box', frame, [x, 1.24, -1.62], [0.788, 1.72, 0.15], undefined, 'wood');
    add(
      'box',
      '749391',
      [x, 1.24, -1.53],
      [0.663, 1.564, 0.045],
      undefined,
      'glass',
    ).surface = 3;
    add(
      'box',
      frame,
      [x, 1.24, -1.493],
      [0.041, 1.57, 0.055],
      undefined,
      'wood',
    );
    for (const side of [-1, 1]) {
      add(
        'box',
        'ded6c1',
        [x + side * 0.264, 1.24, -1.5],
        [0.105, 1.55, 0.025],
        undefined,
        'linen',
      );
    }
    add(
      'box',
      frame,
      [x, 0.403, -1.52],
      [0.866, 0.074, 0.24],
      undefined,
      'wood',
    );
  }
  for (const x of [1.435, 2.79]) {
    add('box', '302f2b', [x, 1.68, -1.566], [0.047, 0.42, 0.052]);
    add('box', 'ffcf7d', [x, 1.6, -1.481], [0.139, 0.209, 0.139]).flat = true;
    for (const h of [1.48, 1.727])
      add('box', '302f2b', [x, h, -1.481], [0.185, 0.035, 0.185]);
    for (const dx of [-0.073, 0.073])
      add('box', '302f2b', [x + dx, 1.6, -1.411], [0.014, 0.22, 0.014]);
    add('cone', '322e27', [x, 1.8, -1.48], [0.139, 0.132, 0.139]);
  }
  // Porch boards and rails run only along the wings, outside the entry.
  for (const side of [-1, 1]) {
    const cx = 2.1 + side * 1.246;
    add(
      'box',
      '966e4c',
      [cx, 0.1, -1.247],
      [1.225, 0.17, 0.86],
      undefined,
      'boards',
    );
    for (let i = 0; i < 8; i++) {
      const x = cx - 0.56 + i * 0.16,
        w = i === 0 || i === 7 ? 0.077 : 0.033;
      add('box', 'f6f5ec', [x, 0.518, -0.875], [w, 0.692, w]);
    }
    for (const y of [0.24, 0.84])
      add('box', 'f9f7ee', [cx, y, -0.875], [1.23, 0.074, 0.091]);
    const x = cx + side * 0.66;
    add('cyl', 'a65b3c', [x, 0.196, -0.92], [0.243, 0.37, 0.243]);
    add('cyl', 'c17b51', [x, 0.373, -0.92], [0.263, 0.065, 0.263]);
    add(
      'fern',
      '426622',
      [x, 0.39, -0.92],
      [0.69, 0.71, 0.69],
      undefined,
      'leaves',
    );
  }
  for (const [x, z, r] of [
    [-0.3, -3.55, 1.14],
    [4.51, -2.1, 1.21],
    [4.74, -1.32, 0.69],
    [-4.54, -1.2, 0.84],
    [-3.93, 2.23, 0.5],
    [-2.49, 0.91, 0.39],
    [4.6, 2.48, 0.73],
    [-4.34, 3.2, 0.72],
  ]) {
    add('fern', '36602f', [x, 0, z], [r, r, r], undefined, 'leaves');
    add(
      'fern',
      '689342',
      [x, 0.016, z],
      [r * 0.83, r * 0.76, r * 0.83],
      [0, 1.6, 0],
      'leaves',
    );
  }
  addFeeder(pieces, make);
  return pieces
    .filter((p) => {
      if (
        ['8eb161', 'fff2c0', 'f3c4a6', 'e7c06c'].includes(p.c) &&
        p.m[12] > 1.1 &&
        p.m[12] < 2.7 &&
        p.m[14] > -1.5
      )
        return false;
      if (p.group !== 'house' || p.door) return true;
      if (p.m[14] > -1.69 && p.m[13] < 1.95) return false;
      if (p.m[14] > -1.42)
        return placed.includes('awning_coral') && p.m[13] > 2;

      return true;
    })
    .map(naturalFinish);
}

/** Deterministic tileable micro textures; no DOM/Canvas dependency on mini games. */
export function textureSize(kind: string) {
  return ['lawn', 'boards', 'view', 'roomFloor'].includes(kind)
    ? 512
    : ['walnut', 'weave', 'ikat', 'travertine', 'fur'].includes(kind)
      ? 256
      : ['wood', 'stone', 'roof', 'plaster', 'glaze', 'beech', 'water'].includes(
            kind,
          )
        ? 128
        : 64;
}

export function surfacePixels(
  kind: string,
  size = textureSize(kind),
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number) => {
    let value = Math.imul(x + 37, 374761393) ^ Math.imul(y + 91, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  };
  const noiseAt = (x: number, y: number, cells: number) => {
    const px = (x / size) * cells,
      py = (y / size) * cells;
    const ix = Math.floor(px),
      iy = Math.floor(py);
    const fx = px - ix,
      fy = py - iy;
    const sx = fx * fx * (3 - 2 * fx),
      sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix % cells, iy % cells),
      b = hash((ix + 1) % cells, iy % cells);
    const c = hash(ix % cells, (iy + 1) % cells),
      d = hash((ix + 1) % cells, (iy + 1) % cells);
    return ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy) * 2 - 1;
  };
  const anisoNoise = (x: number, y: number, cx: number, cy: number) => {
    const px = ((x % size) + size) % size / size * cx,
      py = ((y % size) + size) % size / size * cy;
    const ix = Math.floor(px),
      iy = Math.floor(py);
    const fx = px - ix,
      fy = py - iy;
    const sx = fx * fx * (3 - 2 * fx),
      sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix % cx, iy % cy),
      b = hash((ix + 1) % cx, iy % cy);
    const c = hash(ix % cx, (iy + 1) % cy),
      d = hash((ix + 1) % cx, (iy + 1) % cy);
    return ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy) * 2 - 1;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const noise = noiseAt(x, y, 8);
      const grain = hash(x, y) * 2 - 1;
      let shade = 245 + noise * 7;
      if (kind === 'wood')
        shade =
          238 +
          7 * Math.sin(u * 13 + noiseAt(x, y, 4) * 1.4 + Math.sin(v) * 0.53) +
          noise * 5 +
          grain * 2;
      if (kind === 'linen')
        shade = 243 + ((x % 4 < 2 ? -1 : 1) + (y % 4 < 2 ? -1 : 1)) * 3.5;
      if (kind === 'leaves') shade = 237 + noiseAt(x, y, 4) * 12 + grain * 3;
      if (kind === 'grass') shade = 216 + noiseAt(x, y, 6) * 4 + grain * 2.5;
      if (kind === 'roof') shade = 240 + Math.sin(v * 3) * 6 + noise * 5;
      if (kind === 'stone') shade = 241 + noise * 6 + grain * 2.5;
      if (kind === 'plaster') shade = 245 + noise * 4 + grain * 1.5;
      if (kind === 'glaze') shade = 250 + noise * 2.5 + grain * 1.2;
      if (kind === 'water') {
        const reflection = noiseAt(x, y, 3) * 10;
        shade =
          242 + reflection + 3 * Math.sin(v * 6 + noise * 2 + Math.sin(u));
      }

      let red = 0,
        blue = 0;
      if (kind === 'lawn') {
        const px = (x / size - 0.5) * 48,
          pz = (y / size - 0.5) * 48;
        const radial = Math.hypot(px, pz);
        const edgeBlend = Math.max(0, Math.min(1, (radial - 10) / 12));
        const smoothEdge = edgeBlend * edgeBlend * (3 - 2 * edgeBlend);
        const patch = noiseAt(x, y, 14) * 21 + noiseAt(x, y, 55) * 12;
        const innerShade = 222 + patch + grain * 9;
        const outerShade = 216 + grain * 3;
        shade = innerShade * (1 - smoothEdge) + outerShade * smoothEdge;
        red = -patch * 0.45 * (1 - smoothEdge);
        blue = patch * 0.32 * (1 - smoothEdge);
        // Diffuse contact darkening stays local to fixed garden features.
        for (const [cx, cz, rx, rz] of gardenContacts) {
          const radius = ((px - cx) / rx) ** 2 + ((pz - cz) / rz) ** 2;
          if (radius < 1) shade -= 68 * (1 - radius) ** 2;
        }
      }
      if (kind === 'boards' || kind === 'roomFloor') {
        const plank = Math.floor(x / 16);
        const length = 128,
          along = (y + Math.floor(hash(plank, 31) * length)) % length;
        const timber = hash(
          plank,
          Math.floor((y + Math.floor(hash(plank, 31) * length)) / length),
        );
        const fibre = Math.sin(
          x * 2.4 + noiseAt(x, y, 5) * 3 + Math.sin(v * 2 + plank),
        );
        shade = 201 + timber * 41 + grain * 5 + fibre * 8 + noise * 6;
        if (x % 16 === 0 || along === 0) shade *= 0.68;
        if (x % 16 === 1 || along === 1) shade += 9;
        blue = (timber - 0.5) * 14;
        shade -= Math.max(0, 1 - Math.min(x, y) / 17) * 55;
      }
      if (kind === 'fur') {
        const flow =
          anisoNoise(x, y, 6, 4) * 5 + anisoNoise(x, y, 12, 6) * 2;
        const wx = x + flow;
        const clump = anisoNoise(x, y, 8, 5);
        const tuft = anisoNoise(wx, y, 20, 8);
        const strand = anisoNoise(wx, y, 48, 10);
        const micro = anisoNoise(wx, y, 84, 16);
        shade =
          245 +
          clump * 4.5 +
          tuft * 3.5 +
          strand * 4.5 +
          micro * 2 +
          grain * 0.8;
        red = -clump * 1.0;
        blue = clump * 1.4 + strand * 1.0;
      }
      if (kind === 'glass') {
        const canopy = noiseAt(x, y, 7) + noiseAt(x, y, 24) * 0.36;
        shade =
          y < size * (0.44 + 0.22 * canopy)
            ? 228 + noise * 14
            : 108 + canopy * 51 + grain * 16;
        red = -16;
        blue = y < size * 0.42 ? 24 : -15;
      }
      if (kind === 'roomFloor') {
        // Diffuse occlusion around built-in furniture on the room floor.
        const px = (x / size - 0.5) * 7.4,
          pz = (y / size - 0.5) * 7;
        for (const [cx, cz, rx, rz] of floorContacts) {
          const falloff = ((px - cx) / rx) ** 4 + ((pz - cz) / rz) ** 4;
          if (falloff < 1) shade -= 61 * (1 - falloff) ** 2;
        }
        shade +=
          22 *
          Math.max(0, 1 - Math.abs(px - 1.8) * 0.58) *
          Math.max(0, 1 - (pz + 3.5) * 0.17);
      }
      if (kind === 'walnut') {
        const grainLine =
          v * 21 + 2 * noiseAt(x, y, 5) + 0.63 * Math.sin(2 * u + v);
        shade =
          211 +
          10 * Math.sin(grainLine) +
          7 * Math.sin(grainLine * 3) +
          noise * 16 +
          grain * 9;
        blue = -11;
      }
      if (kind === 'weave' || kind === 'ikat') {
        shade =
          229 + grain * 14 + noise * 7 + (x % 3 === 0 || y % 3 === 0 ? -11 : 4);
        if (
          kind === 'ikat' &&
          Math.sin(6 * u + 2 * Math.abs(Math.sin(3 * v)) + noise * 0.69) > 0
        )
          shade *= 0.18;
      }
      if (kind === 'travertine')
        shade =
          229 +
          12 * noise +
          grain * 7 +
          6 * Math.sin(v * 4 + noiseAt(x, y, 3) * 3);
      if (kind === 'view') {
        const sky = y / size;
        const leaf =
          noiseAt(x, y, 17) * 0.4 +
          noiseAt(x, y, 71) * 0.28 +
          noiseAt(x, y, 142) * 0.23 +
          grain * 0.09;
        const tree =
          Math.sin(u * 2) * 0.17 + noiseAt(x, y, 5) * 0.24 + leaf * 0.29;
        const foliage = Math.max(0, Math.min(1, (tree + 0.74 - sky) * 15));
        shade = 249 - foliage * (85 - 117 * leaf);
        red = -13 - 32 * foliage;
        blue = 17 - 61 * foliage;
      }
      if (kind === 'porcelain') shade = 253 + grain * 1.4;
      if (kind === 'spring') {
        const radius = Math.hypot(x / size - 0.5, y / size - 0.5);
        const glint = Math.exp(-((radius - 0.267) ** 2) * 1900);
        shade =
          243 +
          noise * 2 +
          glint * 10 -
          12 * Math.max(0, (radius - 0.285) * 29);
      }
      if (kind === 'kibble') shade = 203 + grain * 35 + noise * 15;
      if (kind === 'beech')
        shade =
          227 +
          Math.sin(u * 21 + noise * 0.8 + Math.sin(v) * 0.44) * 8 +
          grain * 6 +
          noise * 9;
      const index = (y * size + x) * 4;
      const byte = (value: number) =>
        Math.max(0, Math.min(255, Math.round(value)));
      data[index] = byte(shade + red);
      data[index + 1] = byte(shade);
      data[index + 2] = byte(shade + blue);
      data[index + 3] = 255;
    }
  }
  return data;
}

export function meshWithUVs(geometry: {
  positions: number[];
  normals: number[];
}) {
  const { positions, normals } = geometry;
  const uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2];
    const nx = Math.abs(normals[i]),
      ny = Math.abs(normals[i + 1]),
      nz = Math.abs(normals[i + 2]);
    if (ny >= nx && ny >= nz) uvs.push(x + 0.5, z + 0.5);
    else if (nx >= nz) uvs.push(z + 0.5, y + 0.5);
    else uvs.push(x + 0.5, y + 0.5);
  }
  return { positions, normals, uvs };
}

/** Gently uneven silhouette; the navigation boundary remains the original circle. */
export function islandGeometry(geometry: {
  positions: number[];
  normals: number[];
}) {
  const positions = [...geometry.positions];
  for (let i = 0; i < positions.length; i += 3) {
    const angle = Math.atan2(positions[i + 2], positions[i]);
    const radius =
      1 + Math.sin(angle * 5) * 0.012 + Math.cos(angle * 3) * 0.009;
    positions[i] *= radius;
    positions[i + 2] *= radius;
  }
  return { positions, normals: [...geometry.normals] };
}

export function fitBath(source: ArtPiece[], make: MakePiece) {
  const body = source.find((p) => p.group === 'bath');
  if (!body) return source;
  const pieces = source.filter((p) => p.group !== 'bath');
  const x = body.m[12],
    z = body.m[14];
  const sx = 1.22,
    sy = 1.15,
    sz = 1.55;
  for (const [shape, c] of [
    ['enamel', 'fffaf0'],
    ['water', '85cbd7'],
    ['tap', 'ce9e55'],
  ]) {
    const part = make(shape, c, [x, 0, z], [sx, sy, sz]);
    part.texture = shape === 'water' ? 'water' : 'plaster';
    part.surface = shape === 'tap' ? 4 : 3;
    pieces.push(part);
  }
  for (const dx of [-0.29 * sx, 0.29 * sx])
    for (const dz of [-0.18 * sz, 0.18 * sz]) {
      const foot = make(
        'ball',
        'a67842',
        [x + dx, 0.068 * sy, z + dz],
        [0.071 * sx, 0.077 * sy, 0.065 * sz],
      );
      foot.surface = 4;
      pieces.push(foot);
    }
  return pieces;
}
export { naturalMeshes } from './NaturalMeshes';

const floorContacts = [
  [-3.25, 1.05, 0.54, 1.72],
  [-2.15, -1.25, 1.39, 0.73],
  [2.66, -0.64, 0.87, 1.65],
  [-2.28, 2.57, 1.22, 1.32],
  [0.72, 1.81, 1, 0.51],
];
const gardenContacts = [
  [-1.2, 1.81, 1, 0.51],
  [-3.5, -2.9, 1.95, 1.88],
  [4.1, 1.6, 1.5, 1.44],
  [-4.2, 3.5, 1.04, 1.08],
  [2.2, -3, 2.65, 2.42],
  [-3.3, 1.5, 1.87, 1.49],
  [-1.7, -1.6, 1.86, 0.95],
  [2.65, 2.5, 1.12, 1.07],
];

// Resolve finishes after equipment recoloring, keeping every original item ID.
const finishes: Record<string, string> = {
  fff0ce: 'dbd4c5',
  f0d0c6: 'caa79b',
  d88f62: '80402b',
  e7a16f: '995034',
  c78664: '904a36',
  d59673: 'a65b40',
  cc8c69: '995238',
  e1ac84: 'b56a4c',
  efbc89: 'a76343',
  d5ad83: '995d44',
  e8c49c: 'ae866c',
  d8b57e: '94887b',
  '80573b': '674331',
  '785138': '53392d',
  '805637': '684636',
  '795236': '54392d',
  '98b98b': '526454',
  fff2cc: 'e0d8c7',
  '89ad80': '425846',
  '8cb2bf': '526d7a',
  '648289': '425862',
  b5d8d4: '566d76',
  badbdd: '71878e',
  c6e2dc: '60767e',
  fff0ca: 'a18870',
  ead7ab: '93765c',
  e8d4a1: 'ada698',
  eee0bd: 'd2cabb',
  '345b30': '273f2a',
  '618939': '486438',
  '9cba51': '7c9149',
  '6e4930': '564032',
  '78b7ae': '7c9586',
  '376f76': '405f5a',
  '75bbae': '809e91',
  '317c73': '38635b',
  '85cbd7': 'a3bdbb',
  '8ac8df': '799aa3',
  fffaf0: 'ebece8',
  ce9e55: 'a88753',
  efe4cc: 'e4e1d9',
  e8dcc4: 'dad8d1',
  cbe0d2: 'b7c6bf',
  bdd5c8: 'acbdb2',
  b6c5a1: 'e3dfd4',
  bd9c73: '805c41',
  e8d5ac: 'ae825c',
  b49467: '734e35',
  d2b78a: '9a704d',
  d2b687: '79553a',
  '9bb29c': '718078',
  '89a68d': '505f58',
  '9ebba0': '758479',
  '8ca98d': '526358',
  e9d7b6: 'c5b59e',
  a5b89c: '777e71',
  f5ebd3: 'e8e4dc',
  cf9e78: '9c6146',
  f5dca4: 'b98f5d',
  '91b9c1': '728389',
  a1b5a0: '71533d',
  c6b88e: '8d725a',
  fff6da: 'f0ede6',
  fff2ce: 'e4dfd4',
};
export function naturalFinish(part: ArtPiece): ArtPiece {
  const c = finishes[part.c] || part.c;
  const texture =
    part.surface === 3 &&
    !['glass', 'water', 'porcelain', 'spring'].includes(part.texture || '')
      ? 'glaze'
      : part.texture;
  if (part.door && part.shape === 'box') {
    const base = part.c === '89ad80';
    const width = Math.hypot(part.m[0], part.m[2]);
    return {
      ...part,
      c:
        width > 0.5
          ? base
            ? '714425'
            : '3f5865'
          : width > 0.3
            ? base
              ? '9b6942'
              : '678395'
            : base
              ? '885533'
              : '526d7a',
      texture: 'wood',
    };
  }
  return { ...part, c, texture };
}

export function dressRoom(
  source: ArtPiece[],
  placed: string[],
  make: MakePiece,
) {
  // Keep care objects, threshold and the equipped pet bed at their navigation anchors.
  const pieces = fitBath(
    source.filter((p) =>
      ['eat', 'drink', 'bath', 'bed'].includes(p.group || ''),
    ),
    make,
  );
  furnishRoom(pieces, placed, make);
  addFeeder(pieces, make);
  return pieces.map(naturalFinish);
}

// Omit the legacy opaque spheres above the chimney.
export function sceneMotion(parts: ArtPiece[], zone: string) {
  return parts.filter(
    (p) =>
      !(
        zone === 'yard' &&
        p.shape === 'ball' &&
        p.m[13] > 3.79 &&
        Math.abs(p.m[12] - 3.05) < 0.55 &&
        Math.abs(p.m[14] + 3.7) < 0.5
      ),
  );
}

function addFeeder(pieces: ArtPiece[], make: MakePiece) {
  const food = pieces.find((p) => p.group === 'eat');
  const drink = pieces.find((p) => p.group === 'drink');
  if (!food || !drink) return;
  const [x, y, z] = food.m.slice(12, 15);
  const centre = (x + drink.m[12]) / 2;
  function add(
    shape: string,
    c: string,
    position: Triple,
    size: Triple,
    texture: string,
    group: string,
  ) {
    const part = make(shape, c, position, size);
    part.texture = texture;
    part.group = group;
    pieces.push(part);
    return part;
  }
  for (const bowl of [food, drink]) {
    const loc: Triple = [bowl.m[12], y, z];
    add('mark', '37261e', loc, [1, 1, 1], 'porcelain', bowl.group!);
    if (bowl === food) {
      add(
        'cyl',
        '80512f',
        [x, y + 0.177, z],
        [0.303, 0.083, 0.303],
        'kibble',
        'eat',
      );
      for (const [shape, c] of [
        ['malt', '96623e'],
        ['oat', 'bd8a56'],
        ['rye', '74482d'],
      ]) {
        add(shape, c, loc, [1, 1, 1], 'kibble', 'eat');
      }
    } else {
      add('pool', 'cfdfdf', loc, [1, 1, 1], 'spring', 'drink').surface = 3;
      add('fish', '465554', loc, [1, 1, 1], 'porcelain', 'drink');
    }
  }
  const wood = (dx: number, dy: number, dz: number, size: Triple) =>
    add(
      'softbox',
      'd4a46f',
      [centre + dx, y + dy, z + dz],
      size,
      'beech',
      'stand',
    );
  for (const dz of [-0.185, 0.185]) wood(0, 0.037, dz, [1.59, 0.074, 0.087]);
  for (const dx of [-0.4, 0.4]) wood(dx, 0.039, 0, [0.097, 0.078, 0.6]);
  for (const dx of [-0.775, 0, 0.775]) wood(dx, 0.113, 0, [0.078, 0.226, 0.56]);
}
