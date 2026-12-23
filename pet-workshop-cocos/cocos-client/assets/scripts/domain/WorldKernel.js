// Simulation and model data for WorldView. Maintained directly in this project.

export function createWorld() {
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
    mix = (a, b, t) => a + (b - a) * t;
  const V = {
    sub: (a, b) => a.map((v, i) => v - b[i]),
    dot: (a, b) => a.reduce((n, v, i) => n + v * b[i], 0),
    cross: (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    norm: (a) => {
      let d = Math.hypot(...a);
      return a.map((v) => v / (d || 1));
    },
  };
  const M = {
    identity: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul: (a, b) => {
      let r = new Array(16).fill(0);
      for (let c = 0; c < 4; c++)
        for (let y = 0; y < 4; y++)
          for (let k = 0; k < 4; k++)
            r[c * 4 + y] += a[k * 4 + y] * b[c * 4 + k];
      return r;
    },
    translation: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    scale: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    rx: (a) => {
      let c = Math.cos(a),
        s = Math.sin(a);
      return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
    },
    ry: (a) => {
      let c = Math.cos(a),
        s = Math.sin(a);
      return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
    },
    rz: (a) => {
      let c = Math.cos(a),
        s = Math.sin(a);
      return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    },
    ortho: (l, r, b, t, n, f) => [
      2 / (r - l),
      0,
      0,
      0,
      0,
      2 / (t - b),
      0,
      0,
      0,
      0,
      -2 / (f - n),
      0,
      -(r + l) / (r - l),
      -(t + b) / (t - b),
      -(f + n) / (f - n),
      1,
    ],
    look: (eye, at) => {
      let z = V.norm(V.sub(eye, at)),
        x = V.norm(V.cross([0, 1, 0], z)),
        y = V.cross(z, x);
      return [
        x[0],
        y[0],
        z[0],
        0,
        x[1],
        y[1],
        z[1],
        0,
        x[2],
        y[2],
        z[2],
        0,
        -V.dot(x, eye),
        -V.dot(y, eye),
        -V.dot(z, eye),
        1,
      ];
    },
    point: (a, p) => {
      const v = [...p, 1],
        r = [0, 0, 0, 0];
      for (let y = 0; y < 4; y++)
        for (let k = 0; k < 4; k++) r[y] += a[k * 4 + y] * v[k];
      return r.slice(0, 3).map((v) => v / r[3]);
    },
    inverse: (a) => {
      let rows = Array.from({ length: 4 }, (_, i) => [
        ...Array.from({ length: 4 }, (_, j) => a[j * 4 + i]),
        ...Array.from({ length: 4 }, (_, j) => (i === j ? 1 : 0)),
      ]);
      for (let i = 0; i < 4; i++) {
        let best = i;
        for (let j = i + 1; j < 4; j++)
          if (Math.abs(rows[j][i]) > Math.abs(rows[best][i])) best = j;
        [rows[i], rows[best]] = [rows[best], rows[i]];
        let p = rows[i][i];
        if (Math.abs(p) < 1e-9) return null;
        rows[i] = rows[i].map((v) => v / p);
        for (let j = 0; j < 4; j++)
          if (j !== i) {
            let f = rows[j][i];
            rows[j] = rows[j].map((v, k) => v - f * rows[i][k]);
          }
      }
      return Array.from(
        { length: 16 },
        (_, i) => rows[i % 4][4 + Math.floor(i / 4)],
      );
    },
  };
  function transform(p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
    r = r || [0, 0, 0];
    return M.mul(
      M.translation(...p),
      M.mul(M.ry(r[1]), M.mul(M.rx(r[0]), M.mul(M.rz(r[2]), M.scale(...s)))),
    );
  }
  function color(hex) {
    return hex.match(/\w\w/g).map((x) => parseInt(x, 16) / 255);
  }
  // A* on a compact yard grid, shared by wandering, feeding and work routes.
  const OBSTACLES = [
    { x: 2.2, z: -3.0, w: 1.65, d: 1.5 },
    { x: -1.7, z: -1.6, w: 1.35, d: 0.57 },
    { x: -3.3, z: 1.5, r: 1.18 },
    { x: -3.5, z: -2.9, r: 0.6 },
    { x: 4.1, z: 1.6, r: 0.6 },
  ];
  const CARE_STATIONS = {
    yard: {
      eat: { x: -1.6, z: 0.96 },
      drink: { x: -0.8, z: 0.96 },
      bath: { x: 2.65, z: 1.85 },
    },
    inside: {
      eat: { x: 0.32, z: 0.96 },
      drink: { x: 1.12, z: 0.96 },
      bath: { x: -2.26, z: 1.92 },
    },
  };
  const ACTION_DURATION = {
    eat: 4,
    drink: 4.5,
    bath: 7,
    sit: 8,
    jump: 2.4,
    play: 3.2,
  };
  const STEP = 0.32,
    LIMIT = 4.5;
  let activeDecor = [];
  const PROP_SPOTS = {
    plant: { yard: [-4.1, -0.5], inside: [-2.9, 1.65], r: 0.3 },
    rug: { yard: [-0.7, 3.7], inside: [0, 0.9], r: 0 },
    lamp: { yard: [3.9, 3.4], inside: [2.8, 2.1], r: 0.25 },
    flowers: { yard: [-2.9, 3.7], inside: [-2.76, 0.31], r: 0.3 },
    books: { yard: [-1.9, 3.8], inside: [-1.08, 2.7], r: 0.25 },
    sofa: { yard: [1.2, 3.6], inside: [2.1, 1.9], r: 0.65 },
  };
  function decorBlocked(x, z, zone) {
    return activeDecor.some((id) => {
      const p = PROP_SPOTS[id];
      if (!p || !p.r) return false;
      const [px, pz] = p[zone];
      return Math.hypot(x - px, z - pz) < p.r + 0.22;
    });
  }
  const INSIDE_OBSTACLES = [
    { x: -3.32, z: 1.18, w: 0.25, d: 1.46 },
    { x: 0.46, z: -0.65, w: 0.49, d: 0.82 },
    { x: 1.69, z: -1.48, w: 0.6, d: 0.43 },
    { x: -2.15, z: -2.13, w: 0.95, d: 0.43 },
    { x: -2.15, z: -1.2, w: 1.15, d: 0.65 },
    { x: 2.62, z: -0.7, w: 0.59, d: 1.32 },
    { x: 1.9, z: -2.7, w: 0.8, d: 0.42 },
  ];
  function walkable(x, z, zone = 'yard') {
    const stations = CARE_STATIONS[zone];
    const tub = stations.bath,
      water = stations.drink;
    if (Math.abs(x - tub.x) < 0.86 && Math.abs(z - (tub.z + 0.65)) < 0.57)
      return false;
    if (
      x > stations.eat.x - 0.54 &&
      x < water.x + 0.54 &&
      Math.abs(z - (water.z + 0.85)) < 0.49
    )
      return false;
    if (decorBlocked(x, z, zone)) return false;
    if (zone === 'inside') {
      if (Math.abs(x) > 3.3 || z < -3 || z > 2.95) return false;
      return !INSIDE_OBSTACLES.some(
        (o) => Math.abs(x - o.x) < o.w + 0.22 && Math.abs(z - o.z) < o.d + 0.22,
      );
    }
    if (Math.abs(x) > LIMIT || z < -4.5 || z > 4.4) return false;
    return !OBSTACLES.some((o) =>
      o.r
        ? Math.hypot(x - o.x, z - o.z) < o.r + 0.25
        : Math.abs(x - o.x) < o.w + 0.25 && Math.abs(z - o.z) < o.d + 0.25,
    );
  }
  function route(from, to, zone = 'yard') {
    const free = (x, z) => walkable(x, z, zone);
    if (!free(to.x, to.z)) return null;
    const index = (v) => Math.round(v / STEP),
      key = (x, z) => x + ',' + z;
    let sx = index(from.x),
      sz = index(from.z),
      ex = index(to.x),
      ez = index(to.z);
    if (!free(ex * STEP, ez * STEP)) return null;
    const start = { x: sx, z: sz, g: 0, f: 0, parent: null },
      open = [start],
      seen = new Map([[key(sx, sz), start]]),
      closed = new Set();
    let found = null;
    for (let iter = 0; open.length && iter < 2200; iter++) {
      open.sort((a, b) => a.f - b.f);
      const c = open.shift(),
        ck = key(c.x, c.z);
      if (closed.has(ck)) continue;
      closed.add(ck);
      if (c.x === ex && c.z === ez) {
        found = c;
        break;
      }
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        let nx = c.x + dx,
          nz = c.z + dz,
          k = key(nx, nz);
        if (closed.has(k) || !free(nx * STEP, nz * STEP)) continue;
        if (
          dx &&
          dz &&
          (!free((c.x + dx) * STEP, c.z * STEP) ||
            !free(c.x * STEP, (c.z + dz) * STEP))
        )
          continue;
        let g = c.g + Math.hypot(dx, dz),
          prev = seen.get(k);
        if (prev && g >= prev.g) continue;
        const n = {
          x: nx,
          z: nz,
          g,
          f: g + Math.hypot(ex - nx, ez - nz),
          parent: c,
        };
        seen.set(k, n);
        open.push(n);
      }
    }
    if (!found) return null;
    let path = [];
    while (found.parent) {
      path.unshift({ x: found.x * STEP, z: found.z * STEP });
      found = found.parent;
    }
    path.push({ x: to.x, z: to.z });
    return path;
  }
  class Brain {
    constructor() {
      this.modeTime = 0;
      this.zone = 'yard';
      this.x = -0.6;
      this.z = 1.0;
      this.yaw = 0.15;
      this.mode = 'idle';
      this.path = [];
      this.arrival = 'idle';
      this.timer = 2;
      this.working = false;
      this.elapsed = 0;
      this.walkPhase = 0;
      this.paused = false;
    }
    setZone(zone) {
      this.zone = zone;
      this.x = zone === 'inside' ? 0 : 2.1;
      this.z = zone === 'inside' ? 2.55 : -1;
      this.yaw = zone === 'inside' ? Math.PI : 0;
      this.path = [];
      this.mode = 'idle';
      this.arrival = 'idle';
      this.timer = 1;
    }
    portal() {
      return this.go(
        this.zone === 'yard' ? { x: 2.1, z: -1 } : { x: 0, z: 2.7 },
        this.zone === 'yard' ? 'enter' : 'exit',
      );
    }
    workPoint() {
      return this.zone === 'yard'
        ? { x: -1.7, z: -0.55 }
        : { x: -2.15, z: -0.17 };
    }
    go(target, arrival = 'idle') {
      let p = route(this, target, this.zone);
      if (!p) return false;
      this.path = p;
      this.arrival = arrival;
      this.mode = 'walk';
      return true;
    }
    act(kind) {
      if (!Object.hasOwn(ACTION_DURATION, kind)) return false;
      if (CARE_STATIONS[this.zone][kind])
        return this.go(CARE_STATIONS[this.zone][kind], kind);
      this.path = [];
      this.mode = kind;
      this.modeTime = 0;
      this.timer = ACTION_DURATION[kind];
      return true;
    }
    sync(working) {
      if (working && !this.working) {
        this.working = true;
        this.go(this.workPoint(), 'work');
      } else if (!working && this.working) {
        this.working = false;
        if (this.mode === 'work' || this.arrival === 'work') {
          this.mode = 'idle';
          this.path = [];
          this.timer = 1;
        }
      }
    }
    tick(dt) {
      dt = Math.min(Math.max(dt, 0), 0.05);
      this.elapsed += dt;
      if (this.mode !== 'walk') this.modeTime += dt;
      if (this.mode === 'walk') {
        const next = this.path[0];
        if (!next) {
          if (this.arrival === 'enter' || this.arrival === 'exit') {
            this.setZone(this.arrival === 'enter' ? 'inside' : 'yard');
            return;
          }
          this.mode = this.arrival;
          this.modeTime = 0;
          this.timer =
            ACTION_DURATION[this.mode] || (this.mode === 'work' ? 999 : 2);
          return;
        }
        const dx = next.x - this.x,
          dz = next.z - this.z,
          d = Math.hypot(dx, dz),
          step = dt * 1.35;
        if (d <= step) {
          this.x = next.x;
          this.z = next.z;
          this.path.shift();
        } else {
          this.x += (dx / d) * step;
          this.z += (dz / d) * step;
        }
        let angle = Math.atan2(dx, dz),
          delta = Math.atan2(
            Math.sin(angle - this.yaw),
            Math.cos(angle - this.yaw),
          );
        this.yaw += delta * Math.min(1, dt * 12);
        this.walkPhase += dt * 10;
      } else if (this.mode === 'work') {
        this.yaw = mix(this.yaw, Math.PI, dt * 6);
        if (!this.working) {
          this.mode = 'idle';
          this.timer = 2;
        }
      } else {
        this.timer -= dt;
        if (['eat', 'drink', 'bath', 'sit'].includes(this.mode))
          this.yaw = mix(this.yaw, 0, dt * 5);
        if (this.timer <= 0) {
          if (this.working) {
            this.go(this.workPoint(), 'work');
          } else {
            const options =
              this.zone === 'inside'
                ? [
                    { x: 1.35, z: 0.5 },
                    { x: -0.5, z: 1.7 },
                    { x: 1.2, z: 1.1 },
                    { x: 0, z: -1.9 },
                  ]
                : [
                    { x: -1.7, z: -0.7 },
                    { x: 0.2, z: 2.8 },
                    { x: 2.65, z: 1.7 },
                    { x: -1.8, z: 2.8 },
                    { x: -0.5, z: -2.8 },
                    { x: 3.7, z: 3.1 },
                  ];
            const next = options[Math.floor(Math.random() * options.length)];
            if (!this.go(next)) {
              this.mode = 'idle';
              this.timer = 2;
            }
          }
        }
      }
    }
  }

  function mesh(positions, normals) {
    return { positions, normals };
  }
  function makeCube() {
    let p = [],
      n = [];
    for (const [normal, u, v] of [
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ],
      [
        [-1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, -1],
      ],
      [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, -1],
        [-1, 0, 0],
        [0, 1, 0],
      ],
    ]) {
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        p.push(...normal.map((z, i) => (z + u[i] * x + v[i] * y) * 0.5));
        n.push(...normal);
      }
    }
    return mesh(p, n);
  }
  function makeSphere() {
    let p = [],
      n = [],
      cols = 24,
      rows = 16;
    function pt(i, j) {
      let a = (i / cols) * Math.PI * 2,
        b = (j / rows) * Math.PI;
      return [
        Math.sin(b) * Math.cos(a),
        Math.cos(b),
        Math.sin(b) * Math.sin(a),
      ];
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        for (let q of [
          pt(i, j),
          pt(i + 1, j),
          pt(i + 1, j + 1),
          pt(i, j),
          pt(i + 1, j + 1),
          pt(i, j + 1),
        ]) {
          p.push(...q);
          n.push(...q);
        }
      }
    return mesh(p, n);
  }
  function makeCylinder(cone = false) {
    let p = [],
      n = [],
      count = 20;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2,
        b = ((i + 1) / count) * Math.PI * 2,
        loA = [Math.cos(a), -0.5, Math.sin(a)],
        loB = [Math.cos(b), -0.5, Math.sin(b)],
        hiA = [cone ? 0 : Math.cos(a), 0.5, cone ? 0 : Math.sin(a)],
        hiB = [cone ? 0 : Math.cos(b), 0.5, cone ? 0 : Math.sin(b)];
      for (let [q, ang] of [
        [loA, a],
        [hiA, a],
        [hiB, b],
        [loA, a],
        [hiB, b],
        [loB, b],
      ]) {
        p.push(...q);
        n.push(...V.norm([Math.cos(ang), cone ? 1 : 0, Math.sin(ang)]));
      }
      for (let q of [[0, -0.5, 0], loB, loA]) {
        p.push(...q);
        n.push(0, -1, 0);
      }
      if (!cone)
        for (let q of [[0, 0.5, 0], hiA, hiB]) {
          p.push(...q);
          n.push(0, 1, 0);
        }
    }
    return mesh(p, n);
  }
  // Rounded edges give timber, cushions and ceramics a believable profile.
  function makeRoundedBox() {
    const positions = [];
    const normals = [];
    const faces = [
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ],
      [
        [-1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, -1],
      ],
      [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, -1],
        [-1, 0, 0],
        [0, 1, 0],
      ],
    ];
    const divisions = [-0.5, -0.46, -0.42, 0, 0.42, 0.46, 0.5];
    function vertex(normal, u, v, x, y) {
      const point = normal.map(
        (n, axis) => n * 0.5 + u[axis] * x + v[axis] * y,
      );
      const inner = point.map((value) => clamp(value, -0.42, 0.42));
      const direction = V.norm(V.sub(point, inner));
      positions.push(
        ...inner.map((value, axis) => value + direction[axis] * 0.08),
      );
      normals.push(...direction);
    }
    for (const [normal, u, v] of faces) {
      for (let i = 0; i < divisions.length - 1; i++) {
        for (let j = 0; j < divisions.length - 1; j++) {
          const x = divisions[i],
            xx = divisions[i + 1];
          const y = divisions[j],
            yy = divisions[j + 1];
          for (const [a, b] of [
            [x, y],
            [xx, y],
            [xx, yy],
            [x, y],
            [xx, yy],
            [x, yy],
          ]) {
            vertex(normal, u, v, a, b);
          }
        }
      }
    }
    return mesh(positions, normals);
  }

  const meshes = {
    box: makeCube(),
    softbox: makeRoundedBox(),
    ball: makeSphere(),
    cyl: makeCylinder(),
    cone: makeCylinder(true),
  };
  const propModelCache = new Map();
  const statics = [],
    palette = new Map();

  let dynamic = [];
  function draw(piece, parent) {
    dynamic.push({ ...piece, m: parent ? M.mul(parent, piece.m) : piece.m });
  }
  function item(shape, c, p, s, r = [0, 0, 0], flat = false) {
    const woodColors = [
      'af8e60',
      'b49467',
      'd2b78a',
      'e8d5ac',
      'd2b687',
      'bd9c73',
      'eed5aa',
      'e6c99b',
      'e1c295',
    ];
    const clothColors = ['9bb29c', '89a68d', 'e9d7b6', 'a5b89c', 'd9d6b5'];
    const roofColors = ['d88f62', 'e7a16f'];
    const surface = roofColors.includes(c)
      ? 5
      : woodColors.includes(c)
        ? 1
        : clothColors.includes(c)
          ? 2
          : ['badbdd', 'b5d8d4', 'c6e2dc', '91b9c1'].includes(c)
            ? 3
            : 0;
    return { shape, c, m: transform(p, s, r), flat, surface };
  }
  function add(shape, c, p, s, r) {
    statics.push(item(shape, c, p, s, r));
  }
  function box(c, p, s, r) {
    add('box', c, p, s, r);
  }
  function ball(c, p, s) {
    add('ball', c, p, s);
  }
  function cyl(c, p, s, r) {
    add('cyl', c, p, s, r);
  }
  // Floating garden, stepping stones, trees, fence and pond.
  cyl('a4bc75', [0, -0.55, 0], [6.05, 0.95, 6.05]);
  cyl('bedc91', [0, -0.055, 0], [6, 0.12, 6]);
  const groundParts = statics.slice();
  const pathStart = statics.length;
  for (let i = 0; i < 8; i++) {
    let z = 3.9 - i * 0.8;
    ball('e8d4a1', [1.4 + Math.sin(i) * 0.3, 0.045, z], [0.5, 0.035, 0.37]);
  }
  const pathParts = statics.slice(pathStart);
  function tree(x, z, size = 1) {
    cyl('af8e60', [x, 1.05 * size, z], [0.19, 2.1 * size, 0.19]);
    ball('7dae69', [x, 2.7 * size, z], [1.15 * size, 1.15 * size, 1.05 * size]);
    ball(
      '96c47b',
      [x - 0.5 * size, 3.15 * size, z + 0.15],
      [0.85 * size, 0.8 * size, 0.8 * size],
    );
    ball(
      '87b96c',
      [x + 0.6 * size, 2.85 * size, z - 0.2],
      [0.8 * size, 0.9 * size, 0.8 * size],
    );
    for (let i = 0; i < 4; i++)
      ball(
        'f3d88c',
        [
          x + Math.sin(i * 2) * 0.8 * size,
          (2.6 + Math.cos(i) * 0.5) * size,
          z + 0.75 * size,
        ],
        [0.12, 0.13, 0.12],
      );
    ball('99be75', [x, 0.015, z], [1.1, 0.035, 0.9]);
  }
  const treeStart = statics.length;
  tree(-3.5, -2.9, 1.05);
  const treeParts = statics.slice(treeStart);
  tree(4.1, 1.6, 0.78);
  tree(-4.2, 3.5, 0.55);
  const fenceStart = statics.length;
  for (let i = 0; i < 13; i++) {
    let x = -4.7 + i * 0.77;
    cyl('fff0ca', [x, 0.55, -4.8], [0.075, 1.1, 0.075]);
    add('cone', 'fff0ca', [x, 1.13, -4.8], [0.11, 0.19, 0.11]);
  }
  box('ead7ab', [0, 0.5, -4.8], [9.8, 0.1, 0.08]);
  box('ead7ab', [0, 0.88, -4.8], [9.8, 0.1, 0.08]);
  for (let z = -3.8; z < 3.6; z += 0.8) {
    cyl('fff0ca', [-5.05, 0.5, z], [0.075, 1, 0.075]);
    box('ead7ab', [-5.05, 0.68, z], [0.08, 0.08, 0.85]);
  }
  const fenceParts = statics.slice(fenceStart);
  const pondStart = statics.length;
  ball('d9d6ab', [-3.3, 0.035, 1.5], [1.2, 0.06, 1]);
  ball('a5d9dc', [-3.3, 0.085, 1.5], [1.05, 0.03, 0.85]);
  ball('8fb96e', [-3.65, 0.13, 1.7], [0.27, 0.025, 0.22]);
  ball('f4b3a2', [-3.65, 0.21, 1.7], [0.12, 0.09, 0.12]);
  const pondParts = statics.slice(pondStart);
  const houseStart = statics.length;
  // Bakery cottage, gabled roof, chimney, windows, awning, flower box.
  box('fff0ce', [2.2, 1.25, -3.0], [2.9, 2.5, 2.6]);
  box('d8b57e', [2.2, 0.12, -3], [3.2, 0.24, 2.85]);
  box('d88f62', [1.4, 2.8, -3], [1.95, 0.17, 3.05], [0, 0, 0.54]);
  box('e7a16f', [3.0, 2.8, -3], [1.95, 0.17, 3.05], [0, 0, -0.54]);
  for (let i = 0; i < 7; i++)
    box('efbc89', [2.2, 3.3, -4.37 + i * 0.46], [0.16, 0.13, 0.13]);
  box('d5ad83', [3.05, 3.15, -3.7], [0.42, 1.2, 0.43]);
  box('e8c49c', [3.05, 3.78, -3.7], [0.56, 0.14, 0.57]);
  const doorStart = statics.length;
  box('89ad80', [2.1, 0.98, -1.68], [0.88, 1.85, 0.09]);
  ball('e5d8a2', [2.41, 1, -1.6], [0.055, 0.055, 0.055]);
  box('c6e2dc', [2.1, 1.35, -1.61], [0.64, 0.62, 0.06]);
  box('f8f2d3', [2.1, 1.35, -1.56], [0.045, 0.64, 0.04]);
  box('f8f2d3', [2.1, 1.35, -1.56], [0.64, 0.045, 0.04]);
  for (let i = doorStart; i < statics.length; i++) statics[i].door = true;
  for (let x of [1.02, 3.25]) {
    box('d4b788', [x, 1.45, -1.65], [0.65, 0.75, 0.12]);
    box('b5d8d4', [x, 1.45, -1.57], [0.52, 0.61, 0.06]);
    box('fff2ce', [x, 1.45, -1.52], [0.045, 0.63, 0.035]);
    box('fff2ce', [x, 1.45, -1.52], [0.54, 0.045, 0.035]);
  }
  box('e1ba83', [3.25, 0.95, -1.45], [0.8, 0.22, 0.33]);
  for (let i = 0; i < 5; i++) {
    ball('82aa65', [2.95 + i * 0.15, 1.12, -1.42], [0.15, 0.2, 0.13]);
    ball(
      i % 2 ? 'f3da8c' : 'efb39f',
      [2.95 + i * 0.15, 1.3, -1.42],
      [0.1, 0.08, 0.1],
    );
  }
  for (let i = 0; i < 7; i++)
    box(
      i % 2 ? 'fff2cc' : '98b98b',
      [1.11 + i * 0.36, 2.07, -1.24],
      [0.36, 0.12, 0.92],
      [0.16, 0, 0],
    );
  // Door corridor intentionally clear: x 1.55..2.65, z -1.5..1.5.
  const houseParts = statics.slice(houseStart);
  const benchStart = statics.length;
  // Workbench relocated to west courtyard, completely outside the doorway corridor.
  for (let x of [-2.8, -0.6])
    for (let z of [-1.95, -1.28])
      box('b49467', [x, 0.37, z], [0.12, 0.74, 0.12]);
  box('d2b78a', [-1.7, 0.77, -1.6], [2.65, 0.18, 1.0]);
  box('e8d5ac', [-1.7, 0.87, -1.6], [2.75, 0.07, 1.08]);
  for (const part of statics.slice(benchStart)) part.surface = 1;
  for (let i = 0; i < 3; i++) {
    ball('dba15d', [-2.7 + i * 0.43, 1.04, -1.77], [0.19, 0.13, 0.22]);
    box(
      'f5d69d',
      [-2.7 + i * 0.43, 1.14, -1.69],
      [0.035, 0.025, 0.19],
      [0, 0.2, 0],
    );
  }
  // 2-tier traditional bamboo steamer with woven lid, hoops and handle.
  const steamerStart = statics.length;
  cyl('d6b47c', [-0.82, 0.985, -1.77], [0.225, 0.16, 0.225]);
  cyl('a97e48', [-0.82, 0.922, -1.77], [0.236, 0.026, 0.236]);
  cyl('9d713d', [-0.82, 1.062, -1.77], [0.238, 0.028, 0.238]);
  cyl('dfc089', [-0.82, 1.145, -1.77], [0.225, 0.16, 0.225]);
  cyl('a97e48', [-0.82, 1.218, -1.77], [0.238, 0.028, 0.238]);
  cyl('c89f63', [-0.82, 1.248, -1.77], [0.244, 0.042, 0.244]);
  ball('e2c58e', [-0.82, 1.262, -1.77], [0.222, 0.055, 0.222]);
  for (const s of [-1, 1])
    cyl('8f6234', [-0.82 + s * 0.068, 1.318, -1.77], [0.016, 0.05, 0.016]);
  box('9d713d', [-0.82, 1.342, -1.77], [0.155, 0.022, 0.028]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    box(
      '9a6e3c',
      [-0.82 + Math.cos(a) * 0.232, 1.07, -1.77 + Math.sin(a) * 0.232],
      [0.018, 0.31, 0.018],
    );
  }
  for (const part of statics.slice(steamerStart)) {
    part.surface = part.shape === 'ball' ? 2 : 1;
  }
  const benchParts = statics.slice(benchStart);
  for (let i = 0; i < 27; i++) {
    let a = i * 2.399,
      r = 2.5 + (i % 4) * 0.7,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    if (!walkable(x, z) || Math.hypot(x + 3.3, z - 1.5) < 1.6) continue;
    cyl('8eb161', [x, 0.12, z], [0.025, 0.24, 0.025]);
    for (let j = 0; j < 4; j++)
      ball(
        i % 2 ? 'fff2c0' : 'f3c4a6',
        [x + Math.sin(j * 1.57) * 0.065, 0.25, z + Math.cos(j * 1.57) * 0.065],
        [0.065, 0.04, 0.065],
      );
    ball('e7c06c', [x, 0.28, z], [0.04, 0.035, 0.04]);
  }
  function careFacilities(zone) {
    const stations = CARE_STATIONS[zone];
    const w = stations.drink,
      b = stations.bath;
    const bathStart = statics.length;
    box('c0d9d4', [b.x, 0.2, b.z + 0.65], [1.2, 0.4, 0.9]);
    box('f1f3df', [b.x, 0.42, b.z + 0.65], [1.08, 0.12, 0.8]);
    box('99d1d5', [b.x, 0.49, b.z + 0.65], [0.91, 0.04, 0.63]);
    for (let i = 0; i < 6; i++)
      ball(
        'f9f4e6',
        [
          b.x + Math.sin(i * 2.4) * 0.4,
          0.52,
          b.z + 0.65 + Math.cos(i * 2.4) * 0.24,
        ],
        [0.14, 0.08, 0.12],
      );
    cyl('d5bd8c', [b.x + 0.48, 0.74, b.z + 0.91], [0.035, 0.5, 0.035]);
    box('d5bd8c', [b.x + 0.4, 0.97, b.z + 0.91], [0.2, 0.055, 0.055]);
    for (const part of statics.slice(bathStart)) part.group = 'bath';
  }
  careFacilities('yard');
  const yardStatics = statics.slice();
  statics.length = 0;
  // Cutaway interior: open front gives the camera a clear view of pet and furniture.
  box('e1c295', [0, -0.12, 0], [7.4, 0.24, 7]);
  for (let i = 0; i < 12; i++)
    box(
      i % 2 ? 'eed5aa' : 'e6c99b',
      [-3.3 + i * 0.6, 0.015, 0],
      [0.59, 0.035, 6.8],
    );
  const floorParts = statics.slice();
  const wallStart = statics.length;
  box('efe4cc', [0, 1.5, -3.5], [7.4, 3, 0.16]);
  statics[statics.length - 1].cut = 'back';
  box('e8dcc4', [-3.65, 1.5, 0], [0.16, 3, 7]);
  statics[statics.length - 1].cut = 'left';
  box('b6c5a1', [0, 0.12, -3.38], [7.3, 0.24, 0.08]);
  box('b6c5a1', [-3.52, 0.12, 0], [0.08, 0.24, 6.8]);
  box('d2b687', [0, 1.85, -3.37], [1.45, 1.38, 0.08]);
  box('badbdd', [0, 1.85, -3.3], [1.23, 1.17, 0.08]);
  box('fff6da', [0, 1.85, -3.23], [0.055, 1.2, 0.06]);
  box('fff6da', [0, 1.85, -3.23], [1.25, 0.055, 0.06]);
  box('b8c7a2', [-0.82, 1.85, -3.19], [0.22, 1.5, 0.13]);
  box('b8c7a2', [0.82, 1.85, -3.19], [0.22, 1.5, 0.13]);
  const wallParts = statics.slice(wallStart);
  // Interior work counter and cozy sleeping area, clear central path to exit.
  for (let x of [-3.12, -1.2])
    for (let z of [-1.5, -0.9]) box('b49467', [x, 0.38, z], [0.1, 0.76, 0.1]);
  box('e8d5ac', [-2.15, 0.87, -1.2], [2.3, 0.14, 1]);
  const sofaStart = statics.length;
  const sofaTransform = transform(
    [2.3, 0, -0.7],
    [1.7, 1.25, 1.7],
    [0, -Math.PI / 2, 0],
  );
  for (const piece of propParts('sofa')) {
    const roomColors = { '9ebba0': '9bb29c', '8ca98d': '89a68d' };
    statics.push({
      ...piece,
      c: roomColors[piece.c] || piece.c,
      m: M.mul(sofaTransform, piece.m),
    });
  }
  const insideSofaParts = statics.slice(sofaStart);
  const bedStart = statics.length;
  for (const xx of [1.28, 2.52])
    for (const zz of [-2.96, -2.44]) {
      add('softbox', 'bd9c73', [xx, 0.16, zz], [0.09, 0.32, 0.09]);
    }
  add('softbox', 'bd9c73', [1.9, 0.32, -2.7], [1.57, 0.18, 0.8]);
  add('softbox', 'bd9c73', [2.61, 0.53, -2.7], [0.09, 0.72, 0.8]);
  add('softbox', 'f5ebd3', [1.9, 0.47, -2.7], [1.45, 0.2, 0.7]);
  add('softbox', 'e9d7b6', [1.68, 0.59, -2.7], [1.03, 0.075, 0.72]);
  add('softbox', 'e9d7b6', [1.25, 0.43, -2.7], [0.15, 0.37, 0.72]);
  add(
    'softbox',
    'a5b89c',
    [2.34, 0.65, -2.7],
    [0.35, 0.15, 0.54],
    [0, 0, -0.08],
  );
  const bedParts = statics.slice(bedStart);
  cyl('cf9e78', [0.7, 0.13, 1.85], [0.43, 0.25, 0.43]);
  cyl('f5dca4', [0.7, 0.28, 1.85], [0.4, 0.06, 0.4]);
  for (let i = 0; i < 7; i++)
    ball(
      'ddb96f',
      [0.7 + Math.sin(i) * 0.22, 0.33, 1.85 + Math.cos(i) * 0.22],
      [0.07, 0.04, 0.07],
    );
  // Visible exit threshold in the open front wall.
  box('c6b88e', [0, 0.045, 3.12], [1.6, 0.07, 0.45]);
  box('a1b5a0', [-0.8, 1, 3.25], [0.1, 2, 0.1]);
  box('a1b5a0', [0.8, 1, 3.25], [0.1, 2, 0.1]);
  careFacilities('inside');
  const roomStatics = statics.slice();
  statics.length = 0;
  function effectivePlaced() {
    let out = world.placed.slice();
    if (world.preview) {
      const slot = world.catalog?.find((g) => g.id === world.preview)?.slot;
      if (slot)
        out = out.filter(
          (id) => world.catalog?.find((g) => g.id === id)?.slot !== slot,
        );
      out.push(world.preview);
    }
    return out;
  }
  function appearance(ids = effectivePlaced()) {
    const map = {};
    const add = (id, values) => {
      if (ids.includes(id)) Object.assign(map, values);
    };
    add('window_sage', { d4b788: 'a7b89b', fff2ce: 'dce7cd' });
    add('tree_autumn', {
      '7dae69': 'c3a264',
      '96c47b': 'dcc384',
      '87b96c': 'ba955d',
      f3d88c: 'dc986d',
    });
    add('pond_lotus', { a5d9dc: '88c4bc', f4b3a2: 'e6a7bc' });
    add('path_cream', { e8d4a1: 'eee0bd' });
    add('roof_blue', {
      d88f62: '7899ad',
      e7a16f: '96b8c7',
      efbc89: 'bdd4dc',
    });
    add('house_pink', { fff0ce: 'f0d0c6' });
    add('door_blue', { '89ad80': '8cb2bf' });
    add('fence_white', { fff0ca: 'f6f3e8', ead7ab: 'd5dfce' });
    add('ground_sage', { bedc91: '9ebf9c', a4bc75: '8aaa88' });
    add('awning_coral', { '98b98b': 'd9947f' });
    add('bench_walnut', {
      d2b78a: '9d7d65',
      e8d5ac: 'b89576',
      b49467: '94735b',
    });
    add('wall_mint', { efe4cc: 'cbe0d2', e8dcc4: 'bdd5c8' });
    add('floor_oak', {
      eed5aa: 'cba582',
      e6c99b: 'bf9975',
      e1c295: 'ba9575',
    });
    add('sofa_rose', { '9bb29c': 'ce9d9c', '89a68d': 'bc858c' });
    add('bed_linen', { e9d7b6: 'b6cdd3', a5b89c: 'e5e5d0' });
    return map;
  }
  const brain = new Brain(),
    world = { name: '麦麦', placed: [], catalog: [], preview: null };

  const reduced = false;
  // Companion animation uses local +Z as forward.
  function cat(t) {
    const { mode, modeTime, timer, walkPhase } = brain;
    const ids = effectivePlaced();
    const isTabby = ids.includes('coat_gray');
    // Default: creamy-white longhair (photo 2); coat_gray: brown-gray tabby & white (photo 1).
    const coat = isTabby ? '786f66' : 'f6efe3';
    const bib = isTabby ? 'f9f7f2' : 'fffdf9';
    const shadeCoat = isTabby ? '554e47' : 'ead9c3';
    const irisColor = isTabby ? 'b7a56a' : 'd7aa50';
    const blend = (kind, duration) =>
      mode === kind ? clamp(Math.min(modeTime, timer) / duration, 0, 1) : 0;
    const sit = blend('sit', 0.42),
      bath = blend('bath', 0.56);
    const eat = Math.max(blend('eat', 0.4), blend('drink', 0.4));
    const work = mode === 'work' ? 1 : 0;
    const walking = mode === 'walk' ? 1 : 0;
    const stride = walking ? Math.sin(walkPhase) : 0;
    const stepLift = walking ? Math.abs(Math.sin(walkPhase)) : 0;
    const leap =
      mode === 'jump'
        ? Math.max(0, Math.sin((modeTime * Math.PI * 4) / 2.4))
        : 0;
    const play = mode === 'play' ? Math.max(0, Math.sin(t * 7)) : 0;
    const breath = Math.sin(t * 2.6);
    const sway = walking
      ? Math.cos(walkPhase) * 0.045
      : Math.sin(t * 1.35) * 0.016 * (1 - sit) * (1 - bath);
    const bodyRoll = walking
      ? Math.sin(walkPhase) * 0.055
      : Math.sin(t * 1.35) * 0.022 * (1 - bath) +
        work * Math.sin(t * 9) * 0.035 +
        play * Math.sin(t * 7) * 0.06;
    const bodyPitch =
      leap * 0.14 - play * 0.08 + walking * Math.cos(walkPhase * 2) * 0.024;
    const size = 0.83 - 0.2 * bath;
    const base = transform(
      [
        brain.x + sway * Math.cos(brain.yaw),
        0.02 + leap * 0.68 + play * 0.23 + bath * 0.145 + stepLift * 0.032,
        brain.z + 0.65 * bath - sway * Math.sin(brain.yaw),
      ],
      [size, size, size],
      [bodyPitch, brain.yaw, bodyRoll],
    );
    const part = (
      shape,
      c,
      p,
      s,
      r = [0, 0, 0],
      parent = base,
      furry = false,
      glossy = false,
    ) => {
      const piece = item(shape, c, p, s, r);
      piece.group = 'companion';
      if (glossy) {
        piece.surface = 3;
        piece.texture = 'glaze';
      } else if (furry || shape === 'plume' || shape === 'brush') {
        piece.texture = 'fur';
      }
      draw(piece, parent);
    };
    const rise = sit * 0.29 + work * 0.44 - eat * 0.26;
    const chest =
      0.76 + rise + 0.02 * breath + 0.045 * stepLift + play * 0.04;
    const hip =
      0.7 -
      0.33 * sit +
      0.012 * Math.sin(t * 2.6 - 0.5) +
      0.025 * stepLift;
    const front = 0.42 - 0.27 * sit;
    const pitch = -Math.atan2(chest - hip, front + 0.44);
    // Sleek, graceful feline torso & subtle dorsal shading
    part(
      'plume',
      coat,
      [0, (chest + hip) / 2, (front - 0.44) / 2],
      [0.245, 0.265, 0.46 + Math.hypot(chest - hip, front + 0.44) * 0.28],
      [pitch, walking * Math.cos(walkPhase) * 0.05, 0],
    );
    part(
      'plume',
      shadeCoat,
      [0, (chest + hip) / 2 + 0.115, (front - 0.44) / 2 - 0.03],
      [0.185, 0.165, 0.38],
      [pitch, walking * Math.cos(walkPhase) * 0.04, 0],
    );
    // Refined soft snowy chest bib
    part(
      'plume',
      bib,
      [0, chest - 0.03, front + 0.02],
      [0.215 + 0.005 * breath, 0.275 + 0.006 * breath, 0.22],
      [0.22, 0, 0],
    );
    for (const side of [-1, 1]) {
      part(
        'plume',
        bib,
        [side * 0.095, chest - 0.065, front + 0.115],
        [0.11, 0.155, 0.135],
        [0.24, side * 0.16, -side * 0.1],
      );
      const swing = side * stride;
      const hindZ = -0.43 + 0.46 * sit + 0.22 * swing;
      const foreZ =
        front +
        0.08 -
        0.21 * swing +
        0.37 * work +
        play * 0.14 * Math.max(0, Math.sin(t * 8 + side * 1.6));
      const rear =
        0.082 +
        0.155 * Math.max(0, swing) +
        0.16 * leap +
        bath * 0.018 * Math.sin(t * 5.5 + side * 1.5);
      const paw =
        0.082 +
        0.155 * Math.max(0, -swing) +
        work * (0.99 + 0.075 * Math.sin(t * 9 + side)) +
        play * (0.2 + 0.15 * Math.max(0, Math.sin(t * 8 + side * 1.6))) +
        0.12 * leap +
        bath * 0.022 * Math.sin(t * 6.2 - side * 1.5);
      part(
        'plume',
        coat,
        [side * 0.155, hip - 0.06, -0.39 + 0.12 * sit],
        [0.145, 0.235, 0.21],
        [-0.35 + 0.12 * swing, 0, 0],
      );
      part(
        'ball',
        coat,
        [side * 0.16, (hip + rear) / 2, (-0.42 + hindZ) / 2],
        [0.078, (hip - rear) * 0.56 + 0.05, 0.088],
        [-0.35 * sit - 0.26 * swing, 0, 0],
        base,
        true,
      );
      part(
        'ball',
        bib,
        [side * 0.16, rear, hindZ + 0.058],
        [0.086, 0.07, 0.122],
        [0, 0, 0],
        base,
        true,
      );
      const dz = foreZ - front,
        dy = chest - paw;
      part(
        'ball',
        isTabby ? coat : bib,
        [side * 0.125, chest - dy / 2, front + dz / 2],
        [0.076, Math.hypot(dy, dz) / 2 + 0.05, 0.084],
        [-Math.atan2(dz, dy), 0, 0],
        base,
        true,
      );
      // Dainty plush front paw with delicate toe contours
      part(
        'ball',
        bib,
        [side * 0.125, paw, foreZ + 0.032],
        [0.084, 0.068, 0.106],
        [0, 0, 0],
        base,
        true,
      );
      for (const toe of [-1, 0, 1])
        part(
          'ball',
          bib,
          [side * 0.125 + toe * 0.026, paw - 0.012, foreZ + 0.108 - Math.abs(toe) * 0.009],
          [0.026, 0.026, 0.032],
          [0, 0, 0],
          base,
          true,
        );
    }
    const dip = mode === 'drink' ? 0.168 : 0.099;
    const floor = brain.zone === 'inside' ? 0.032 : 0;
    const head = M.mul(
      base,
      transform(
        [
          0,
          chest + 0.315 - (dip - floor / size) * eat,
          front + 0.19 + 0.17 * eat,
        ],
        [1, 1, 1],
        [
          eat * (0.74 + 0.12 * Math.sin(t * 9)) -
            0.095 +
            0.022 * breath -
            play * 0.08 +
            work * 0.06 * Math.sin(t * 9),
          (1 - eat) * (0.18 * Math.sin(t * 0.95) + 0.07 * Math.sin(t * 2.1)) +
            play * 0.16 * Math.sin(t * 5.2) +
            walking * 0.06 * Math.cos(walkPhase),
          bath * 0.13 * Math.sin(t * 7.5) +
            (1 - eat) * (1 - bath) * 0.085 * Math.sin(t * 0.72 + 0.6) +
            play * 0.1 * Math.sin(t * 6.5),
        ],
      ),
    );
    const face = (
      shape,
      c,
      p,
      s,
      r = [0, 0, 0],
      furry = false,
      glossy = false,
    ) => part(shape, c, p, s, r, head, furry, glossy);
    // Delicate sculpted feline head, soft cheeks & nose bridge
    face('plume', coat, [0, 0.015, 0], [0.295, 0.262, 0.272], [0, 0, 0], true);
    face('ball', bib, [0, -0.024, 0.238], [0.05, 0.058, 0.082], [0.16, 0, 0], true);
    face('ball', bib, [0, -0.142, 0.26], [0.064, 0.042, 0.056], [0, 0, 0], true);
    const blink = Math.max(0.06, Math.min(1, Math.abs((t % 4) - 3.8) * 13));
    const earPerk = (play + leap) * 0.12 - sit * 0.06 - eat * 0.08;
    for (const side of [-1, 1]) {
      // Softly blended cheeks
      face(
        'plume',
        coat,
        [side * 0.142, -0.055, 0.128],
        [0.125, 0.11, 0.12],
        [0, side * 0.22, 0],
        true,
      );
      const twitch =
        Math.pow(Math.max(0, Math.sin(t * 1.85 + side * 2.3)), 18) * 0.32;
      const earRot = [
        earPerk + twitch * 0.5,
        side * twitch * 0.4,
        -side * (0.2 + twitch * 0.65 - earPerk * 0.4),
      ];
      face(
        'ear',
        coat,
        [side * 0.168, 0.165, -0.015],
        [0.125, 0.275, 0.092],
        earRot,
        true,
      );
      face(
        'ear',
        'efb8af',
        [side * 0.17, 0.19, 0.026],
        [0.082, 0.195, 0.064],
        earRot,
      );
      // Delicate white inner ear-tuft
      face(
        'plume',
        bib,
        [side * 0.14, 0.19, 0.048],
        [0.036, 0.045, 0.028],
        earRot,
        true,
      );
      // Glossy expressive almond eyes: dark eyeliner, luminous iris, vertical pupil, dual catchlights
      const x = side * 0.118;
      const eyeTilt = [0, side * 0.12, side * 0.09];
      face('ball', '2b231e', [x, 0.026, 0.246], [0.076, 0.062 * blink, 0.03], eyeTilt, false, true);
      face('ball', irisColor, [x, 0.027, 0.256], [0.066, 0.055 * blink, 0.028], eyeTilt, false, true);
      face('ball', '141618', [x, 0.027, 0.276], [0.022, 0.05 * blink, 0.016], eyeTilt, false, true);
      face('ball', 'ffffff', [x - 0.018, 0.046, 0.29], [0.014, 0.014 * blink, 0.008], [0, 0, 0], false, true);
      face('ball', 'ffffff', [x + 0.014, 0.012, 0.288], [0.006, 0.006 * blink, 0.005], [0, 0, 0], false, true);
      // Neat white whisker pads
      face(
        'ball',
        bib,
        [side * 0.056, -0.096, 0.278],
        [0.072, 0.052, 0.058],
        [0, 0, 0],
        true,
      );
      for (let i = 0; i < 4; i++)
        face(
          'cyl',
          'ece8df',
          [side * 0.2, -0.094 - i * 0.014, 0.302],
          [0.0022, 0.28, 0.0022],
          [0, 0, side * (1.72 - i * 0.09)],
        );
    }
    // Delicate glossy pink nose + subtle mouth line
    face('ball', 'e39590', [0, -0.064, 0.332], [0.034, 0.023, 0.02], [0, 0, 0], false, true);
    face('ball', '6b514c', [0, -0.104, 0.312], [0.018, 0.011, 0.011]);
    if (eat)
      face(
        'ball',
        'da9c93',
        [0, -0.166, 0.365],
        [0.036, 0.022 + 0.018 * Math.sin(t * 9), 0.02],
      );
    if (ids.includes('hat_beret'))
      face(
        'ball',
        '9e514d',
        [0, 0.26, 0.04],
        [0.26, 0.098, 0.24],
        [0, 0, 0.23],
      );
    if (ids.includes('outfit_berry')) {
      part(
        'plume',
        '9b455e',
        [0, (chest + hip) / 2, 0.015],
        [0.265, 0.282, 0.49],
        [pitch, 0, 0],
      );
      part(
        'ball',
        'ddb69c',
        [0, chest + 0.04, front + 0.24],
        [0.105, 0.06, 0.058],
      );
    }

    // Sleek continuous feline tail curving backward & upward with smooth 3D sway.
    const wagSpeed =
      play || leap ? 7.0 : work ? 4.8 : walking ? 4.4 : bath ? 5.6 : 2.6;
    const wagAmp =
      play || leap
        ? 0.52
        : work
          ? 0.38
          : walking
            ? 0.36
            : bath
              ? 0.32
              : sit
                ? 0.26
                : 0.34;
    const tailPitch =
      (sit ? -0.32 : bath ? 0.28 : play || leap ? 0.34 : 0.1) +
      Math.sin(t * wagSpeed * 0.5) * 0.14;
    const tailYaw =
      Math.sin(t * wagSpeed) * wagAmp + Math.sin(t * wagSpeed * 0.45) * 0.09;
    const tailRoll = Math.cos(t * wagSpeed) * wagAmp * 0.38;
    part(
      'brush',
      coat,
      [0, hip - 0.02, -0.47],
      [0.95, 0.95, 0.95],
      [tailPitch, tailYaw, tailRoll],
      base,
      true,
    );
  }

  function propParts(id, x = 0, z = 0) {
    const modelKey = id + ':' + x + ':' + z;
    if (propModelCache.has(modelKey)) return propModelCache.get(modelKey);
    const parts = [];
    function part(shape, color, position, scale, rotation, surface = 0) {
      const object = item(shape, color, position, scale, rotation);
      object.surface = surface;
      parts.push(object);
    }
    function stem(start, end, radius, color, surface = 0) {
      const delta = V.sub(end, start);
      const length = Math.hypot(...delta);
      part(
        'cyl',
        color,
        start.map((v, i) => (v + end[i]) / 2),
        [radius, length, radius],
        [
          Math.acos(clamp(delta[1] / length, -1, 1)),
          Math.atan2(delta[0], delta[2]),
          0,
        ],
        surface,
      );
    }
    if (id === 'plant') {
      part('cyl', 'bd8e73', [x, 0.23, z], [0.21, 0.43, 0.21], null, 3);
      part('cyl', 'd4aa8a', [x, 0.45, z], [0.235, 0.065, 0.235], null, 3);
      part('cyl', '685747', [x, 0.486, z], [0.19, 0.012, 0.19]);
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.4;
        const end = [
          x + Math.sin(angle) * 0.19,
          0.65 + i * 0.065,
          z + Math.cos(angle) * 0.16,
        ];
        stem([x, 0.47, z], end, 0.012, '68875a');
        part(
          'ball',
          i % 2 ? '789d6a' : '8db178',
          end,
          [0.15, 0.045, 0.075],
          [0, angle, 0.25],
        );
        stem(
          end,
          [
            end[0] + Math.cos(angle) * 0.12,
            end[1] + 0.008,
            end[2] - Math.sin(angle) * 0.08,
          ],
          0.004,
          'acc895',
        );
      }
      part('cyl', 'b28267', [x, 0.035, z], [0.25, 0.04, 0.25], null, 3);
    } else if (id === 'flowers') {
      part('ball', 'efe3c9', [x, 0.25, z], [0.21, 0.25, 0.17], null, 3);
      part('cyl', 'e9dcc0', [x, 0.48, z], [0.115, 0.15, 0.115], null, 3);
      for (let i = 0; i < 5; i++) {
        const center = [
          x + Math.sin(i * 2.4) * 0.2,
          0.77 + (i % 3) * 0.09,
          z + Math.cos(i * 2.4) * 0.15,
        ];
        stem([x, 0.5, z], center, 0.009, '7b995e');
        for (let j = 0; j < 6; j++) {
          const angle = (j * Math.PI) / 3;
          part(
            'ball',
            i % 2 ? 'fff6df' : 'f3dcad',
            [
              center[0] + Math.sin(angle) * 0.065,
              center[1],
              center[2] + Math.cos(angle) * 0.065,
            ],
            [0.052, 0.025, 0.052],
          );
        }
        part('ball', 'd8b163', center, [0.041, 0.03, 0.041]);
      }
    } else if (id === 'lamp') {
      part('cyl', 'b69970', [x, 0.045, z], [0.24, 0.07, 0.24], null, 1);
      part('cyl', 'dfd3b3', [x, 0.41, z], [0.065, 0.69, 0.065], null, 3);
      part('cyl', 'b89b73', [x, 0.69, z], [0.11, 0.045, 0.11], null, 4);
      part('ball', 'ca8c74', [x, 0.84, z], [0.42, 0.2, 0.42], null, 3);
      part('cyl', 'f4dfb5', [x, 0.805, z], [0.36, 0.025, 0.36]);
      for (let i = 0; i < 6; i++) {
        part(
          'ball',
          'fff0d5',
          [x + Math.sin(i * 2.4) * 0.24, 1.018, z + Math.cos(i * 2.4) * 0.2],
          [0.052, 0.012, 0.052],
          null,
          3,
        );
      }
      stem([x + 0.08, 0.75, z], [x + 0.08, 0.46, z], 0.006, 'a58e64', 4);
      part(
        'ball',
        'b89764',
        [x + 0.08, 0.44, z],
        [0.022, 0.03, 0.022],
        null,
        4,
      );
    } else if (id === 'sofa') {
      for (const xx of [-0.43, 0.43])
        for (const zz of [-0.2, 0.2]) {
          part(
            'cyl',
            '9c7858',
            [x + xx, 0.095, z + zz],
            [0.045, 0.19, 0.045],
            null,
            1,
          );
        }
      part('softbox', '8ca98d', [x, 0.27, z], [1.12, 0.28, 0.66], null, 2);
      part(
        'softbox',
        '8ca98d',
        [x, 0.64, z - 0.25],
        [1.1, 0.58, 0.15],
        [-0.08, 0, 0],
        2,
      );
      for (const side of [-1, 1]) {
        part(
          'softbox',
          '9ebba0',
          [x + side * 0.245, 0.47, z + 0.025],
          [0.47, 0.17, 0.5],
          null,
          2,
        );
        part(
          'softbox',
          'aec4a8',
          [x + side * 0.245, 0.72, z - 0.14],
          [0.46, 0.37, 0.13],
          [-0.1, 0, 0],
          2,
        );
        part(
          'softbox',
          '8ca98d',
          [x + side * 0.53, 0.52, z],
          [0.16, 0.37, 0.67],
          null,
          2,
        );
        stem(
          [x + side * 0.245 - 0.2, 0.5, z + 0.265],
          [x + side * 0.245 + 0.2, 0.5, z + 0.265],
          0.005,
          'c6d3ba',
        );
      }
      part(
        'softbox',
        'ead6bb',
        [x - 0.31, 0.7, z + 0.02],
        [0.27, 0.26, 0.1],
        [-0.1, 0.18, -0.18],
        2,
      );
      part('ball', 'd1bfa5', [x - 0.31, 0.7, z + 0.078], [0.018, 0.018, 0.008]);
    } else if (id === 'books') {
      for (let j = 0; j < 3; j++) {
        const yy = 0.07 + j * 0.12;
        const cover = ['b98670', '91a99a', 'd4b97e'][j];
        part('softbox', cover, [x, yy, z], [0.53, 0.115, 0.37], null, 2);
        part('box', 'efe5c9', [x + 0.018, yy, z + 0.01], [0.47, 0.074, 0.335]);
        part(
          'softbox',
          cover,
          [x - 0.25, yy, z],
          [0.035, 0.115, 0.37],
          null,
          2,
        );
        for (let page = 0; page < 3; page++) {
          part(
            'box',
            'd9ceb3',
            [x + 0.019, yy - 0.022 + page * 0.022, z + 0.179],
            [0.46, 0.002, 0.002],
          );
        }
      }
      part('box', 'be8c78', [x + 0.1, 0.34, z + 0.21], [0.045, 0.002, 0.14]);
    } else if (id === 'rug') {
      const circles = [
        [0, 0, 0.45],
        [-0.32, 0, 0.3],
        [0.32, 0, 0.3],
        [-0.17, -0.22, 0.28],
        [0.17, -0.22, 0.28],
      ];
      for (const [dx, dz, radius] of circles) {
        part(
          'ball',
          'c8b995',
          [x + dx, 0.032, z + dz],
          [radius, 0.028, radius * 0.75],
          null,
          2,
        );
        part(
          'ball',
          'eee2b9',
          [x + dx, 0.055, z + dz],
          [radius * 0.96, 0.025, radius * 0.72],
          null,
          2,
        );
      }
      for (let i = 0; i < 11; i++) {
        part(
          'cyl',
          'ded1ad',
          [x - 0.42 + i * 0.085, 0.078, z + 0.13],
          [0.004, 0.006, 0.004],
        );
      }
    }
    propModelCache.set(modelKey, parts);
    return parts;
  }

  function renderDecor(t) {
    const props = effectivePlaced().filter((id) => PROP_SPOTS[id]);
    for (const id of props) {
      const [x, z] = PROP_SPOTS[id][brain.zone];
      for (const piece of propParts(id, x, z)) draw(piece);
    }
    if (brain.mode === 'work') {
      const wx = brain.zone === 'inside' ? -2.15 : -1.7,
        wz = brain.zone === 'inside' ? -0.78 : -1.18;
      draw(
        item(
          'ball',
          'f2d4a3',
          [wx, 0.97, wz],
          [0.28 + Math.sin(t * 8) * 0.02, 0.08, 0.2],
        ),
      );
      for (let i = 0; i < 5; i++) {
        let f = (t * 1.3 + i * 0.2) % 1;
        draw(
          item(
            'ball',
            'fff1da',
            [
              wx + Math.sin(i * 4) * f * 0.35,
              1.04 + f * 0.6,
              wz + Math.cos(i) * f * 0.3,
            ],
            [0.025 * (1 - f) + 0.006, 0.025, 0.025],
          ),
        );
      }
    }
    if (brain.mode === 'bath') {
      const b = CARE_STATIONS[brain.zone].bath;
      for (let i = 0; i < 12; i++) {
        const f = (t * 0.55 + i / 12) % 1;
        draw(
          item(
            'ball',
            i % 3 ? 'f7f5e5' : 'b9e0e2',
            [
              b.x + Math.sin(i * 2.4) * 0.58,
              0.6 + f * 1.7,
              b.z + 0.65 + Math.cos(i * 2.4) * 0.42,
            ],
            [0.06 + f * 0.035, 0.065, 0.06],
          ),
        );
      }
      draw(
        item(
          'box',
          '9acdd0',
          [brain.x + 0.4, 1.1 + Math.sin(t * 10) * 0.12, brain.z + 0.65],
          [0.22, 0.15, 0.08],
        ),
      );
    }
    if (brain.mode === 'drink') {
      const w = CARE_STATIONS[brain.zone].drink;
      const t0 = (t * 1.6) % 1;
      draw(
        item(
          'ball',
          'd9eaea',
          [w.x, w.y + 0.25, w.bowlZ - 0.045],
          [0.03 + t0 * 0.09, 0.002, 0.013 + t0 * 0.055],
        ),
      );
    }
    if (brain.mode === 'play') {
      draw(
        item(
          'ball',
          'd9947c',
          [
            brain.x + Math.sin(t * 4) * 0.8,
            0.18 + Math.abs(Math.sin(t * 6)) * 0.18,
            brain.z + 0.7,
          ],
          [0.18, 0.18, 0.18],
        ),
      );
    }
    if (brain.path.length) {
      const end = brain.path[brain.path.length - 1];
      draw(
        item(
          'cyl',
          'ead07d',
          [end.x, 0.035, end.z],
          [0.18 + Math.sin(t * 5) * 0.02, 0.025, 0.18],
          null,
          true,
        ),
      );
    }
    if (brain.zone === 'yard')
      for (let i = 0; i < 3; i++) {
        const y = 3.86 + ((t * 0.25 + i * 0.5) % 1.7);
        draw(
          item(
            'ball',
            'e9eee2',
            [3.05 + Math.sin(t + i) * 0.08, y, -3.7],
            [0.13 + i * 0.04, 0.12 + i * 0.04, 0.13 + i * 0.04],
          ),
        );
      }
  }

  function refreshNavigation() {
    const next = effectivePlaced().filter((id) => PROP_SPOTS[id]);
    if (next.join(',') === activeDecor.join(',')) return;
    activeDecor = next;
    if (!walkable(brain.x, brain.z, brain.zone)) {
      const origin = { x: brain.x, z: brain.z };
      outer: for (let r = 0.32; r < 3; r += 0.32)
        for (let i = 0; i < 16; i++) {
          const x = origin.x + Math.sin((i * Math.PI) / 8) * r,
            z = origin.z + Math.cos((i * Math.PI) / 8) * r;
          if (walkable(x, z, brain.zone)) {
            brain.x = x;
            brain.z = z;
            break outer;
          }
        }
    }
    if (brain.path.length) {
      const dest = brain.path[brain.path.length - 1],
        arrival = brain.arrival;
      brain.path = [];
      brain.mode = 'idle';
      brain.timer = 0.5;
      brain.go(dest, arrival);
    }
  }

  // Keep the original pivot for the panelled door and all of its mouldings.
  const oldDoor = yardStatics.filter((part) => part.door);
  const panels = oldDoor.slice(0, 2);
  for (const x of [1.9, 2.3]) {
    for (const y of [0.53, 1.41]) {
      panels.push(item('box', '89ad80', [x, y, -1.617], [0.326, 0.76, 0.043]));
      panels.push(item('box', '89ad80', [x, y, -1.59], [0.255, 0.692, 0.027]));
    }
  }
  panels[1].m = transform([2.475, 1, -1.546], [0.044, 0.044, 0.044]);
  for (const part of panels) part.door = true;
  yardStatics.splice(
    yardStatics.indexOf(oldDoor[0]),
    oldDoor.length,
    ...panels,
  );
  // Feed geometry, click targets and the cat share the same approach coordinates.
  for (const zone of ['yard', 'inside']) {
    const stations = CARE_STATIONS[zone];
    const parts = zone === 'yard' ? yardStatics : roomStatics;
    for (const kind of ['eat', 'drink']) {
      const place = stations[kind];
      place.bowlZ = place.z + 0.85;
      place.y = zone === 'inside' ? 0.032 : 0;
      const bowl = item(
        'porcelain',
        'fffaf1',
        [place.x, place.y, place.bowlZ],
        [1, 1, 1],
      );
      bowl.group = kind;
      bowl.texture = 'porcelain';
      bowl.surface = 3;
      parts.push(bowl);
    }
  }
  const groups = new Map();
  for (const [name, parts] of Object.entries({
    bed: bedParts,
    sofa: insideSofaParts,
    ground: groundParts,
    path: pathParts,
    floor: floorParts,
    wall: wallParts,
    tree: yardStatics.slice(treeStart, fenceStart),
    fence: fenceParts,
    pond: pondParts,
    house: houseParts,
  }))
    for (const part of parts) groups.set(part, name);
  return {
    meshes,
    brain,
    piece: item,
    stations: CARE_STATIONS,
    walkable: (x, z) => walkable(x, z, brain.zone),
    sync(snapshot) {
      world.name = snapshot.name;
      world.placed = snapshot.placed || [];
      world.catalog = snapshot.catalog || [];
      refreshNavigation();
      brain.sync(snapshot.workStart !== null);
    },
    preview(id) {
      world.preview = id || null;
      refreshNavigation();
    },
    effectivePlaced,
    tick(dt) {
      brain.tick(dt);
      dynamic = [];
      renderDecor(brain.elapsed);
      cat(brain.elapsed);
      const colors = appearance();
      const open =
        brain.zone === 'yard' && Math.hypot(brain.x - 2.1, brain.z + 1) < 1.25;
      const hinge = M.mul(
        M.translation(1.66, 0, -1.68),
        M.mul(M.ry(open ? -1.2 : 0), M.translation(-1.66, 0, 1.68)),
      );
      const statics = (brain.zone === 'inside' ? roomStatics : yardStatics).map(
        (piece) => ({
          ...piece,
          group: groups.get(piece) || piece.group,
          c: colors[piece.c] || piece.c,
          m: piece.door ? M.mul(hinge, piece.m) : piece.m,
        }),
      );
      return { zone: brain.zone, statics, dynamic };
    },
  };
}
