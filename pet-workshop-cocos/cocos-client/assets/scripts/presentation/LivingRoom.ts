import type { ArtPiece } from './SceneArt';
type V = [number, number, number];
type Model = (
  shape: string,
  color: string,
  position: V,
  size: V,
  rotation?: V,
) => ArtPiece;

/** Living room coordinates in metres, with the entry facing the glazed rear wall. */
export function furnishRoom(parts: ArtPiece[], ids: string[], make: Model) {
  const walnut = '99633f',
    ebony = '302d29',
    brass = 'bb9762',
    ivory = 'f1ece1';
  const wall = ids.includes('wall_mint') ? 'c4d5c8' : 'e9e5da';
  const rose = ids.includes('sofa_rose');
  const cloth = rose ? 'c3908c' : 'afa79b',
    welt = rose ? '865956' : '81786c';
  let group = 'shell';
  function put(
    c: string,
    pos: V,
    size: V,
    texture = 'walnut',
    shape = 'box',
    rot: V = [0, 0, 0],
    cut?: string,
  ) {
    const part = make(shape, c, pos, size, rot);
    part.group = group;
    part.texture = texture;
    part.cut = cut;
    if (texture === 'glaze') part.surface = 3;
    if (texture === 'metal') part.surface = 4;
    if (texture === 'view' || texture === 'bulb') part.flat = true;
    parts.push(part);
    return part;
  }
  const floor = put(
    ids.includes('floor_oak') ? 'a47755' : 'd1b697',
    [0, -0.068, 0],
    [7.4, 0.2, 7],
    'roomFloor',
  );
  floor.group = 'ground';
  // Fixed plinth, cutaway wall caps, and a clear opening at the exit.
  put('604536', [0, -0.222, 0], [7.53, 0.126, 7.13]);
  put('927250', [0, -0.152, 0], [7.55, 0.045, 7.15]);
  for (const side of [-1, 1]) {
    const x = side * 3.66;
    put(wall, [x, 0.163, 0], [0.148, 0.28, 7.03], 'plaster');
    put('956e4a', [x, 0.315, 0], [0.173, 0.047, 7.06]);
    const cx = side * 2.264;
    put(wall, [cx, 0.163, 3.46], [2.92, 0.28, 0.145], 'plaster');
    put('956e4a', [cx, 0.315, 3.46], [2.93, 0.047, 0.166]);
    put(
      wall,
      [cx, 1.685, 3.46],
      [2.92, 2.77, 0.145],
      'plaster',
      'box',
      undefined,
      'front',
    );
    put(
      '80593b',
      [side * 0.814, 1.13, 3.46],
      [0.089, 2.23, 0.172],
      'walnut',
      'box',
      undefined,
      'front',
    );
    put('80593b', [side * 0.814, 0.197, 3.46], [0.11, 0.345, 0.18]);
  }
  put(
    wall,
    [0, 2.65, 3.46],
    [1.63, 0.84, 0.145],
    'plaster',
    'box',
    undefined,
    'front',
  );
  put(
    wall,
    [3.66, 1.685, 0],
    [0.148, 2.77, 7.03],
    'plaster',
    'box',
    undefined,
    'right',
  );
  put(wall, [0, 0.155, -3.473], [7.34, 0.255, 0.135], 'plaster');
  put('956e4a', [0, 0.294, -3.473], [7.34, 0.043, 0.164]);
  put('785739', [0, 0.045, 3.365], [1.54, 0.077, 0.26]);

  put(
    wall,
    [-3.65, 1.54, 0],
    [0.16, 3.08, 7],
    'plaster',
    'box',
    undefined,
    'left',
  );
  function back(
    c: string,
    x: number,
    y: number,
    w: number,
    h: number,
    z = -3.47,
    depth = 0.14,
    tex = 'plaster',
  ) {
    return put(c, [x, y, z], [w, h, depth], tex, 'box', undefined, 'back');
  }
  back(wall, 0, 2.92, 7.4, 0.32);
  back(wall, 0, 0.09, 7.4, 0.18);
  for (const x of [-3.48, 0, 3.48]) back(wall, x, 1.48, 0.43, 2.72);
  for (const x of [-1.73, 1.73]) {
    back('ffffff', x, 1.47, 3.06, 2.6, -3.55, 0.02, 'view');
    for (const dx of [-1.5, 0, 1.5])
      back('343a38', x + dx, 1.48, 0.06, 2.62, -3.39, 0.12, 'metal');
    for (const y of [0.2, 1.02, 2.42, 2.74])
      back('353b39', x, y, 3.06, 0.057, -3.39, 0.12, 'metal');
    back('dedacf', x, 0.17, 3.15, 0.07, -3.34, 0.26, 'travertine');
    for (const side of [-1, 1]) {
      put(
        'e2d7c3',
        [x + side * 1.285, 1.45, -3.105],
        [0.59, 2.76, 0.177],
        'linen',
        'drape',
        undefined,
        'back',
      );
    }
  }
  put(
    ebony,
    [0, 2.868, -3.116],
    [0.022, 7.04, 0.022],
    'metal',
    'cyl',
    [0, 0, Math.PI / 2],
    'back',
  );
  for (const y of [0.108, 2.946]) {
    put(
      ivory,
      [-3.536, y, 0],
      [0.095, 0.144, 7],
      'plaster',
      'box',
      undefined,
      'left',
    );
    back(ivory, 0, y, 7.33, 0.14, -3.31, 0.16);
  }
  // Show the recessed ceiling only at eye level.
  put(
    'eeeae1',
    [0, 3.12, 0],
    [7.4, 0.12, 7],
    'plaster',
    'box',
    undefined,
    'ceiling',
  );
  for (const side of [-1, 1]) {
    put(
      'f8f5ed',
      [side * 3.36, 2.972, 0],
      [0.62, 0.17, 7],
      'plaster',
      'box',
      undefined,
      'ceiling',
    );
    for (let i = 0; i < 5; i++)
      put(
        'fff6d9',
        [side * 3.32, 2.88, -2.65 + i * 1.32],
        [0.063, 0.018, 0.063],
        'bulb',
        'cyl',
        undefined,
        'ceiling',
      );
  }
  for (const [x, z, r] of [
    [0.18, 0.35, 0.41],
    [0.69, 0.23, 0.27],
    [0.56, 0.78, 0.204],
  ]) {
    put(
      'bcb9b2',
      [x, 2.963, z],
      [r, 0.119, r * 0.84],
      'metal',
      'cyl',
      undefined,
      'ceiling',
    );
    put(
      'fff6e5',
      [x, 2.897, z],
      [r * 0.91, 0.021, r * 0.755],
      'bulb',
      'cyl',
      undefined,
      'ceiling',
    );
  }

  group = 'sectional';
  // Curved foam pads with a separate bound edge and sloped back.
  for (const z of [-1.52, -0.65, 0.22]) {
    const chaise = z < -1,
      x = chaise ? 2.15 : 2.61,
      span = chaise ? 2.04 : 1.12;
    for (const side of [-1, 1])
      put(ebony, [x + side * (span / 2 - 0.14), 0.116, z], [0.11, 0.18, 0.47]);
    put(welt, [x, 0.274, z], [span, 0.26, 0.866], 'weave', 'pad');
    put(cloth, [x, 0.479, z], [span, 0.243, 0.86], 'weave', 'pad');
    put(welt, [x, 0.501, z], [span + 0.008, 0.016, 0.862], 'weave', 'pad');
    put(cloth, [3.057, 0.68, z], [0.262, 0.98, 0.86], 'weave', 'pad');
    put(
      cloth,
      [2.82, 0.862, z],
      [0.314, 0.723, 0.855],
      'weave',
      'pad',
      [0, 0, -0.158],
    );
  }
  for (const z of [-1.99, 0.714])
    put(cloth, [2.59, 0.57, z], [1.14, 0.691, 0.202], 'weave', 'pad');
  for (const [i, c] of ['eae0cb', '275e54', 'cc814d', 'f9f0de'].entries()) {
    put(
      c,
      [2.57, 0.809, -1.61 + i * 0.61],
      [0.26, 0.57, 0.578],
      i === 0 || i === 3 ? 'ikat' : 'weave',
      'pillow',
      [0.19 * Math.cos(i * 3), 0, -0.27],
    );
  }
  group = 'coffee';
  put('b1a18b', [0.85, 0.046, -0.55], [2.36, 0.021, 2.64], 'weave');
  put('d3c6ac', [0.85, 0.061, -0.55], [2.24, 0.01, 2.51], 'weave');
  put(ebony, [0.46, 0.112, -0.65], [0.71, 0.092, 1.3]);
  put('302c28', [0.46, 0.286, -0.65], [0.847, 0.323, 1.44]);
  put(walnut, [0.46, 0.51, -0.65], [0.97, 0.079, 1.627]);
  for (const z of [-1.013, -0.29]) {
    put(walnut, [0.893, 0.25, z], [0.032, 0.17, 0.687]);
    put(brass, [0.919, 0.25, z], [0.026, 0.071, 0.038], 'metal');
    put('514e49', [0.895, 0.39, z], [0.034, 0.108, 0.63], 'ikat');
  }
  function bouquet(x: number, y: number, z: number) {
    put('ddd7c8', [x, y + 0.11, z], [0.084, 0.132, 0.084], 'glaze', 'ball');
    put('b2ad9c', [x, y + 0.23, z], [0.048, 0.089, 0.048], 'glaze', 'cyl');
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        dx = 0.095 * Math.cos(a),
        dz = 0.095 * Math.sin(a);
      put(
        '526444',
        [x + dx / 2, y + 0.338, z + dz / 2],
        [0.005, 0.202, 0.005],
        'wood',
        'cyl',
        [dz * 5, 0, -dx * 5],
      );
      put(
        i % 2 ? 'dab6a5' : 'fff2e3',
        [x + dx, y + 0.425 + 0.041 * Math.sin(i), z + dz],
        [0.059, 0.06, 0.054],
        'weave',
        'ball',
      );
    }
  }
  bouquet(0.43, 0.552, -1.058);
  put('282728', [0.37, 0.62, -0.488], [0.161, 0.062, 0.161], 'glaze', 'ball');
  put(
    '46403a',
    [0.7, 0.568, -0.22],
    [0.075, 0.025, 0.211],
    'metal',
    'softbox',
    [0, 0.24, 0],
  );

  group = 'media';
  function media(c: string, pos: V, size: V, tex = 'walnut') {
    return put(c, pos, size, tex, 'box', undefined, 'left');
  }
  media(ebony, [-3.321, 0.237, 1.05], [0.493, 0.342, 2.88]);
  media(walnut, [-3.314, 0.456, 1.05], [0.536, 0.06, 2.93]);
  for (const z of [0.11, 1.99])
    for (const y of [0.159, 0.333])
      media(walnut, [-3.058, y, z], [0.037, 0.157, 0.944]);
  media('514d45', [-3.065, 0.234, 1.05], [0.021, 0.305, 0.847], 'ikat');
  media('171918', [-3.493, 1.498, 1.05], [0.095, 1.239, 2.21], 'metal');
  media('283332', [-3.44, 1.498, 1.05], [0.016, 1.183, 2.15], 'glaze');
  for (let i = 0; i < 3; i++)
    put(
      ['cfc4ab', 'ac8962', 'dedaca'][i],
      [-3.29, 0.575 + i * 0.042, 2.01 + i * 0.126],
      [0.062, 0.18 + i * 0.084, 0.062],
      'glaze',
      'cyl',
      undefined,
      'left',
    );

  group = 'dining';
  put(walnut, [-2.15, 0.877, -1.2], [2.19, 0.093, 0.968]);
  for (const x of [-3.07, -1.23])
    for (const z of [-1.56, -0.84])
      put('65462e', [x, 0.433, z], [0.088, 0.84, 0.088]);
  for (const x of [-2.69, -1.64]) {
    for (const side of [-1, 1])
      for (const leg of [-1, 1])
        put(
          '714d37',
          [x + 0.23 * side, 0.282, -2.05 + 0.214 * leg],
          [0.051, 0.501, 0.056],
        );
    put('765035', [x, 0.52, -2.05], [0.561, 0.073, 0.561]);
    put('c4ae8d', [x, 0.58, -2.05], [0.519, 0.096, 0.514], 'weave', 'pad');
    for (const dx of [-0.227, 0.227])
      put('704830', [x + dx, 0.83, -2.292], [0.055, 0.665, 0.05]);
    put('825638', [x, 1.065, -2.292], [0.533, 0.2, 0.062]);
  }
  bouquet(-2.15, 0.928, -1.287);
  put(
    ebony,
    [-2.15, 2.939, -1.2],
    [1.71, 0.054, 0.084],
    'metal',
    'box',
    undefined,
    'ceiling',
  );
  for (const x of [-2.79, -2.15, -1.51]) {
    put(
      ebony,
      [x, 2.53, -1.2],
      [0.009, 0.83, 0.009],
      'metal',
      'cyl',
      undefined,
      'ceiling',
    );
    put(
      '2c302f',
      [x, 2.004, -1.2],
      [0.182, 0.313, 0.182],
      'metal',
      'cone',
      undefined,
      'ceiling',
    );
    put(
      'ffebb3',
      [x, 1.845, -1.2],
      [0.147, 0.017, 0.147],
      'bulb',
      'cyl',
      undefined,
      'ceiling',
    );
  }
  group = 'care';
  // Broadleaf planters frame the glazing and contrast with the neutral textiles.
  for (const [x, z, k] of [
    [-3.21, -2.93, 0.91],
    [0.05, -2.94, 0.78],
    [3.18, -2.78, 0.94],
  ]) {
    put(
      'ac896b',
      [x, 0.247, z],
      [0.22, 0.432, 0.22],
      'weave',
      'cyl',
      undefined,
      'back',
    );
    put(
      '55402d',
      [x, 0.461, z],
      [0.207, 0.021, 0.207],
      'stone',
      'cyl',
      undefined,
      'back',
    );
    put(
      '36533b',
      [x, 0.46, z],
      [0.58 * k, k, 0.58 * k],
      'leaves',
      'fern',
      undefined,
      'back',
    );
    put(
      '648054',
      [x, 0.47, z],
      [0.52 * k, k * 0.79, 0.52 * k],
      'leaves',
      'fern',
      [0, 1.43, 0],
      'back',
    );
  }
  put('bbb7ab', [-2.26, 0.044, 2.57], [1.517, 0.021, 1.18], 'travertine');
  put('995e36', [0, 0.05, 3.13], [1.58, 0.067, 0.35]);
}
