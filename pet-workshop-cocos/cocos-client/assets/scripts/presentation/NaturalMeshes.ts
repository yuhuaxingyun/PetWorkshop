type Point = [number, number, number];
const tau = Math.PI * 2;
const { sin, cos } = Math;

function offset(a: Point, b: Point, k = 1): Point {
  return [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
}
function perpendicular(a: Point, b: Point): Point {
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2],
    z = a[0] * b[1] - a[1] * b[0];
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

// Batch disconnected leaves, twigs and plumbing by material.
class Geometry {
  positions: number[] = [];
  normals: number[] = [];
  triangle(a: Point, b: Point, c: Point) {
    const n = perpendicular(offset(b, a, -1), offset(c, a, -1));
    if (!n.some(Boolean)) return;
    this.positions.push(...a, ...b, ...c);
    this.normals.push(...n, ...n, ...n);
  }
  strip(a: Point[], b: Point[]) {
    a.forEach((v, i) => {
      const j = (i + 1) % a.length;
      this.triangle(v, b[i], b[j]);
      this.triangle(v, b[j], a[j]);
    });
  }
  tube(a: Point, b: Point, r: number, end = r) {
    const axis = offset(b, a, -1);
    const u = perpendicular(
      axis,
      Math.abs(axis[2]) < Math.abs(axis[1]) ? [0, 0, 1] : [0, 1, 0],
    );
    const v = perpendicular(u, axis);
    const ring = (p: Point, w: number) =>
      Array.from({ length: 9 }, (_, i) => {
        const t = (i * tau) / 9;
        return offset(offset(p, u, w * cos(t)), v, w * sin(t));
      });
    this.strip(ring(a, r), ring(b, end));
  }
}

function orchard() {
  const trunk = new Geometry();
  const foliage = [new Geometry(), new Geometry(), new Geometry()];
  let seed = 817;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const fork: Point = [0.08, 1.12, -0.06];
  trunk.tube([0, 0, 0], fork, 0.205, 0.115);
  for (let j = 0; j < 7; j++) {
    const t = j * 2.4;
    trunk.tube(
      [0.018, 0.39, 0],
      [0.44 * cos(t), 0.018, 0.44 * sin(t)],
      0.116,
      0.025,
    );
  }
  for (let i = 0; i < 11; i++) {
    const t = i * 2.4,
      span = 1.03 - i * 0.064;
    const mid: Point = [
      span * 0.58 * cos(t),
      1.42 + i * 0.11,
      span * 0.58 * sin(t),
    ];
    trunk.tube(fork, mid, 0.092, 0.055);
    for (let j = 0; j < 6; j++) {
      const a = t + (random() - 0.5) * 1.5;
      const tip: Point = [
        span * cos(t) + 0.4 * cos(a + j),
        mid[1] + 0.42 + random() * 0.46,
        span * sin(t) + 0.4 * sin(a + j),
      ];
      trunk.tube(mid, tip, 0.041, 0.009);
      for (let k = 0; k < 85; k++) {
        const angle = random() * tau,
          h = random() * 2 - 1,
          r = 0.52 * Math.cbrt(random()),
          w = r * Math.sqrt(1 - h * h);
        const p = offset(tip, [w * cos(angle), r * h * 0.84, w * sin(angle)]);
        const dir = random() * tau,
          len = 0.09 + 0.1 * random();
        const axis: Point = [
          len * cos(dir),
          len * (random() - 0.54),
          len * sin(dir),
        ];
        const across: Point = [
          -0.52 * len * sin(dir),
          0,
          0.52 * len * cos(dir),
        ];
        const point = offset(p, axis),
          base = offset(p, axis, -0.62);
        const ridge = offset(p, [0, 0.032, 0]);
        const leaf =
          foliage[
            Math.max(0, Math.min(2, Math.floor(1.5 + h + random() - 0.5)))
          ];
        for (const side of [-1, 1]) {
          const wing = offset(p, across, side);
          const left = side === 1 ? base : point,
            right = side === 1 ? point : base;
          leaf.triangle(left, wing, ridge);
          leaf.triangle(ridge, wing, right);
        }
      }
    }
  }
  return { trunk, shade: foliage[0], leaves: foliage[1], tips: foliage[2] };
}

export function naturalMeshes() {
  const enamel = new Geometry(),
    tap = new Geometry(),
    water = new Geometry();
  // Revolve a continuous cross-section from foot over the lip into the bowl.
  const oval = (r: number, y: number) =>
    Array.from(
      { length: 64 },
      (_, i): Point => [
        0.68 * r * cos((i * tau) / 64),
        y,
        0.46 * r * sin((i * tau) / 64),
      ],
    );
  const profile = [
    [0.59, 0.04],
    [0.65, 0.085],
    [0.79, 0.16],
    [0.95, 0.46],
    [1, 0.51],
    [1, 0.545],
    [0.98, 0.565],
    [0.91, 0.565],
    [0.89, 0.54],
    [0.84, 0.39],
    [0.66, 0.19],
    [0.57, 0.15],
    [0, 0.15],
  ];
  for (let i = 1; i < profile.length; i++) {
    const [a, b] = profile[i - 1],
      [c, d] = profile[i];
    enamel.strip(oval(a, b), oval(c, d));
  }
  water.strip(oval(0.848, 0.4), oval(0, 0.4));
  tap.tube([0.59, 0, 0], [0.59, 0.85, 0], 0.032);
  for (let i = 0; i < 16; i++) {
    const bend = (j: number): Point => [
      0.47 + 0.12 * cos((j * Math.PI) / 16),
      0.85 + 0.12 * sin((j * Math.PI) / 16),
      0,
    ];
    tap.tube(bend(i), bend(i + 1), 0.028);
  }
  tap.tube([0.35, 0.85, 0], [0.35, 0.79, 0], 0.034);
  tap.tube([0.59, 0.72, -0.14], [0.59, 0.72, 0.14], 0.021);
  for (const z of [-0.13, 0.13])
    tap.tube([0.59, 0.67, z], [0.59, 0.78, z], 0.021);

  const shore = new Geometry(),
    shallows = new Geometry(),
    deep = new Geometry();
  const inlet = (scale: number, y: number) =>
    Array.from({ length: 96 }, (_, i): Point => {
      const a = (i * tau) / 96;
      const r =
        scale *
        (1 + 0.105 * sin(3 * a) + 0.065 * cos(5 * a) - 0.04 * sin(7 * a));
      return [1.09 * r * cos(a), y, 0.85 * r * sin(a)];
    });
  shore.strip(inlet(1.14, 0.003), inlet(1, 0.06));
  shallows.strip(inlet(1, 0.06), inlet(0.8, 0.06));
  deep.strip(inlet(0.8, 0.06), inlet(0, 0.06));
  const gable = new Geometry();
  for (const z of [-1.3, 1.3])
    gable.triangle([-1.42, 0, z], [1.42, 0, z], [0, 0.83, z]);
  return {
    ...cottageMeshes(),
    ...interiorMeshes(),
    ...feedingMeshes(),
    ...orchard(),
    enamel,
    tap,
    water,
    shore,
    shallows,
    deep,
    gable,
  };
}

// Smooth ellipsoid core with tapered locks along its silhouette.
function cottageMeshes() {
  const plume = new Geometry(),
    ear = new Geometry(),
    pantiles = new Geometry(),
    fern = new Geometry();
  // High-resolution silky-smooth ellipsoid without spiky protruding fins.
  const latitude = (a: number) =>
    Array.from(
      { length: 36 },
      (_, i): Point => [
        cos(a) * cos((tau * i) / 36),
        sin(a),
        cos(a) * sin((tau * i) / 36),
      ],
    );
  for (let i = 0; i < 24; i++)
    plume.strip(
      latitude(((i - 12) * Math.PI) / 24),
      latitude(((i - 11) * Math.PI) / 24),
    );
  plume.normals = plume.positions.slice();
  // Sculpted, smoothly shaded feline ear with rounded apex.
  const earRing = (h: number) => {
    const r = Math.pow(Math.max(0.002, 1 - h), 0.72);
    const arch = Math.sin(h * Math.PI) * 0.08;
    return Array.from(
      { length: 24 },
      (_, i): Point => [
        r * cos((tau * i) / 24),
        h,
        r * 0.78 * sin((tau * i) / 24) - arch,
      ],
    );
  };
  for (let i = 0; i < 10; i++) ear.strip(earRing(i / 10), earRing((i + 1) / 10));
  smoothSurface(ear);
  // Individual arched clay channels with overlapping lower lips.
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 16; col++) {
      const tile = (u: number, j: number): Point => {
        const v = j / 8;
        return [
          -1 + row * 0.25 + u * 0.28,
          0.022 + 0.066 * sin(Math.PI * v) + 0.019 * u,
          -1.6 + 0.2 * (col + v),
        ];
      };
      for (let j = 0; j < 8; j++) {
        const a = tile(0, j),
          b = tile(0, j + 1),
          c = tile(1, j + 1),
          d = tile(1, j);
        pantiles.triangle(a, b, c);
        pantiles.triangle(a, c, d);
        const edge = offset(d, [0, -0.035, 0]),
          next = offset(c, [0, -0.035, 0]);
        pantiles.triangle(d, c, next);
        pantiles.triangle(d, next, edge);
      }
    }
  for (let i = 0; i < 19; i++) {
    const angle = i * 2.4,
      reach = 0.26 + 0.035 * i;
    const leaf = (j: number, side: number): Point => {
      const t = j / 10,
        width = side * 0.14 * sin(Math.PI * t);
      return [
        reach * t * cos(angle) - width * sin(angle),
        t * (2.2 - 0.032 * i) -
          t * t * (0.55 + 0.036 * i) -
          Math.abs(width) * 0.55,
        reach * t * sin(angle) + width * cos(angle),
      ];
    };
    for (let j = 0; j < 10; j++)
      for (const side of [-1, 1]) {
        const a = leaf(j, 0),
          b = leaf(j + 1, 0),
          c = leaf(j + 1, side),
          d = leaf(j, side);
        if (side > 0) {
          fern.triangle(a, c, b);
          fern.triangle(a, d, c);
        } else {
          fern.triangle(a, b, c);
          fern.triangle(a, c, d);
        }
      }
  }

  const brush = new Geometry();
  // Sleek, silky-smooth tapered cat tail curving gracefully backward and upward.
  const curve = (t: number): Point => [
    0.075 * Math.sin(t * Math.PI * 1.1),
    0.44 * t * t + 0.16 * Math.sin(t * Math.PI * 0.85),
    -0.88 * t + 0.09 * t * t * t,
  ];
  let previous: Point[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const c = curve(t);
    const tangent = offset(
      curve(Math.min(1, t + 0.002)),
      curve(Math.max(0, t - 0.002)),
      -1,
    );
    const cross = perpendicular(tangent, [0, 1, 0]),
      other = perpendicular(cross, tangent);
    const tipRound = Math.sqrt(
      Math.max(0.003, 1 - Math.pow(Math.max(0, (t - 0.86) / 0.14), 2)),
    );
    const r = (0.068 + 0.015 * Math.sin(t * Math.PI * 0.82)) * tipRound;
    const points = Array.from({ length: 24 }, (_, j) => {
      const a = (j * tau) / 24;
      return offset(offset(c, cross, r * cos(a)), other, r * sin(a));
    });
    if (i) brush.strip(previous, points);
    previous = points;
  }
  smoothSurface(brush);
  return { ear, plume, pantiles, fern, brush };
}

// Upholstery follows a rounded rectangular profile with a gently crowned centre.
function interiorMeshes() {
  function upholstered(exponent: number) {
    const mesh = new Geometry();
    const pow = (x: number) => Math.sign(x) * Math.abs(x) ** exponent;
    const ring = (i: number) =>
      Array.from({ length: 32 }, (_, j): Point => {
        const a = (i * Math.PI) / 16,
          b = (j * tau) / 32;
        const x = pow(cos(a)) * pow(cos(b)),
          z = pow(cos(a)) * pow(sin(b));
        const crease = 0.028 * Math.cos(b * 8) * Math.abs(sin(a * 2)) ** 3;
        return [
          x * 0.5,
          pow(sin(a)) * (0.5 - 0.035 * (x * x + z * z) + crease),
          z * 0.5,
        ];
      });
    for (let i = -8; i < 8; i++) mesh.strip(ring(i), ring(i + 1));
    smoothSurface(mesh);
    return mesh;
  }
  const drape = new Geometry();
  function fold(i: number, j: number): Point {
    const x = i / 80,
      h = j / 12;
    return [
      (x - 0.5) * (1.11 - h * 0.22),
      h - 0.5,
      0.43 * sin(x * tau * 6 + 0.31 * sin(8 * x) * (1 - h)) +
        0.08 * cos(x * tau * 12),
    ];
  }
  for (let i = 0; i < 80; i++)
    for (let j = 0; j < 12; j++) {
      const a = fold(i, j),
        b = fold(i + 1, j),
        c = fold(i + 1, j + 1),
        d = fold(i, j + 1);
      drape.triangle(a, b, c);
      drape.triangle(a, c, d);
    }
  return { pad: upholstered(0.21), pillow: upholstered(0.52), drape };
}

// A double-walled porcelain profile. Ear relief tapers to zero at the foot.
function feedingMeshes() {
  const porcelain = new Geometry(),
    pool = new Geometry(),
    mark = new Geometry(),
    fish = new Geometry();
  const segments = 128;
  const ring = (r: number, y: number, lift = 0) =>
    Array.from({ length: segments }, (_, i): Point => {
      const a = (i * tau) / segments;
      const delta = Math.abs(Math.acos(-sin(a)) - 0.79);
      const peak = Math.max(
        0,
        1 - (Math.sqrt(delta * delta + 0.0012) - 0.0346) / 0.39,
      );
      return [r * cos(a), y + 0.139 * lift * peak ** 1.17, r * sin(a)];
    });
  const profile = [
    [0, 0.069],
    [0.243, 0.069],
    [0.259, 0.058],
    [0.279, 0.058],
    [0.29, 0.074],
    [0.311, 0.09],
    [0.328, 0.121],
    [0.337, 0.17],
    [0.341, 0.247, 0.26],
    [0.342, 0.291, 0.91],
    [0.34, 0.303, 1],
    [0.334, 0.308, 1],
    [0.327, 0.307, 1],
    [0.321, 0.302, 1],
    [0.319, 0.29, 0.91],
    [0.318, 0.236, 0.22],
    [0.311, 0.169],
    [0.298, 0.14],
    [0.274, 0.115],
    [0.235, 0.105],
    [0, 0.105],
  ];
  const rows = profile.map(([r, h, l]) => ring(r, h, l));
  for (let j = 1; j < rows.length; j++) porcelain.strip(rows[j - 1], rows[j]);
  // Average normals at shared vertices so the rolled rim catches a continuous highlight.
  smoothSurface(porcelain);
  pool.strip(ring(0.317, 0.252), ring(0.305, 0.246));
  pool.strip(ring(0.305, 0.246), ring(0, 0.246));
  // Ink strokes follow the front curve instead of floating on a flat label.
  const glyphs = [
    [
      [
        [0.9, 1],
        [0, 1],
        [0, 0],
        [0.9, 0],
      ],
      [
        [0, 0.52],
        [0.71, 0.52],
      ],
    ],
    [
      [
        [0, 0],
        [0, 0.66],
        [0, 0.42],
        [0.32, 0.65],
        [0.65, 0.64],
        [0.82, 0.47],
        [0.82, 0],
      ],
    ],
    [
      [
        [0.59, 0.66],
        [0.59, -0.12],
        [0.35, -0.29],
        [0, -0.19],
      ],
      [
        [0.59, 0.93],
        [0.59, 1],
      ],
    ],
    [
      [
        [0.02, 0.31],
        [0.13, 0.57],
        [0.42, 0.66],
        [0.73, 0.59],
        [0.84, 0.32],
        [0.71, 0.06],
        [0.39, 0],
        [0.1, 0.1],
        [0.02, 0.31],
      ],
    ],
    [
      [
        [0, 0.66],
        [0.42, 0.02],
      ],
      [
        [0.86, 0.66],
        [0.33, -0.18],
        [0.04, -0.26],
      ],
    ],
  ];
  glyphs.forEach((glyph, k) => {
    for (const line of glyph)
      for (let j = 1; j < line.length; j++) {
        const stroke = ([x, y]: number[]): Point => {
          const a = ((k - 2) * 0.055 + (x - 0.42) * 0.044) / 0.34;
          const h = 0.165 + 0.068 * y;
          const r = 0.341 + (h - 0.17) * 0.052;
          return [r * sin(a), h, r * cos(a)];
        };
        mark.tube(stroke(line[j - 1]), stroke(line[j]), 0.0053);
      }
  });
  const ink = (x: number, z: number): Point => [x, 0.247, z];
  fish.tube(ink(-0.064, 0), ink(0.069, 0), 0.003);
  for (const sign of [-1, 1]) {
    fish.tube(ink(0.068, 0), ink(0.098, 0.028 * sign), 0.004);
    for (let i = 0; i < 4; i++)
      fish.tube(
        ink(-0.039 + i * 0.026, 0),
        ink(-0.021 + i * 0.026, 0.026 * sign),
        0.0032,
      );
  }
  fish.tube(ink(0.098, -0.028), ink(0.098, 0.028), 0.003);
  for (let i = 0; i < 16; i++) {
    const rim = (n: number) =>
      ink(-0.08 + 0.023 * cos((n * tau) / 16), 0.023 * sin((n * tau) / 16));
    fish.tube(rim(i), rim(i + 1), 0.003);
  }
  fish.tube(ink(-0.088, 0), ink(-0.082, 0), 0.004);
  const crumbs = [new Geometry(), new Geometry(), new Geometry()];
  let seed = 2681;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let layer = 0; layer < 3; layer++) {
    const count = [124, 106, 57][layer];
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + 0.024 * random(),
        r = Math.sqrt((i + 0.5) / count) * [0.284, 0.278, 0.208][layer];
      const x = r * cos(angle),
        z = r * sin(angle),
        y = 0.226 + 0.029 * layer + 0.022 * (1 - r / 0.29) + random() * 0.01;
      const grain = crumbs[Math.floor(random() * 3)];
      const w = 0.022 + 0.008 * random(),
        turn = random() * tau,
        slope = random() - 0.5;
      const slice = (s: number, h: number) =>
        Array.from({ length: 7 }, (_, j): Point => {
          const a = (j * tau) / 7 + turn;
          return [
            x + w * s * cos(a),
            y + h + slope * w * s * cos(a),
            z + w * s * 0.85 * sin(a),
          ];
        });
      const layers = [
        slice(0.01, -0.015),
        slice(0.94, -0.009),
        slice(1, 0.008),
        slice(0.71, 0.015),
        slice(0, 0.017),
      ];
      for (let j = 1; j < layers.length; j++)
        grain.strip(layers[j - 1], layers[j]);
    }
  }
  return {
    porcelain,
    pool,
    mark,
    fish,
    malt: crumbs[0],
    oat: crumbs[1],
    rye: crumbs[2],
  };
}

function smoothSurface(mesh: Geometry) {
  const sums = new Map<string, Point>();
  const key = (i: number) =>
    mesh.positions
      .slice(i, i + 3)
      .map((v) => Math.round(v * 10000))
      .join(',');
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const k = key(i);
    sums.set(
      k,
      offset(sums.get(k) || [0, 0, 0], mesh.normals.slice(i, i + 3) as Point),
    );
  }
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const n = sums.get(key(i))!;
    const length = Math.hypot(...n) || 1;
    for (let j = 0; j < 3; j++) mesh.normals[i + j] = n[j] / length;
  }
}
