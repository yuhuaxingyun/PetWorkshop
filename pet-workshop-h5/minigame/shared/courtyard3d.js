// Generated from client/courtyard3d.ts by npm run build. Edit client/courtyard3d.ts instead.
"use strict";
/* Little Paw Days: original dependency-free WebGL courtyard and procedural character. */
(function (global) {
    'use strict';
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const mix = (a, b, t) => a + (b - a) * t;
    const V = {
        sub: (a, b) => [
            a[0] - b[0],
            a[1] - b[1],
            a[2] - b[2],
        ],
        dot: (a, b) => a.reduce((n, v, i) => n + v * b[i], 0),
        cross: (a, b) => [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
        ],
        norm: (a) => {
            const d = Math.hypot(a[0], a[1], a[2]) || 1;
            return [a[0] / d, a[1] / d, a[2] / d];
        },
    };
    const M = {
        identity: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        mul: (a, b) => {
            const r = new Array(16).fill(0);
            for (let c = 0; c < 4; c++)
                for (let y = 0; y < 4; y++)
                    for (let k = 0; k < 4; k++)
                        r[c * 4 + y] += a[k * 4 + y] * b[c * 4 + k];
            return r;
        },
        translation: (x, y, z) => [
            1,
            0,
            0,
            0,
            0,
            1,
            0,
            0,
            0,
            0,
            1,
            0,
            x,
            y,
            z,
            1,
        ],
        scale: (x, y, z) => [
            x,
            0,
            0,
            0,
            0,
            y,
            0,
            0,
            0,
            0,
            z,
            0,
            0,
            0,
            0,
            1,
        ],
        rx: (a) => {
            const c = Math.cos(a), s = Math.sin(a);
            return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
        },
        ry: (a) => {
            const c = Math.cos(a), s = Math.sin(a);
            return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
        },
        rz: (a) => {
            const c = Math.cos(a), s = Math.sin(a);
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
            const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x);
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
            const v = [p[0], p[1], p[2], 1], r = [0, 0, 0, 0];
            for (let y = 0; y < 4; y++)
                for (let k = 0; k < 4; k++)
                    r[y] += a[k * 4 + y] * v[k];
            return [r[0] / r[3], r[1] / r[3], r[2] / r[3]];
        },
        inverse: (a) => {
            const rows = Array.from({ length: 4 }, (_, i) => [
                ...Array.from({ length: 4 }, (_, j) => a[j * 4 + i]),
                ...Array.from({ length: 4 }, (_, j) => (i === j ? 1 : 0)),
            ]);
            for (let i = 0; i < 4; i++) {
                let best = i;
                for (let j = i + 1; j < 4; j++)
                    if (Math.abs(rows[j][i]) > Math.abs(rows[best][i]))
                        best = j;
                [rows[i], rows[best]] = [rows[best], rows[i]];
                const p = rows[i][i];
                if (Math.abs(p) < 1e-9)
                    return null;
                rows[i] = rows[i].map((v) => v / p);
                for (let j = 0; j < 4; j++)
                    if (j !== i) {
                        const f = rows[j][i];
                        rows[j] = rows[j].map((v, k) => v - f * rows[i][k]);
                    }
            }
            return Array.from({ length: 16 }, (_, i) => rows[i % 4][4 + Math.floor(i / 4)]);
        },
    };
    function transform(p = [0, 0, 0], s = [1, 1, 1], r) {
        const rot = r || [0, 0, 0];
        return M.mul(M.translation(p[0], p[1], p[2]), M.mul(M.ry(rot[1]), M.mul(M.rx(rot[0]), M.mul(M.rz(rot[2]), M.scale(s[0], s[1], s[2])))));
    }
    function color(hex) {
        const parts = hex.match(/\w\w/g) || ['ff', 'ff', 'ff'];
        return [
            parseInt(parts[0], 16) / 255,
            parseInt(parts[1], 16) / 255,
            parseInt(parts[2], 16) / 255,
        ];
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
            eat: { x: -0.75, z: 2.15 },
            drink: { x: -1.45, z: 0.4 },
            bath: { x: 2.65, z: 1.85 },
        },
        inside: {
            eat: { x: 0.7, z: 1.15 },
            drink: { x: -0.65, z: 0.2 },
            bath: { x: 0.15, z: -1.5 },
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
    const STEP = 0.32, LIMIT = 4.5;
    let activeDecor = [];
    const PROP_SPOTS = {
        plant: { yard: [-4.1, -0.5], inside: [-3, 2.1], r: 0.3 },
        rug: { yard: [-0.7, 3.7], inside: [0, 0.9], r: 0 },
        lamp: { yard: [3.9, 3.4], inside: [2.8, 2.1], r: 0.25 },
        flowers: { yard: [-2.9, 3.7], inside: [-2.2, 2.3], r: 0.3 },
        books: { yard: [-1.9, 3.8], inside: [-1.2, 2.4], r: 0.25 },
        sofa: { yard: [1.2, 3.6], inside: [2.1, 1.9], r: 0.65 },
    };
    function decorBlocked(x, z, zone) {
        return activeDecor.some((id) => {
            const p = PROP_SPOTS[id];
            if (!p || !p.r)
                return false;
            const [px, pz] = p[zone];
            return Math.hypot(x - px, z - pz) < p.r + 0.22;
        });
    }
    const INSIDE_OBSTACLES = [
        { x: -2.15, z: -1.2, w: 1.15, d: 0.65 },
        { x: 2.3, z: -0.7, w: 0.65, d: 1.2 },
        { x: 1.9, z: -2.7, w: 0.8, d: 0.42 },
    ];
    function walkable(x, z, zone = 'yard') {
        const stations = CARE_STATIONS[zone];
        const tub = stations.bath, water = stations.drink;
        if (Math.abs(x - tub.x) < 0.72 && Math.abs(z - (tub.z + 0.65)) < 0.57)
            return false;
        if (Math.hypot(x - water.x, z - (water.z + 0.7)) < 0.45)
            return false;
        if (decorBlocked(x, z, zone))
            return false;
        if (zone === 'inside') {
            if (Math.abs(x) > 3.3 || z < -3 || z > 2.95)
                return false;
            return !INSIDE_OBSTACLES.some((o) => Math.abs(x - o.x) < o.w + 0.22 && Math.abs(z - o.z) < o.d + 0.22);
        }
        if (Math.abs(x) > LIMIT || z < -4.5 || z > 4.4)
            return false;
        return !OBSTACLES.some((o) => o.r !== undefined
            ? Math.hypot(x - o.x, z - o.z) < o.r + 0.25
            : Math.abs(x - o.x) < o.w + 0.25 && Math.abs(z - o.z) < o.d + 0.25);
    }
    function route(from, to, zone = 'yard') {
        const free = (x, z) => walkable(x, z, zone);
        if (!free(to.x, to.z))
            return null;
        const index = (v) => Math.round(v / STEP), key = (x, z) => x + ',' + z;
        const sx = index(from.x), sz = index(from.z), ex = index(to.x), ez = index(to.z);
        if (!free(ex * STEP, ez * STEP))
            return null;
        const start = { x: sx, z: sz, g: 0, f: 0, parent: null }, open = [start], seen = new Map([[key(sx, sz), start]]), closed = new Set();
        let found = null;
        for (let iter = 0; open.length && iter < 2200; iter++) {
            open.sort((a, b) => a.f - b.f);
            const c = open.shift();
            const ck = key(c.x, c.z);
            if (closed.has(ck))
                continue;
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
                const nx = c.x + dx, nz = c.z + dz, k = key(nx, nz);
                if (closed.has(k) || !free(nx * STEP, nz * STEP))
                    continue;
                if (dx &&
                    dz &&
                    (!free((c.x + dx) * STEP, c.z * STEP) ||
                        !free(c.x * STEP, (c.z + dz) * STEP)))
                    continue;
                const g = c.g + Math.hypot(dx, dz), prev = seen.get(k);
                if (prev && g >= prev.g)
                    continue;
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
        if (!found)
            return null;
        const path = [];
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
            return this.go(this.zone === 'yard' ? { x: 2.1, z: -1 } : { x: 0, z: 2.7 }, this.zone === 'yard' ? 'enter' : 'exit');
        }
        workPoint() {
            return this.zone === 'yard'
                ? { x: -1.7, z: -0.55 }
                : { x: -2.15, z: -0.17 };
        }
        go(target, arrival = 'idle') {
            const p = route(this, target, this.zone);
            if (!p)
                return false;
            this.path = p;
            this.arrival = arrival;
            this.mode = 'walk';
            return true;
        }
        act(kind) {
            if (!Object.prototype.hasOwnProperty.call(ACTION_DURATION, kind))
                return false;
            const action = kind;
            const stations = CARE_STATIONS[this.zone];
            if (stations[action])
                return this.go(stations[action], action);
            this.path = [];
            this.mode = action;
            this.modeTime = 0;
            this.timer = ACTION_DURATION[action];
            return true;
        }
        sync(working) {
            if (working && !this.working) {
                this.working = true;
                this.go(this.workPoint(), 'work');
            }
            else if (!working && this.working) {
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
            if (this.mode !== 'walk')
                this.modeTime += dt;
            if (this.mode === 'walk') {
                const next = this.path[0];
                if (!next) {
                    if (this.arrival === 'enter' || this.arrival === 'exit') {
                        this.setZone(this.arrival === 'enter' ? 'inside' : 'yard');
                        return;
                    }
                    this.mode = this.arrival;
                    this.modeTime = 0;
                    const dur = ACTION_DURATION[this.mode];
                    this.timer = dur || (this.mode === 'work' ? 999 : 2);
                    return;
                }
                const dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz), step = dt * 1.35;
                if (d <= step) {
                    this.x = next.x;
                    this.z = next.z;
                    this.path.shift();
                }
                else {
                    this.x += (dx / d) * step;
                    this.z += (dz / d) * step;
                }
                const angle = Math.atan2(dx, dz), delta = Math.atan2(Math.sin(angle - this.yaw), Math.cos(angle - this.yaw));
                this.yaw += delta * Math.min(1, dt * 12);
                this.walkPhase += dt * 10;
            }
            else if (this.mode === 'work') {
                this.yaw = mix(this.yaw, Math.PI, dt * 6);
                if (!this.working) {
                    this.mode = 'idle';
                    this.timer = 2;
                }
            }
            else {
                this.timer -= dt;
                if (['eat', 'drink', 'bath', 'sit'].includes(this.mode))
                    this.yaw = mix(this.yaw, 0, dt * 5);
                if (this.timer <= 0) {
                    if (this.working) {
                        this.go(this.workPoint(), 'work');
                    }
                    else {
                        const options = this.zone === 'inside'
                            ? [
                                { x: 0, z: 0 },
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
    global.CourtyardMath = {
        M,
        route,
        walkable,
        Brain,
        OBSTACLES,
        INSIDE_OBSTACLES,
        CARE_STATIONS,
        ACTION_DURATION,
    };
    const host = global.PetWorldHost;
    const document = global.document;
    if (!document && !host)
        return;
    const requestAnimationFrame = host
        ? host.requestFrame
        : global.requestAnimationFrame.bind(global);
    const cancelAnimationFrame = host
        ? host.cancelFrame
        : global.cancelAnimationFrame.bind(global);
    const stage = host
        ? host.stage
        : document.querySelector('#scene');
    if (!stage)
        return;
    const canvas = host
        ? host.canvas
        : document.createElement('canvas');
    const hint = host
        ? { hidden: false, innerHTML: '' }
        : document.createElement('div');
    if (!host) {
        canvas.id = 'world3d';
        canvas.setAttribute('aria-label', '可旋转的3D庭院。拖动旋转，点击空地让宠物走过去。');
        canvas.setAttribute('role', 'img');
        stage.insertBefore(canvas, stage.firstChild);
        const hintEl = hint;
        hintEl.id = 'world-loading';
        hintEl.innerHTML =
            '<b>正在搭建 3D 小庭院</b><span>种好树，再把小店长接过来…</span>';
        stage.append(hintEl);
    }
    function setSceneLabel(id, text) {
        if (host)
            host.setLabel(id, text);
        else {
            const el = document.querySelector(id);
            if (el)
                el.textContent = text;
        }
    }
    let gl;
    try {
        const ctx = canvas.getContext('webgl', {
            antialias: true,
            alpha: false,
            powerPreference: 'low-power',
        });
        if (!ctx)
            throw Error('WebGL unavailable');
        gl = ctx;
    }
    catch (e) {
        hint.innerHTML =
            '<b>当前设备未能开启 3D</b><span>已保留 2D 庭院，可继续喂食和营业。</span><button onclick="this.parentElement.remove()">继续体验</button>';
        canvas.remove();
        if (host)
            host.onError(e);
        return;
    }
    try {
        const vert = `
      attribute vec3 aPosition;
      attribute vec3 aNormal;
      uniform mat4 uModel;
      uniform mat4 uVP;
      uniform mat3 uNormal;
      varying vec3 vNormal;
      varying vec3 vPosition;

      void main() {
        vec4 world = uModel * vec4(aPosition, 1.0);
        vNormal = normalize(uNormal * aNormal);
        vPosition = world.xyz;
        gl_Position = uVP * world;
      }
    `;
        const frag = `
      precision mediump float;
      varying vec3 vNormal;
      varying vec3 vPosition;
      uniform vec3 uColor;
      uniform vec3 uEye;
      uniform float uUnlit;
      uniform vec3 uTint;
      uniform float uSurface;

      void main() {
        vec3 normal = normalize(vNormal);
        vec3 direction = normalize(vec3(-0.6, 1.0, 0.7));
        float light = max(dot(normal, direction), 0.0);
        float hemisphere = normal.y * 0.13;
        float surfaceGrain = 0.0;
        float shine = 0.0;
        if (uSurface > 0.5 && uSurface < 1.5) {
          // Wood grain follows the same world-space surface in cards and scenes.
          surfaceGrain = sin(vPosition.x * 26.0 + sin(vPosition.z * 3.0)) * 0.025;
        } else if (uSurface > 1.5 && uSurface < 2.5) {
          surfaceGrain = sin(vPosition.x * 65.0) * sin(vPosition.z * 59.0 + vPosition.y * 61.0) * 0.018;
        } else if (uSurface > 4.5 && uSurface < 5.5) {
          float rows = smoothstep(0.91, 0.99, abs(sin(vPosition.y * 11.0)));
          float joints = smoothstep(0.95, 0.995, abs(sin(vPosition.z * 9.0 + sin(vPosition.y * 11.0))));
          surfaceGrain = -rows * 0.055 - joints * 0.025;
        } else if (uSurface > 2.5 && uSurface < 4.5) {
          vec3 viewDirection = normalize(uEye - vPosition);
          float highlight = max(dot(reflect(-direction, normal), viewDirection), 0.0);
          shine = pow(highlight, uSurface > 3.5 ? 48.0 : 30.0) * (uSurface > 3.5 ? 0.22 : 0.1);
        }
        vec3 lit = uColor * (0.66 + light * 0.36 + hemisphere + surfaceGrain);
        lit += vec3(shine) * vec3(1.0, 0.96, 0.84);
        lit = mix(lit, uColor, uUnlit) * uTint;
        float fog = smoothstep(22.0, 48.0, distance(vPosition, uEye));
        gl_FragColor = vec4(mix(lit, vec3(0.78, 0.9, 0.92), fog), 1.0);
      }
    `;
        function shader(type, src) {
            const sh = gl.createShader(type);
            if (!sh)
                throw Error('Shader creation failed');
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
                throw Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
            return sh;
        }
        const program = gl.createProgram();
        if (!program)
            throw Error('Program creation failed');
        gl.attachShader(program, shader(gl.VERTEX_SHADER, vert));
        gl.attachShader(program, shader(gl.FRAGMENT_SHADER, frag));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            throw Error('Shader link failed');
        gl.useProgram(program);
        const loc = {};
        for (const n of [
            'uModel',
            'uVP',
            'uNormal',
            'uColor',
            'uEye',
            'uUnlit',
            'uTint',
            'uSurface',
        ])
            loc[n] = gl.getUniformLocation(program, n);
        loc.pos = gl.getAttribLocation(program, 'aPosition');
        loc.norm = gl.getAttribLocation(program, 'aNormal');
        gl.enable(gl.DEPTH_TEST);
        gl.enableVertexAttribArray(loc.pos);
        gl.enableVertexAttribArray(loc.norm);
        function mesh(pos, norm) {
            const pb = gl.createBuffer(), nb = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, pb);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, nb);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(norm), gl.STATIC_DRAW);
            return { pb, nb, count: pos.length / 3 };
        }
        function makeCube() {
            const p = [], n = [];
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
            const p = [], n = [], cols = 16, rows = 10;
            function pt(i, j) {
                const a = (i / cols) * Math.PI * 2, b = (j / rows) * Math.PI;
                return [
                    Math.sin(b) * Math.cos(a),
                    Math.cos(b),
                    Math.sin(b) * Math.sin(a),
                ];
            }
            for (let j = 0; j < rows; j++)
                for (let i = 0; i < cols; i++) {
                    for (const q of [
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
            const p = [], n = [], count = 20;
            for (let i = 0; i < count; i++) {
                const a = (i / count) * Math.PI * 2, b = ((i + 1) / count) * Math.PI * 2, loA = [Math.cos(a), -0.5, Math.sin(a)], loB = [Math.cos(b), -0.5, Math.sin(b)], hiA = [cone ? 0 : Math.cos(a), 0.5, cone ? 0 : Math.sin(a)], hiB = [cone ? 0 : Math.cos(b), 0.5, cone ? 0 : Math.sin(b)];
                for (const [q, ang] of [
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
                for (const q of [[0, -0.5, 0], loB, loA]) {
                    p.push(...q);
                    n.push(0, -1, 0);
                }
                if (!cone)
                    for (const q of [[0, 0.5, 0], hiA, hiB]) {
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
                const point = normal.map((n, axis) => n * 0.5 + u[axis] * x + v[axis] * y);
                const inner = point.map((value) => clamp(value, -0.42, 0.42));
                const direction = V.norm(V.sub(point, inner));
                positions.push(...inner.map((value, axis) => value + direction[axis] * 0.08));
                normals.push(...direction);
            }
            for (const [normal, u, v] of faces) {
                for (let i = 0; i < divisions.length - 1; i++) {
                    for (let j = 0; j < divisions.length - 1; j++) {
                        const x = divisions[i], xx = divisions[i + 1];
                        const y = divisions[j], yy = divisions[j + 1];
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
        const statics = [], palette = new Map();
        let lastMesh = null;
        function draw(entry, parent) {
            const model = parent ? M.mul(parent, entry.m) : entry.m;
            const me = meshes[entry.shape];
            if (lastMesh !== me) {
                gl.bindBuffer(gl.ARRAY_BUFFER, me.pb);
                gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
                gl.bindBuffer(gl.ARRAY_BUFFER, me.nb);
                gl.vertexAttribPointer(loc.norm, 3, gl.FLOAT, false, 0, 0);
                lastMesh = me;
            }
            gl.uniformMatrix4fv(loc.uModel, false, model);
            let normal = entry.normal;
            if (parent || !normal) {
                const inv = M.inverse(model);
                normal = [
                    inv[0],
                    inv[4],
                    inv[8],
                    inv[1],
                    inv[5],
                    inv[9],
                    inv[2],
                    inv[6],
                    inv[10],
                ];
                if (!parent)
                    entry.normal = normal;
            }
            gl.uniformMatrix3fv(loc.uNormal, false, normal);
            if (!palette.has(entry.c))
                palette.set(entry.c, color(entry.c));
            gl.uniform3fv(loc.uColor, palette.get(entry.c));
            gl.uniform1f(loc.uUnlit, entry.flat ? 1 : 0);
            gl.uniform1f(loc.uSurface, entry.surface || 0);
            gl.drawArrays(gl.TRIANGLES, 0, me.count);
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
            const z = 3.9 - i * 0.8;
            ball('e8d4a1', [1.4 + Math.sin(i) * 0.3, 0.045, z], [0.5, 0.035, 0.37]);
        }
        const pathParts = statics.slice(pathStart);
        function tree(x, z, size = 1) {
            cyl('af8e60', [x, 1.05 * size, z], [0.19, 2.1 * size, 0.19]);
            ball('7dae69', [x, 2.7 * size, z], [1.15 * size, 1.15 * size, 1.05 * size]);
            ball('96c47b', [x - 0.5 * size, 3.15 * size, z + 0.15], [0.85 * size, 0.8 * size, 0.8 * size]);
            ball('87b96c', [x + 0.6 * size, 2.85 * size, z - 0.2], [0.8 * size, 0.9 * size, 0.8 * size]);
            for (let i = 0; i < 4; i++)
                ball('f3d88c', [
                    x + Math.sin(i * 2) * 0.8 * size,
                    (2.6 + Math.cos(i) * 0.5) * size,
                    z + 0.75 * size,
                ], [0.12, 0.13, 0.12]);
            ball('99be75', [x, 0.015, z], [1.1, 0.035, 0.9]);
        }
        const treeStart = statics.length;
        tree(-3.5, -2.9, 1.05);
        const treeParts = statics.slice(treeStart);
        tree(4.1, 1.6, 0.78);
        tree(-4.2, 3.5, 0.55);
        const fenceStart = statics.length;
        for (let i = 0; i < 13; i++) {
            const x = -4.7 + i * 0.77;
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
        for (let i = doorStart; i < statics.length; i++)
            statics[i].door = true;
        for (const x of [1.02, 3.25]) {
            box('d4b788', [x, 1.45, -1.65], [0.65, 0.75, 0.12]);
            box('b5d8d4', [x, 1.45, -1.57], [0.52, 0.61, 0.06]);
            box('fff2ce', [x, 1.45, -1.52], [0.045, 0.63, 0.035]);
            box('fff2ce', [x, 1.45, -1.52], [0.54, 0.045, 0.035]);
        }
        box('e1ba83', [3.25, 0.95, -1.45], [0.8, 0.22, 0.33]);
        for (let i = 0; i < 5; i++) {
            ball('82aa65', [2.95 + i * 0.15, 1.12, -1.42], [0.15, 0.2, 0.13]);
            ball(i % 2 ? 'f3da8c' : 'efb39f', [2.95 + i * 0.15, 1.3, -1.42], [0.1, 0.08, 0.1]);
        }
        for (let i = 0; i < 7; i++)
            box(i % 2 ? 'fff2cc' : '98b98b', [1.11 + i * 0.36, 2.07, -1.24], [0.36, 0.12, 0.92], [0.16, 0, 0]);
        // Door corridor intentionally clear: x 1.55..2.65, z -1.5..1.5.
        const houseParts = statics.slice(houseStart);
        const benchStart = statics.length;
        // Workbench relocated to west courtyard, completely outside the doorway corridor.
        for (const x of [-2.8, -0.6])
            for (const z of [-1.95, -1.28])
                box('b49467', [x, 0.37, z], [0.12, 0.74, 0.12]);
        box('d2b78a', [-1.7, 0.77, -1.6], [2.65, 0.18, 1.0]);
        box('e8d5ac', [-1.7, 0.87, -1.6], [2.75, 0.07, 1.08]);
        for (let i = 0; i < 3; i++) {
            ball('dba15d', [-2.7 + i * 0.43, 1.04, -1.77], [0.19, 0.13, 0.22]);
            box('f5d69d', [-2.7 + i * 0.43, 1.14, -1.69], [0.035, 0.025, 0.19], [0, 0.2, 0]);
        }
        cyl('efe9cf', [-0.82, 1.06, -1.77], [0.15, 0.35, 0.15]);
        const benchParts = statics.slice(benchStart);
        // Food bowl and play ball.
        cyl('ca9570', [-0.75, 0.13, 2.85], [0.48, 0.25, 0.48]);
        cyl('ffe1a1', [-0.75, 0.265, 2.85], [0.44, 0.06, 0.44]);
        cyl('a68a5b', [-0.75, 0.3, 2.85], [0.36, 0.02, 0.36]);
        for (let i = 0; i < 9; i++)
            ball('dfb268', [-0.75 + Math.sin(i * 4) * 0.24, 0.33, 2.85 + Math.cos(i * 4) * 0.23], [0.065, 0.04, 0.065]);
        for (let i = 0; i < 27; i++) {
            const a = i * 2.399, r = 2.5 + (i % 4) * 0.7, x = Math.sin(a) * r, z = Math.cos(a) * r;
            if (!walkable(x, z) || Math.hypot(x + 3.3, z - 1.5) < 1.6)
                continue;
            cyl('8eb161', [x, 0.12, z], [0.025, 0.24, 0.025]);
            for (let j = 0; j < 4; j++)
                ball(i % 2 ? 'fff2c0' : 'f3c4a6', [
                    x + Math.sin(j * 1.57) * 0.065,
                    0.25,
                    z + Math.cos(j * 1.57) * 0.065,
                ], [0.065, 0.04, 0.065]);
            ball('e7c06c', [x, 0.28, z], [0.04, 0.035, 0.04]);
        }
        function careFacilities(zone) {
            const stations = CARE_STATIONS[zone];
            const w = stations.drink, b = stations.bath;
            cyl('91b9c1', [w.x, 0.13, w.z + 0.7], [0.36, 0.25, 0.36]);
            cyl('e9f4ed', [w.x, 0.265, w.z + 0.7], [0.32, 0.055, 0.32]);
            cyl('8ac8df', [w.x, 0.3, w.z + 0.7], [0.27, 0.025, 0.27]);
            box('c0d9d4', [b.x, 0.2, b.z + 0.65], [1.2, 0.4, 0.9]);
            box('f1f3df', [b.x, 0.42, b.z + 0.65], [1.08, 0.12, 0.8]);
            box('99d1d5', [b.x, 0.49, b.z + 0.65], [0.91, 0.04, 0.63]);
            for (let i = 0; i < 6; i++)
                ball('f9f4e6', [
                    b.x + Math.sin(i * 2.4) * 0.4,
                    0.52,
                    b.z + 0.65 + Math.cos(i * 2.4) * 0.24,
                ], [0.14, 0.08, 0.12]);
            cyl('d5bd8c', [b.x + 0.48, 0.74, b.z + 0.91], [0.035, 0.5, 0.035]);
            box('d5bd8c', [b.x + 0.4, 0.97, b.z + 0.91], [0.2, 0.055, 0.055]);
        }
        careFacilities('yard');
        const yardStatics = statics.slice();
        statics.length = 0;
        // Cutaway interior: open front gives the camera a clear view of pet and furniture.
        box('e1c295', [0, -0.12, 0], [7.4, 0.24, 7]);
        for (let i = 0; i < 12; i++)
            box(i % 2 ? 'eed5aa' : 'e6c99b', [-3.3 + i * 0.6, 0.015, 0], [0.59, 0.035, 6.8]);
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
        for (const x of [-3.12, -1.2])
            for (const z of [-1.5, -0.9])
                box('b49467', [x, 0.38, z], [0.1, 0.76, 0.1]);
        box('e8d5ac', [-2.15, 0.87, -1.2], [2.3, 0.14, 1]);
        const sofaStart = statics.length;
        const sofaTransform = transform([2.3, 0, -0.7], [1.7, 1.25, 1.7], [0, -Math.PI / 2, 0]);
        for (const piece of propParts('sofa')) {
            const roomColors = {
                '9ebba0': '9bb29c',
                '8ca98d': '89a68d',
            };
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
        add('softbox', 'a5b89c', [2.34, 0.65, -2.7], [0.35, 0.15, 0.54], [0, 0, -0.08]);
        const bedParts = statics.slice(bedStart);
        cyl('cf9e78', [0.7, 0.13, 1.85], [0.43, 0.25, 0.43]);
        cyl('f5dca4', [0.7, 0.28, 1.85], [0.4, 0.06, 0.4]);
        for (let i = 0; i < 7; i++)
            ball('ddb96f', [0.7 + Math.sin(i) * 0.22, 0.33, 1.85 + Math.cos(i) * 0.22], [0.07, 0.04, 0.07]);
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
                    out = out.filter((id) => world.catalog?.find((g) => g.id === id)?.slot !== slot);
                out.push(world.preview);
            }
            return out;
        }
        function appearance(ids = effectivePlaced()) {
            const map = {};
            const apply = (id, values) => {
                if (ids.includes(id))
                    Object.assign(map, values);
            };
            apply('window_sage', { d4b788: 'a7b89b', fff2ce: 'dce7cd' });
            apply('tree_autumn', {
                '7dae69': 'c3a264',
                '96c47b': 'dcc384',
                '87b96c': 'ba955d',
                f3d88c: 'dc986d',
            });
            apply('pond_lotus', { a5d9dc: '88c4bc', f4b3a2: 'e6a7bc' });
            apply('path_cream', { e8d4a1: 'eee0bd' });
            apply('roof_blue', {
                d88f62: '7899ad',
                e7a16f: '96b8c7',
                efbc89: 'bdd4dc',
            });
            apply('house_pink', { fff0ce: 'f0d0c6' });
            apply('door_blue', { '89ad80': '8cb2bf' });
            apply('fence_white', { fff0ca: 'f6f3e8', ead7ab: 'd5dfce' });
            apply('ground_sage', { bedc91: '9ebf9c', a4bc75: '8aaa88' });
            apply('awning_coral', { '98b98b': 'd9947f' });
            apply('bench_walnut', {
                d2b78a: '9d7d65',
                e8d5ac: 'b89576',
                b49467: '94735b',
            });
            apply('wall_mint', { efe4cc: 'cbe0d2', e8dcc4: 'bdd5c8' });
            apply('floor_oak', {
                eed5aa: 'cba582',
                e6c99b: 'bf9975',
                e1c295: 'ba9575',
            });
            apply('sofa_rose', { '9bb29c': 'ce9d9c', '89a68d': 'bc858c' });
            apply('bed_linen', { e9d7b6: 'b6cdd3', a5b89c: 'e5e5d0' });
            return map;
        }
        const brain = new Brain();
        const world = {
            name: '麦麦',
            placed: [],
            catalog: [],
            preview: null,
        };
        let vp = M.identity(), eye = [0, 0, 0], azimuth = 0.2, elevation = 0.62, zoom = 13.5, previous = 0, paused = false, frame = 0, contextLost = false, disposed = false;
        const reduced = global.matchMedia &&
            global.matchMedia('(prefers-reduced-motion: reduce)').matches;
        function bodyPart(shape, c, p, s, r, parent) {
            if (effectivePlaced().includes('coat_gray')) {
                const coatMap = {
                    e4ac69: 'aeb8ba',
                    dfaa69: 'a2adb0',
                    edbf7f: 'c0c9c7',
                    e8b775: 'bbc3c3',
                    f1c98f: 'cdd3ce',
                    efc389: 'bdc7c7',
                    e5b275: 'aeb8ba',
                    d5a269: '919fa3',
                    d9a361: '9aa9ab',
                };
                c = coatMap[c] || c;
            }
            draw(item(shape, c, p, s, r), parent);
        }
        function cat(t) {
            const walking = brain.mode === 'walk', working = brain.mode === 'work', eating = brain.mode === 'eat', playing = brain.mode === 'play', drinking = brain.mode === 'drink', bathing = brain.mode === 'bath', jumping = brain.mode === 'jump', sitting = brain.mode === 'sit', phase = brain.walkPhase;
            const sitBlend = sitting
                ? Math.max(0, Math.min(1, brain.modeTime / 0.4, brain.timer / 0.4))
                : 0, bathBlend = bathing
                ? Math.max(0, Math.min(1, brain.modeTime / 0.6, brain.timer / 0.6))
                : 0;
            let bounce = walking
                ? Math.abs(Math.sin(phase)) * 0.07
                : playing
                    ? Math.max(0, Math.sin(t * 7)) * 0.28
                    : Math.sin(t * 2) * 0.012;
            if (jumping)
                bounce =
                    Math.max(0, Math.sin((brain.modeTime / 2.4) * Math.PI * 4)) *
                        (reduced ? 0.12 : 0.7);
            bounce -= sitBlend * 0.35 + bathBlend * 0.12;
            const base = transform([brain.x, bounce, brain.z + bathBlend * 0.65], [0.78, 0.78, 0.78], [0, brain.yaw, playing ? Math.sin(t * 5) * 0.06 : 0]);
            const body = M.mul(base, transform([0, 0.92, 0], [1, 1, 1], [
                drinking ? 0.5 : eating ? 0.33 : working ? 0.08 : 0,
                0,
                bathing ? Math.sin(t * 12) * 0.035 : 0,
            ]));
            bodyPart('ball', 'e4ac69', [0, 0.05, 0], [0.51, 0.65, 0.38], null, body);
            bodyPart('ball', 'f8e8c7', [0, 0.02, 0.265], [0.37, 0.45, 0.17], null, body);
            bodyPart('box', effectivePlaced().includes('outfit_berry') ? 'bc8190' : '7caa8e', [0, -0.03, 0.39], [0.66, 0.65, 0.07], null, body);
            bodyPart('box', effectivePlaced().includes('outfit_berry') ? 'e0b8be' : 'bbd0ad', [0, -0.1, 0.435], [0.3, 0.23, 0.025], null, body);
            for (const side of [-1, 1]) {
                const limbAngle = sitting
                    ? -1.25 * sitBlend
                    : jumping
                        ? Math.sin(brain.modeTime * 10) * 0.25
                        : walking
                            ? Math.sin(phase + (side === 1 ? Math.PI : 0)) * 0.55
                            : 0;
                const leg = M.mul(base, transform([side * 0.25, 0.38, 0], [1, 1, 1], [limbAngle, 0, 0]));
                bodyPart('ball', 'dfaa69', [0, -0.16, 0.07], [0.2, 0.29, 0.23], null, leg);
                bodyPart('ball', 'edbf7f', [0, -0.32, 0.14], [0.22, 0.13, 0.27], null, leg);
                const arm = M.mul(body, transform([side * 0.48, 0.23, 0.04], [1, 1, 1], [
                    bathing
                        ? -1.1 + Math.sin(t * 10 + side) * 0.4
                        : jumping
                            ? -1.8
                            : working
                                ? -1.45 + Math.sin(t * 8 + side * 0.5) * 0.15
                                : eating
                                    ? -1.05
                                    : walking
                                        ? -limbAngle * 0.8
                                        : playing
                                            ? -1.9 + Math.sin(t * 8) * 0.35
                                            : 0,
                    0,
                    side * (working ? 0.18 : 0.15),
                ]));
                bodyPart('ball', 'e8b775', [0, -0.24, 0.015], [0.16, 0.34, 0.17], null, arm);
                bodyPart('ball', 'f1c98f', [0, -0.47, 0.015], [0.18, 0.17, 0.18], null, arm);
            }
            const head = M.mul(body, transform([0, 0.95, 0.035], [1, 1, 1], [
                drinking
                    ? 0.55 + Math.sin(t * 10) * 0.08
                    : eating
                        ? 0.4 + Math.sin(t * 7) * 0.13
                        : working
                            ? Math.sin(t * 7) * 0.04
                            : 0,
                playing ? Math.sin(t * 3) * 0.2 : 0,
                0,
            ]));
            bodyPart('ball', 'efc389', [0, 0, 0], [0.65, 0.53, 0.5], null, head);
            for (const side of [-1, 1]) {
                bodyPart('cone', 'e5b275', [side * 0.43, 0.45, -0.02], [0.24, 0.55, 0.23], [0, 0, -side * 0.16], head);
                bodyPart('cone', 'e6a695', [side * 0.43, 0.46, 0.11], [0.13, 0.3, 0.04], [0, 0, -side * 0.16], head);
                bodyPart('ball', 'f3d9b0', [side * 0.17, -0.14, 0.432], [0.25, 0.17, 0.115], null, head);
                bodyPart('ball', 'e6a08b', [side * 0.4, -0.07, 0.415], [0.13, 0.065, 0.035], null, head);
                const blink = Math.sin(t * 0.9) > 0.997 ? 0.12 : 1;
                bodyPart('ball', '4e4536', [side * 0.25, 0.065, 0.452], [0.052, 0.077 * blink, 0.035], null, head);
                bodyPart('ball', 'fff4db', [side * 0.235, 0.085, 0.482], [0.015, 0.019 * blink, 0.01], null, head);
            }
            if (eating || drinking)
                bodyPart('ball', '9d7360', [0, -0.25, 0.5], [0.06, 0.025 + Math.abs(Math.sin(t * 10)) * 0.02, 0.02], null, head);
            bodyPart('ball', 'b57a65', [0, -0.105, 0.541], [0.075, 0.048, 0.035], null, head);
            for (let i = -1; i <= 1; i++)
                bodyPart('box', 'd5a269', [i * 0.15, 0.4, 0.235], [0.045, 0.16, 0.06], [0.35, 0, i * 0.2], head);
            if (effectivePlaced().includes('hat_beret')) {
                bodyPart('ball', 'b87971', [0, 0.58, -0.04], [0.48, 0.14, 0.39], null, head);
                bodyPart('ball', '995f58', [0, 0.75, -0.04], [0.055, 0.07, 0.055], null, head);
            }
            else {
                bodyPart('cyl', 'fff8e8', [0, 0.58, -0.04], [0.41, 0.13, 0.34], null, head);
                for (let i = -1; i <= 1; i++)
                    bodyPart('ball', 'fff8e8', [i * 0.23, 0.72, -0.04], [0.27, 0.23, 0.29], null, head);
            }
            for (let i = 0; i < 7; i++) {
                const a = i * 0.34;
                bodyPart('ball', 'd9a361', [Math.sin(a) * 0.55, 0.65 + i * 0.08, -0.35 - i * 0.12], [0.13, 0.13, 0.13], null, M.mul(base, M.ry(Math.sin(t * 2.7) * 0.22)));
            }
            // Soft contact shadow, baked as layered opaque ground discs.
            draw(item('ball', '97b97c', [brain.x, 0.019, brain.z], [0.53, 0.012, 0.39]));
        }
        // Catalogue and world both build these complete furniture models.
        function propParts(id, x = 0, z = 0) {
            const modelKey = id + ':' + x + ':' + z;
            if (propModelCache.has(modelKey))
                return propModelCache.get(modelKey);
            const parts = [];
            function part(shape, c, position, scale, rotation, surface = 0) {
                const object = item(shape, c, position, scale, rotation);
                object.surface = surface;
                parts.push(object);
            }
            function stem(start, end, radius, c, surface = 0) {
                const delta = V.sub(end, start);
                const length = Math.hypot(delta[0], delta[1], delta[2]);
                part('cyl', c, [
                    (start[0] + end[0]) / 2,
                    (start[1] + end[1]) / 2,
                    (start[2] + end[2]) / 2,
                ], [radius, length, radius], [
                    Math.acos(clamp(delta[1] / length, -1, 1)),
                    Math.atan2(delta[0], delta[2]),
                    0,
                ], surface);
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
                    part('ball', i % 2 ? '789d6a' : '8db178', end, [0.15, 0.045, 0.075], [0, angle, 0.25]);
                    stem(end, [
                        end[0] + Math.cos(angle) * 0.12,
                        end[1] + 0.008,
                        end[2] - Math.sin(angle) * 0.08,
                    ], 0.004, 'acc895');
                }
                part('cyl', 'b28267', [x, 0.035, z], [0.25, 0.04, 0.25], null, 3);
            }
            else if (id === 'flowers') {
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
                        part('ball', i % 2 ? 'fff6df' : 'f3dcad', [
                            center[0] + Math.sin(angle) * 0.065,
                            center[1],
                            center[2] + Math.cos(angle) * 0.065,
                        ], [0.052, 0.025, 0.052]);
                    }
                    part('ball', 'd8b163', center, [0.041, 0.03, 0.041]);
                }
            }
            else if (id === 'lamp') {
                part('cyl', 'b69970', [x, 0.045, z], [0.24, 0.07, 0.24], null, 1);
                part('cyl', 'dfd3b3', [x, 0.41, z], [0.065, 0.69, 0.065], null, 3);
                part('cyl', 'b89b73', [x, 0.69, z], [0.11, 0.045, 0.11], null, 4);
                part('ball', 'ca8c74', [x, 0.84, z], [0.42, 0.2, 0.42], null, 3);
                part('cyl', 'f4dfb5', [x, 0.805, z], [0.36, 0.025, 0.36]);
                for (let i = 0; i < 6; i++) {
                    part('ball', 'fff0d5', [x + Math.sin(i * 2.4) * 0.24, 1.018, z + Math.cos(i * 2.4) * 0.2], [0.052, 0.012, 0.052], null, 3);
                }
                stem([x + 0.08, 0.75, z], [x + 0.08, 0.46, z], 0.006, 'a58e64', 4);
                part('ball', 'b89764', [x + 0.08, 0.44, z], [0.022, 0.03, 0.022], null, 4);
            }
            else if (id === 'sofa') {
                for (const xx of [-0.43, 0.43])
                    for (const zz of [-0.2, 0.2]) {
                        part('cyl', '9c7858', [x + xx, 0.095, z + zz], [0.045, 0.19, 0.045], null, 1);
                    }
                part('softbox', '8ca98d', [x, 0.27, z], [1.12, 0.28, 0.66], null, 2);
                part('softbox', '8ca98d', [x, 0.64, z - 0.25], [1.1, 0.58, 0.15], [-0.08, 0, 0], 2);
                for (const side of [-1, 1]) {
                    part('softbox', '9ebba0', [x + side * 0.245, 0.47, z + 0.025], [0.47, 0.17, 0.5], null, 2);
                    part('softbox', 'aec4a8', [x + side * 0.245, 0.72, z - 0.14], [0.46, 0.37, 0.13], [-0.1, 0, 0], 2);
                    part('softbox', '8ca98d', [x + side * 0.53, 0.52, z], [0.16, 0.37, 0.67], null, 2);
                    stem([x + side * 0.245 - 0.2, 0.5, z + 0.265], [x + side * 0.245 + 0.2, 0.5, z + 0.265], 0.005, 'c6d3ba');
                }
                part('softbox', 'ead6bb', [x - 0.31, 0.7, z + 0.02], [0.27, 0.26, 0.1], [-0.1, 0.18, -0.18], 2);
                part('ball', 'd1bfa5', [x - 0.31, 0.7, z + 0.078], [0.018, 0.018, 0.008]);
            }
            else if (id === 'books') {
                for (let j = 0; j < 3; j++) {
                    const yy = 0.07 + j * 0.12;
                    const cover = ['b98670', '91a99a', 'd4b97e'][j];
                    part('softbox', cover, [x, yy, z], [0.53, 0.115, 0.37], null, 2);
                    part('box', 'efe5c9', [x + 0.018, yy, z + 0.01], [0.47, 0.074, 0.335]);
                    part('softbox', cover, [x - 0.25, yy, z], [0.035, 0.115, 0.37], null, 2);
                    for (let page = 0; page < 3; page++) {
                        part('box', 'd9ceb3', [x + 0.019, yy - 0.022 + page * 0.022, z + 0.179], [0.46, 0.002, 0.002]);
                    }
                }
                part('box', 'be8c78', [x + 0.1, 0.34, z + 0.21], [0.045, 0.002, 0.14]);
            }
            else if (id === 'rug') {
                const circles = [
                    [0, 0, 0.45],
                    [-0.32, 0, 0.3],
                    [0.32, 0, 0.3],
                    [-0.17, -0.22, 0.28],
                    [0.17, -0.22, 0.28],
                ];
                for (const [dx, dz, radius] of circles) {
                    part('ball', 'c8b995', [x + dx, 0.032, z + dz], [radius, 0.028, radius * 0.75], null, 2);
                    part('ball', 'eee2b9', [x + dx, 0.055, z + dz], [radius * 0.96, 0.025, radius * 0.72], null, 2);
                }
                for (let i = 0; i < 11; i++) {
                    part('cyl', 'ded1ad', [x - 0.42 + i * 0.085, 0.078, z + 0.13], [0.004, 0.006, 0.004]);
                }
            }
            propModelCache.set(modelKey, parts);
            return parts;
        }
        function renderDecor(t) {
            const props = effectivePlaced().filter((id) => PROP_SPOTS[id]);
            for (const id of props) {
                const [x, z] = PROP_SPOTS[id][brain.zone];
                for (const piece of propParts(id, x, z))
                    draw(piece);
            }
            if (brain.mode === 'work') {
                const wx = brain.zone === 'inside' ? -2.15 : -1.7, wz = brain.zone === 'inside' ? -0.78 : -1.18;
                draw(item('ball', 'f2d4a3', [wx, 0.97, wz], [0.28 + Math.sin(t * 8) * 0.02, 0.08, 0.2]));
                for (let i = 0; i < 5; i++) {
                    const f = (t * 1.3 + i * 0.2) % 1;
                    draw(item('ball', 'fff1da', [
                        wx + Math.sin(i * 4) * f * 0.35,
                        1.04 + f * 0.6,
                        wz + Math.cos(i) * f * 0.3,
                    ], [0.025 * (1 - f) + 0.006, 0.025, 0.025]));
                }
            }
            if (brain.mode === 'bath') {
                const b = CARE_STATIONS[brain.zone].bath;
                for (let i = 0; i < 12; i++) {
                    const f = (t * 0.55 + i / 12) % 1;
                    draw(item('ball', i % 3 ? 'f7f5e5' : 'b9e0e2', [
                        b.x + Math.sin(i * 2.4) * 0.48,
                        0.6 + f * 1.7,
                        b.z + 0.65 + Math.cos(i * 2.4) * 0.28,
                    ], [0.06 + f * 0.035, 0.065, 0.06]));
                }
                draw(item('box', '9acdd0', [brain.x + 0.4, 1.1 + Math.sin(t * 10) * 0.12, brain.z + 0.65], [0.22, 0.15, 0.08]));
            }
            if (brain.mode === 'drink') {
                const w = CARE_STATIONS[brain.zone].drink;
                for (let i = 0; i < 4; i++) {
                    const f = (t * 1.3 + i * 0.25) % 1;
                    draw(item('ball', 'a5dbea', [
                        w.x + Math.sin(i * 3) * 0.12,
                        0.36 + Math.sin(f * Math.PI) * 0.18,
                        w.z + 0.7,
                    ], [0.025, 0.04, 0.025]));
                }
            }
            if (brain.mode === 'eat') {
                for (let i = 0; i < 3; i++)
                    draw(item('ball', 'e4b36b', [
                        brain.x + (i - 1) * 0.065,
                        0.56 + Math.abs(Math.sin(t * 9 + i)) * 0.12,
                        brain.z + 0.65,
                    ], [0.026, 0.025, 0.026]));
            }
            if (brain.mode === 'play') {
                draw(item('ball', 'd9947c', [
                    brain.x + Math.sin(t * 4) * 0.8,
                    0.18 + Math.abs(Math.sin(t * 6)) * 0.18,
                    brain.z + 0.7,
                ], [0.18, 0.18, 0.18]));
            }
            if (brain.path.length) {
                const end = brain.path[brain.path.length - 1];
                draw(item('cyl', 'ead07d', [end.x, 0.035, end.z], [0.18 + Math.sin(t * 5) * 0.02, 0.025, 0.18], null, true));
            }
            if (brain.zone === 'yard')
                for (let i = 0; i < 3; i++) {
                    const y = 3.86 + ((t * 0.25 + i * 0.5) % 1.7);
                    draw(item('ball', 'e9eee2', [3.05 + Math.sin(t + i) * 0.08, y, -3.7], [0.13 + i * 0.04, 0.12 + i * 0.04, 0.13 + i * 0.04]));
                }
        }
        function resize() {
            const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(global.devicePixelRatio || 1, 1.75);
            if (canvas.width !== Math.round(w * dpr) ||
                canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
            }
            gl.viewport(0, 0, canvas.width, canvas.height);
            return w / h;
        }
        function previewTarget(slot) {
            if (world.preview && PROP_SPOTS[world.preview]) {
                const [x, z] = PROP_SPOTS[world.preview][brain.zone];
                return [x, -0.65, z];
            }
            if (slot && ['hat', 'outfit', 'coat'].includes(slot))
                return [brain.x, -0.35, brain.z];
            if (slot &&
                ['roof', 'walls', 'door', 'window', 'awning'].includes(slot) &&
                brain.zone === 'yard')
                return [2.2, 0.1, -3];
            if (brain.zone === 'inside' && slot === 'inside_sofa')
                return [2.3, -0.4, -0.7];
            if (brain.zone === 'inside' && slot === 'inside_bed')
                return [1.9, -0.4, -2.7];
            return brain.zone === 'inside' ? [0, 0.6, 0] : [0, 0.65, 0.1];
        }
        let lastLabel = '', lastZone = '', previewCamera = null;
        function loop(now) {
            if (disposed)
                return;
            frame = requestAnimationFrame(loop);
            if (paused || contextLost) {
                previous = now;
                return;
            }
            const dt = previous ? (now - previous) / 1000 : 0;
            previous = now;
            brain.tick(dt);
            const previewSlot = world.catalog?.find((g) => g.id === world.preview)?.slot;
            const aspect = resize(), target = previewTarget(previewSlot), distance = 19;
            eye = [
                Math.sin(azimuth) * Math.cos(elevation) * distance,
                Math.sin(elevation) * distance,
                Math.cos(azimuth) * Math.cos(elevation) * distance,
            ];
            const view = M.look(eye, target);
            vp = M.mul(M.ortho((-zoom * (brain.zone === 'inside' ? 0.8 : 1) * aspect) / 2, (zoom * (brain.zone === 'inside' ? 0.8 : 1) * aspect) / 2, (-zoom * (brain.zone === 'inside' ? 0.8 : 1)) / 2, (zoom * (brain.zone === 'inside' ? 0.8 : 1)) / 2, 0.1, 70), view);
            const dusk = effectivePlaced().includes('light_dusk');
            gl.clearColor(dusk ? 0.65 : 0.77, dusk ? 0.65 : 0.89, dusk ? 0.72 : 0.9, 1);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.useProgram(program);
            gl.uniformMatrix4fv(loc.uVP, false, vp);
            gl.uniform3fv(loc.uEye, eye);
            lastMesh = null;
            gl.uniform3fv(loc.uTint, dusk ? [1, 0.88, 0.8] : [1, 1, 1]);
            const colors = appearance();
            const open = brain.zone === 'yard' && Math.hypot(brain.x - 2.1, brain.z + 1) < 1.25;
            const hinge = M.mul(M.translation(1.66, 0, -1.68), M.mul(M.ry(open ? -1.2 : 0), M.translation(-1.66, 0, 1.68)));
            for (const ob of brain.zone === 'inside' ? roomStatics : yardStatics) {
                if ((ob.cut === 'left' && eye[0] < -1) ||
                    (ob.cut === 'back' && eye[2] < -1))
                    continue;
                const c = colors[ob.c];
                const parent = ob.door ? hinge : null;
                if (c)
                    draw({ ...ob, c }, parent);
                else
                    draw(ob, parent);
            }
            renderDecor(brain.elapsed);
            cat(brain.elapsed);
            if (lastZone !== brain.zone) {
                lastZone = brain.zone;
                const inside = brain.zone === 'inside';
                setSceneLabel('#house-toggle-label', inside ? '去庭院' : '进屋看看');
                setSceneLabel('#scene-label', world.name + (inside ? '的温暖小屋' : '的面包庭院'));
                if (typeof global.onPetZoneChange === 'function')
                    global.onPetZoneChange(brain.zone);
            }
            const modeLabels = {
                idle: '发一会儿呆',
                walk: brain.zone === 'inside' ? '在小屋里走走' : '在院子里散步',
                work: '认真揉面中',
                eat: '认真吃饭，嚼嚼嚼',
                jump: '开心地跳一跳',
                sit: '坐下来歇一会儿',
                bath: '洗香香，搓出小泡泡',
                drink: '咕噜咕噜喝水',
                play: '开心地玩毛线球',
            };
            const label = modeLabels[brain.mode];
            if (lastLabel !== label) {
                lastLabel = label;
                if (host)
                    host.setLabel('#pet-activity', label);
                else {
                    const el = document.querySelector('#pet-activity');
                    if (el)
                        el.textContent = label;
                }
            }
            if (host)
                host.afterRender(gl, now);
        }
        let pointer = null, dragged = false, pinching = false, pinchDistance = 0;
        const activePointers = new Map();
        function currentPinchDistance() {
            const pts = Array.from(activePointers.values());
            if (pts.length < 2)
                return 0;
            return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
        function releasePointer(e) {
            if (e) {
                activePointers.delete(e.pointerId);
                if (pointer && pointer.id === e.pointerId)
                    pointer = null;
            }
            else {
                activePointers.clear();
                pointer = null;
            }
            if (activePointers.size < 2)
                pinchDistance = 0;
            if (activePointers.size === 0)
                pinching = false;
        }
        canvas.style.touchAction = 'none';
        canvas.addEventListener('gesturestart', (e) => e.preventDefault());
        canvas.addEventListener('gesturechange', (e) => e.preventDefault());
        canvas.addEventListener('pointerdown', (e) => {
            activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (typeof canvas.setPointerCapture === 'function')
                canvas.setPointerCapture(e.pointerId);
            if (activePointers.size >= 2) {
                pinching = true;
                pointer = null;
                dragged = true;
                pinchDistance = currentPinchDistance();
                return;
            }
            if (pointer || pinching)
                return;
            pointer = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                startX: e.clientX,
                startY: e.clientY,
            };
            dragged = false;
        });
        canvas.addEventListener('pointermove', (e) => {
            if (activePointers.has(e.pointerId))
                activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinching) {
                if (activePointers.size >= 2) {
                    const next = currentPinchDistance();
                    if (pinchDistance > 0)
                        zoom = clamp(zoom + (pinchDistance - next) * 0.025, 9.5, 17);
                    pinchDistance = next;
                }
                return;
            }
            if (!pointer || e.pointerId !== pointer.id)
                return;
            if (Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > 7)
                dragged = true;
            if (dragged) {
                azimuth -= (e.clientX - pointer.x) * 0.008;
                elevation = clamp(elevation + (e.clientY - pointer.y) * 0.004, 0.38, 1.05);
            }
            pointer.x = e.clientX;
            pointer.y = e.clientY;
        });
        canvas.addEventListener('pointerup', (e) => {
            activePointers.delete(e.pointerId);
            if (pinching) {
                if (activePointers.size < 2)
                    pinchDistance = 0;
                if (activePointers.size === 0)
                    pinching = false;
                return;
            }
            if (!pointer || pointer.id !== e.pointerId)
                return;
            pointer = null;
            if (dragged)
                return;
            const rect = canvas.getBoundingClientRect(), px = ((e.clientX - rect.left) / rect.width) * 2 - 1, py = 1 - ((e.clientY - rect.top) / rect.height) * 2;
            const door = brain.zone === 'inside' ? [0, 0.65, 3.15] : [2.1, 1, -1.55];
            const doorScreen = M.point(vp, door);
            if (Math.hypot(((px - doorScreen[0]) * rect.width) / 2, ((py - doorScreen[1]) * rect.height) / 2) < 26) {
                brain.portal();
                return;
            }
            for (const kind of ['eat', 'drink', 'bath']) {
                const station = CARE_STATIONS[brain.zone][kind], p = M.point(vp, [station.x, 0.3, station.z + 0.65]);
                if (Math.hypot(((px - p[0]) * rect.width) / 2, ((py - p[1]) * rect.height) / 2) < 22 &&
                    typeof global.performPetCare === 'function') {
                    global.performPetCare(kind === 'eat' ? 'feed' : kind);
                    return;
                }
            }
            const petScreen = M.point(vp, [brain.x, 1.15, brain.z]);
            if (Math.hypot(((px - petScreen[0]) * rect.width) / 2, ((py - petScreen[1]) * rect.height) / 2) < 40) {
                if (host)
                    host.onPetTap();
                else
                    document.querySelector('#pet')?.click();
                return;
            }
            const inverse = M.inverse(vp);
            if (!inverse)
                return;
            const a = M.point(inverse, [px, py, -1]), b = M.point(inverse, [px, py, 1]), d = V.sub(b, a), t = -a[1] / d[1];
            if (t < 0)
                return;
            const target = { x: a[0] + d[0] * t, z: a[2] + d[2] * t };
            if (brain.working) {
                global.PetWorld.notify('小店长正在营业，领取收益后就能自由散步啦');
                return;
            }
            if (!brain.go(target))
                global.PetWorld.notify('这里有东西挡住啦，试试点庭院里的空地');
        });
        canvas.addEventListener('pointercancel', (e) => {
            releasePointer(e);
        });
        canvas.addEventListener('lostpointercapture', (e) => {
            releasePointer(e);
        });
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            zoom = clamp(zoom + e.deltaY * 0.007, 9.5, 17);
        }, { passive: false });
        function refreshNavigation() {
            const next = effectivePlaced().filter((id) => PROP_SPOTS[id]);
            if (next.join(',') === activeDecor.join(','))
                return;
            activeDecor = next;
            if (!walkable(brain.x, brain.z, brain.zone)) {
                const origin = { x: brain.x, z: brain.z };
                outer: for (let r = 0.32; r < 3; r += 0.32)
                    for (let i = 0; i < 16; i++) {
                        const x = origin.x + Math.sin((i * Math.PI) / 8) * r, z = origin.z + Math.cos((i * Math.PI) / 8) * r;
                        if (walkable(x, z, brain.zone)) {
                            brain.x = x;
                            brain.z = z;
                            break outer;
                        }
                    }
            }
            if (brain.path.length) {
                const dest = brain.path[brain.path.length - 1], arrival = brain.arrival;
                brain.path = [];
                brain.mode = 'idle';
                brain.timer = 0.5;
                brain.go(dest, arrival);
            }
        }
        const thumbCache = new Map();
        let thumbTarget = null;
        function previewSelection(id) {
            const slot = world.catalog?.find((g) => g.id === id)?.slot;
            if (!slot)
                return null;
            const equipped = world.placed.filter((other) => world.catalog?.find((g) => g.id === other)?.slot !== slot);
            return { slot, ids: [...equipped, id] };
        }
        function previewParts(id, slot) {
            if (PROP_SPOTS[id])
                return propParts(id);
            const slotMap = {
                roof: houseParts,
                walls: houseParts,
                door: houseParts,
                window: houseParts,
                awning: houseParts,
                trees: treeParts,
                pond: pondParts,
                path: pathParts,
                ground: groundParts,
                fence: fenceParts,
                bench: benchParts,
                light: yardStatics,
                inside_wall: wallParts,
                inside_floor: floorParts,
                inside_sofa: insideSofaParts,
                inside_bed: bedParts,
            };
            return slotMap[slot] || null;
        }
        function previewBounds(parts) {
            const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
            for (const p of parts) {
                const m = p.m, half = ['box', 'softbox'].includes(p.shape)
                    ? [0.5, 0.5, 0.5]
                    : p.shape === 'ball'
                        ? [1, 1, 1]
                        : [1, 0.5, 1];
                for (let i = 0; i < 3; i++) {
                    const extent = Math.abs(m[i]) * half[0] +
                        Math.abs(m[4 + i]) * half[1] +
                        Math.abs(m[8 + i]) * half[2];
                    lo[i] = Math.min(lo[i], m[12 + i] - extent);
                    hi[i] = Math.max(hi[i], m[12 + i] + extent);
                }
            }
            return { lo, hi };
        }
        // Reuse one offscreen target instead of creating a WebGL context per card.
        function ensureThumbnailTarget(W, H) {
            if (!thumbTarget) {
                const framebuffer = gl.createFramebuffer(), texture = gl.createTexture(), depth = gl.createRenderbuffer();
                thumbTarget = { framebuffer, texture, depth };
                gl.bindTexture(gl.TEXTURE_2D, texture);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
                gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H);
                gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
                gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
                if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
                    throw Error('Thumbnail framebuffer unavailable');
            }
        }
        // Flip WebGL pixels into top-down image rows for the catalogue image.
        function encodeThumbnail(W, H) {
            const pixels = new Uint8Array(W * H * 4);
            gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            const output = document.createElement('canvas');
            output.width = W;
            output.height = H;
            const ctx = output.getContext('2d');
            if (!ctx)
                throw Error('Thumbnail export unavailable');
            const image = ctx.createImageData(W, H);
            for (let y = 0; y < H; y++)
                image.data.set(pixels.subarray((H - y - 1) * W * 4, (H - y) * W * 4), y * W * 4);
            ctx.putImageData(image, 0, 0);
            return output.toDataURL('image/png');
        }
        // Always restore the live scene state, even when photo export fails.
        function thumbnail(id) {
            if (contextLost || disposed)
                return null;
            const selection = previewSelection(id);
            if (!selection)
                return null;
            const key = id + '|' + selection.ids.slice().sort().join(',');
            if (thumbCache.has(key))
                return thumbCache.get(key);
            const W = 192, H = 150, pet = ['outfit', 'hat', 'coat'].includes(selection.slot);
            const parts = pet ? null : previewParts(id, selection.slot);
            if (!pet && !parts)
                return null;
            const saved = {
                preview: world.preview,
                placed: world.placed,
                brain: { ...brain },
            };
            try {
                ensureThumbnailTarget(W, H);
                gl.bindFramebuffer(gl.FRAMEBUFFER, thumbTarget.framebuffer);
                gl.viewport(0, 0, W, H);
                world.placed = selection.ids;
                world.preview = null;
                const bounds = pet
                    ? { lo: [-0.85, 0, -1.3], hi: [0.85, 2.4, 0.7] }
                    : previewBounds(parts);
                const center = [
                    (bounds.lo[0] + bounds.hi[0]) / 2,
                    (bounds.lo[1] + bounds.hi[1]) / 2,
                    (bounds.lo[2] + bounds.hi[2]) / 2,
                ];
                const radius = Math.max(1, Math.hypot(bounds.hi[0] - bounds.lo[0], bounds.hi[1] - bounds.lo[1], bounds.hi[2] - bounds.lo[2]) / 2), distance = radius * 3 + 5;
                const photoEye = [
                    center[0] + distance * 0.46,
                    center[1] + distance * 0.4,
                    center[2] + distance * 0.76,
                ], view = M.look(photoEye, center);
                let halfX = 0, halfY = 0;
                for (let a = 0; a < 8; a++) {
                    const p = M.point(view, [
                        (a >> 0) & 1 ? bounds.hi[0] : bounds.lo[0],
                        (a >> 1) & 1 ? bounds.hi[1] : bounds.lo[1],
                        (a >> 2) & 1 ? bounds.hi[2] : bounds.lo[2],
                    ]);
                    halfX = Math.max(halfX, Math.abs(p[0]));
                    halfY = Math.max(halfY, Math.abs(p[1]));
                }
                const half = Math.max(halfY, halfX / (W / H)) * (pet ? 1.08 : 1.12), dusk = selection.ids.includes('light_dusk');
                gl.clearColor(dusk ? 0.73 : 0.95, dusk ? 0.7 : 0.95, dusk ? 0.73 : 0.89, 1);
                gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
                gl.useProgram(program);
                gl.uniformMatrix4fv(loc.uVP, false, M.mul(M.ortho((-half * W) / H, (half * W) / H, -half, half, 0.1, distance + radius * 4 + 10), view));
                gl.uniform3fv(loc.uEye, photoEye);
                gl.uniform3fv(loc.uTint, dusk ? [1, 0.88, 0.8] : [1, 1, 1]);
                lastMesh = null;
                const colors = appearance(selection.ids);
                if (pet) {
                    Object.assign(brain, {
                        x: 0,
                        z: 0,
                        yaw: 0.1,
                        mode: 'idle',
                        modeTime: 0,
                        timer: 2,
                        walkPhase: 0,
                    });
                    cat(0);
                }
                else {
                    for (const piece of parts) {
                        const c = colors[piece.c];
                        draw(c ? { ...piece, c } : piece);
                    }
                }
                const url = encodeThumbnail(W, H);
                if (thumbCache.size >= 50) {
                    const oldest = thumbCache.keys().next().value;
                    if (oldest !== undefined)
                        thumbCache.delete(oldest);
                }
                thumbCache.set(key, url);
                return url;
            }
            catch (_e) {
                return null;
            }
            finally {
                world.preview = saved.preview;
                world.placed = saved.placed;
                Object.assign(brain, saved.brain);
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                gl.viewport(0, 0, canvas.width, canvas.height);
                lastMesh = null;
            }
        }
        const api = {
            thumbnail,
            getPreviewInfo(id) {
                const selected = previewSelection(id);
                if (!selected)
                    return null;
                const parts = previewParts(id, selected.slot);
                return {
                    slot: selected.slot,
                    partCount: parts?.length || 0,
                    colors: appearance(selected.ids),
                    modelSource: PROP_SPOTS[id]
                        ? 'shared-prop'
                        : parts
                            ? 'scene-meshes'
                            : 'shared-pet',
                };
            },
            sync(s) {
                world.name = s.name;
                world.placed = s.placed || [];
                world.catalog = s.catalog || [];
                refreshNavigation();
                brain.sync(s.working);
            },
            act(kind) {
                return brain.act(kind);
            },
            portal() {
                return brain.portal();
            },
            preview(id) {
                if (id) {
                    if (!previewCamera)
                        previewCamera = { azimuth, elevation, zoom };
                    const slot = world.catalog?.find((g) => g.id === id)?.slot;
                    zoom = previewCamera.zoom;
                    if (PROP_SPOTS[id])
                        zoom = 6.2;
                    else if (slot &&
                        ['inside_sofa', 'inside_bed'].includes(slot) &&
                        brain.zone === 'inside')
                        zoom = 7;
                    else if (slot && ['hat', 'outfit', 'coat'].includes(slot))
                        zoom = 9.5;
                    else if (slot &&
                        ['roof', 'walls', 'door', 'window', 'awning'].includes(slot))
                        zoom = 11;
                }
                else if (previewCamera) {
                    ({ azimuth, elevation, zoom } = previewCamera);
                    previewCamera = null;
                }
                world.preview = id || null;
                refreshNavigation();
            },
            getZone() {
                return brain.zone;
            },
            home() {
                azimuth = 0.2;
                elevation = 0.62;
                zoom = 13.5;
            },
            notify(msg) {
                if (typeof global.showWorldToast === 'function')
                    global.showWorldToast(msg);
            },
            getState() {
                return {
                    x: brain.x,
                    z: brain.z,
                    mode: brain.mode,
                    zone: brain.zone,
                    working: brain.working,
                };
            },
            reset() {
                activeDecor = [];
                brain.setZone('yard');
                world.preview = null;
                brain.x = -0.6;
                brain.z = 1;
                brain.path = [];
                brain.mode = 'idle';
                brain.timer = 2;
                brain.working = false;
            },
            dispose() {
                disposed = true;
                cancelAnimationFrame(frame);
                for (const me of Object.values(meshes)) {
                    gl.deleteBuffer(me.pb);
                    gl.deleteBuffer(me.nb);
                }
                if (thumbTarget) {
                    gl.deleteFramebuffer(thumbTarget.framebuffer);
                    gl.deleteTexture(thumbTarget.texture);
                    gl.deleteRenderbuffer(thumbTarget.depth);
                }
                thumbCache.clear();
                propModelCache.clear();
                gl.deleteProgram(program);
            },
        };
        global.PetWorld = api;
        canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            contextLost = true;
            hint.hidden = false;
            hint.innerHTML =
                '<b>3D 画面暂时中断</b><span>进度已保留，请刷新页面恢复庭院。</span>';
        });
        canvas.addEventListener('webglcontextrestored', () => {
            if (host)
                host.onError(new Error('图形上下文已恢复，请重新进入小游戏'));
            else
                global.location.reload();
        });
        if (host) {
            host.onVisibility((visible) => {
                paused = !visible;
                previous = 0;
                releasePointer();
            });
        }
        else {
            document.addEventListener('visibilitychange', () => {
                paused = document.hidden;
                previous = 0;
            });
            const shopView = document.querySelector('#shop-view');
            const observer = new MutationObserver(() => {
                paused = document.hidden || shopView.hidden;
                previous = 0;
            });
            observer.observe(shopView, {
                attributes: true,
                attributeFilter: ['hidden'],
            });
            stage.classList.add('has-3d');
            hint.hidden = true;
            const cameraHome = document.querySelector('#camera-home');
            if (cameraHome)
                cameraHome.onclick = () => api.home();
        }
        if (typeof global.getPetWorldSnapshot === 'function')
            api.sync(global.getPetWorldSnapshot());
        if (typeof global.onDecorWorldReady === 'function')
            global.onDecorWorldReady();
        frame = requestAnimationFrame(loop);
    }
    catch (error) {
        console.error('3D initialization failed', error);
        if (host)
            host.onError(error);
        canvas.remove();
        hint.innerHTML =
            '<b>3D 初始化未完成</b><span>已保留 2D 庭院，喂食和营业仍可使用。</span><button onclick="this.parentElement.remove()">继续体验</button>';
    }
})(typeof globalThis.GameGlobal !== 'undefined'
    ? globalThis.GameGlobal
    : typeof window !== 'undefined'
        ? window
        : globalThis);
