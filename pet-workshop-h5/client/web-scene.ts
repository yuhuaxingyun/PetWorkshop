/* Little Paw Days: original dependency-free WebGL courtyard and procedural character. */
(function (global: Record<string, any>) {
  'use strict';

  interface MeshBuffers {
    pb: WebGLBuffer;
    nb: WebGLBuffer;
    uv: WebGLBuffer;
    count: number;
  }

  interface ThumbTarget {
    framebuffer: WebGLFramebuffer;
    texture: WebGLTexture;
    depth: WebGLRenderbuffer;
  }

  interface PointerState {
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
  }

  interface CameraState {
    azimuth: number;
    elevation: number;
    zoom: number;
  }

  const host: WorldHost | undefined = global.PetWorldHost;
  const doc: Document | undefined = global.document;
  if (!doc && !host) return;
  const requestAnimationFrame: (cb: FrameRequestCallback) => number = host
    ? host.requestFrame
    : global.requestAnimationFrame.bind(global);
  const cancelAnimationFrame: (id: number) => void = host
    ? host.cancelFrame
    : global.cancelAnimationFrame.bind(global);
  const stage: any = host ? host.stage : doc!.querySelector('#scene');
  if (!stage) return;
  const canvas: any = host ? host.canvas : doc!.createElement('canvas');
  const hint: any = host
    ? { hidden: false, innerHTML: '' }
    : doc!.createElement('div');
  if (!host) {
    canvas.id = 'world3d';
    canvas.setAttribute(
      'aria-label',
      '可旋转的3D庭院。拖动旋转，点击空地让宠物走过去。',
    );
    canvas.setAttribute('role', 'img');
    stage.insertBefore(canvas, stage.firstChild);
    hint.id = 'world-loading';
    hint.innerHTML =
      '<b>正在搭建 3D 小庭院</b><span>种好树，再把小店长接过来…</span>';
    stage.append(hint);
  }
  function setSceneLabel(id: string, text: string): void {
    if (host) host.setLabel(id, text);
    else doc!.querySelector(id)!.textContent = text;
  }
  let gl: WebGLRenderingContext;
  try {
    const context = canvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      powerPreference: 'low-power',
    }) as WebGLRenderingContext | null;
    if (!context) throw Error('WebGL unavailable');
    gl = context;
  } catch (e) {
    hint.innerHTML =
      '<b>当前设备未能开启 3D</b><span>已保留 2D 庭院，可继续喂食和营业。</span><button onclick="this.parentElement.remove()">继续体验</button>';
    canvas.remove();
    if (host) host.onError(e);
    return;
  }
  try {
    const runtime = createBrowserWorld();
    const {
      M,
      V,
      clamp,
      color,
      world,
      brain,
      stations: CARE_STATIONS,
      PROP_SPOTS,
      refreshNavigation,
      appearance,
      propParts,
      propModelCache,
      effectivePlaced,
    } = runtime;
    const vert = `
      attribute vec3 aPosition;
      attribute vec3 aNormal;
      attribute vec2 aUV;
      uniform mat4 uModel;
      uniform mat4 uVP;
      uniform mat3 uNormal;
      varying vec2 vUV;
      varying vec3 vNormal;
      varying vec3 vPosition;

      void main() {
        vec4 world = uModel * vec4(aPosition, 1.0);
        vNormal = normalize(uNormal * aNormal);
        vPosition = world.xyz;
        vUV=aUV;
        gl_Position = uVP * world;
      }
    `;

    const frag = `
      precision mediump float;
      varying vec2 vUV;
      varying vec3 vNormal;
      varying vec3 vPosition;
      uniform vec3 uColor;
      uniform vec3 uEye;
      uniform vec3 uSky;
      uniform float uUnlit;
      uniform vec3 uTint;
      uniform float uSurface;
      uniform sampler2D uMap;
      uniform sampler2D uShadow;
      uniform vec2 uPet;
      uniform float uFloor;

      void main() {
        vec3 normal = uFloor > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(vNormal);
        vec3 direction = normalize(vec3(-0.6, 1.0, 0.7));
        float light = max(dot(normal, direction), 0.0);
        float hemisphere = normal.y * 0.13;
        vec3 mapSample = texture2D(uMap, vUV).rgb;
        if (uFloor > 0.5) {
          float seamBlend = smoothstep(10.0, 15.6, length(vPosition.xz));
          mapSample = mix(mapSample, vec3(0.84, 0.85, 0.82), seamBlend);
        }
        vec3 base = mapSample * uColor;
        float shine = 0.0;
        if (uSurface > 2.5 && uSurface < 4.5) {
          vec3 viewDirection = normalize(uEye - vPosition);
          float highlight = max(dot(reflect(-direction, normal), viewDirection), 0.0);
          shine = pow(highlight, uSurface > 3.5 ? 48.0 : 30.0) * (uSurface > 3.5 ? 0.22 : 0.1);
        }
        vec3 lit = base * (0.63 + light * 0.42 + hemisphere);
        lit += vec3(shine) * vec3(1.0, 0.96, 0.84);
        lit = mix(lit, base, uUnlit) * uTint;
        vec2 d=(vPosition.xz-uPet)*vec2(1.65,1.3);
        lit *= 1.0-uFloor*0.34*exp(-dot(d,d)*1.6);
        if(uFloor>0.5){
          vec2 uv=vPosition.xz/16.0+0.5;
          vec2 o=vec2(0.0015,0.0);
          float shade=texture2D(uShadow,uv).r*2.0
            +texture2D(uShadow,uv+o).r+texture2D(uShadow,uv-o).r
            +texture2D(uShadow,uv+o.yx).r+texture2D(uShadow,uv-o.yx).r;
          lit*=1.0-shade*0.038;
        }
        float fog = smoothstep(24.0, 56.0, distance(vPosition, uEye));
        gl_FragColor = vec4(mix(lit, uSky, fog), 1.0);
      }
    `;

    function shader(type: number, src: string): WebGLShader {
      const sh = gl.createShader(type);
      if (!sh) throw Error('Shader allocation failed');
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
      return sh;
    }
    const program = gl.createProgram()!;
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vert));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error('Shader link failed');
    gl.useProgram(program);
    const loc: Record<string, any> = {};
    for (const n of [
      'uModel',
      'uVP',
      'uNormal',
      'uColor',
      'uEye',
      'uSky',
      'uUnlit',
      'uTint',
      'uSurface',
      'uFloor',
      'uPet',
    ])
      loc[n] = gl.getUniformLocation(program, n);
    loc.pos = gl.getAttribLocation(program, 'aPosition');
    loc.norm = gl.getAttribLocation(program, 'aNormal');
    gl.enable(gl.DEPTH_TEST);
    gl.enableVertexAttribArray(loc.pos);
    gl.enableVertexAttribArray(loc.norm);
    loc.uv = gl.getAttribLocation(program, 'aUV');
    gl.enableVertexAttribArray(loc.uv);
    const palette = new Map<string, number[]>(),
      textures = new Map<string, WebGLTexture>(),
      meshes: Record<string, MeshBuffers> = {};
    function upload(values: Float32Array): WebGLBuffer {
      const buffer = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
      return buffer;
    }
    for (const [name, geometry] of Object.entries(art.geometry)) {
      const positions = floats(geometry.positions),
        normals = floats(geometry.normals),
        uvs = floats(geometry.uvs);
      meshes[name] = {
        pb: upload(positions),
        nb: upload(normals),
        uv: upload(uvs),
        count: positions.length / 3,
      };
    }
    const surfaceMap: Record<number, string> = {
      1: 'wood',
      2: 'linen',
      5: 'roof',
    };
    function bindTexture(piece: ScenePiece): void {
      const kind =
        piece.texture ||
        (piece.surface ? surfaceMap[piece.surface] : undefined) ||
        'plaster';
      if (!textures.has(kind)) {
        const texture = gl.createTexture()!,
          pixels = bytes(art.surfaces[kind]),
          size = Math.sqrt(pixels.length / 4);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          size,
          size,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        textures.set(kind, texture);
      } else gl.bindTexture(gl.TEXTURE_2D, textures.get(kind)!);
    }
    let lastMesh: MeshBuffers | null = null;
    function draw(piece: ScenePiece, parent?: number[] | null): void {
      const model = parent ? M.mul(parent, piece.m) : piece.m;
      const me = meshes[piece.shape];
      if (lastMesh !== me) {
        gl.bindBuffer(gl.ARRAY_BUFFER, me.pb);
        gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, me.nb);
        gl.vertexAttribPointer(loc.norm, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, me.uv);
        gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 0, 0);
        lastMesh = me;
      }
      gl.uniformMatrix4fv(loc.uModel, false, model);
      let normal = piece.normal;
      if (parent || !normal) {
        const inv = M.inverse(model)!;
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
        if (!parent) piece.normal = normal;
      }
      gl.uniformMatrix3fv(loc.uNormal, false, normal);
      if (!palette.has(piece.c)) palette.set(piece.c, color(piece.c));
      gl.uniform3fv(loc.uColor, palette.get(piece.c)!);
      gl.uniform1f(loc.uUnlit, piece.flat ? 1 : 0);
      gl.uniform1f(loc.uSurface, piece.surface || 0);
      bindTexture(piece);
      gl.uniform1f(
        loc.uFloor,
        piece.group === 'ground' && !takingPhoto ? 1 : 0,
      );
      gl.drawArrays(gl.TRIANGLES, 0, me.count);
    }
    // Project static silhouettes once per layout. The cat keeps a moving contact shadow.
    const sun = gl.createProgram()!;
    gl.attachShader(
      sun,
      shader(
        gl.VERTEX_SHADER,
        `
      attribute vec3 position;
      uniform mat4 model;
      void main(){
        vec3 p=(model*vec4(position,1.0)).xyz;
        vec2 floorPoint=p.xz+max(0.0,p.y)*vec2(0.60,-0.70);
        gl_Position=vec4(floorPoint/8.0,0.0,1.0);
      }`,
      ),
    );
    gl.attachShader(
      sun,
      shader(
        gl.FRAGMENT_SHADER,
        `
      precision mediump float;
      void main(){gl_FragColor=vec4(1.0);}
    `,
      ),
    );
    gl.bindAttribLocation(sun, loc.pos, 'position');
    gl.linkProgram(sun);
    if (!gl.getProgramParameter(sun, gl.LINK_STATUS))
      throw Error('Shadow shader link failed');
    const sunMatrix = gl.getUniformLocation(sun, 'model');
    const shadowTarget = gl.createFramebuffer()!,
      shadowMap = gl.createTexture()!;
    gl.uniform1i(gl.getUniformLocation(program, 'uShadow'), 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      512,
      512,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      shadowMap,
      0,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    function projectSunlight(parts: ScenePiece[]): void {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
      gl.viewport(0, 0, 512, 512);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(sun);
      gl.disableVertexAttribArray(loc.uv);
      gl.disableVertexAttribArray(loc.norm);
      for (const part of parts) {
        if (
          part.cut ||
          part.group === 'ground' ||
          part.flat ||
          part.m[13] < 0.06
        )
          continue;
        const mesh = meshes[part.shape];
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pb);
        gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(sunMatrix, false, part.m);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }
      gl.enableVertexAttribArray(loc.uv);
      gl.enableVertexAttribArray(loc.norm);
      gl.useProgram(program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      lastMesh = null;
    }
    let takingPhoto = false,
      sceneKey = '',
      scene: ScenePiece[] = [];
    function styled(zone: ZoneKind, ids: string[]): ScenePiece[] {
      const { base, variants } = art.rooms[zone];
      const removed = new Set<number>(),
        extras: ScenePiece[] = [];
      for (const id of ids) {
        const change = variants[id];
        if (!change) continue;
        for (const i of change.remove) removed.add(i);
        extras.push(...change.add);
      }
      return base.filter((_, i) => !removed.has(i)).concat(extras);
    }
    function renderScene(snapshot: ScenePiece[]): void {
      const ids = effectivePlaced(),
        key = brain.zone + '|' + ids.join(',');
      if (sceneKey !== key) {
        scene = styled(brain.zone, ids);
        projectSunlight(scene);
        sceneKey = key;
      }
      const opening =
        brain.zone === 'yard' && Math.hypot(brain.x - 2.1, brain.z + 1) < 1.25;
      const hinge = opening
        ? M.mul(
            M.translation(1.66, 0, -1.68),
            M.mul(M.ry(-1.2), M.translation(-1.66, 0, 1.68)),
          )
        : null;
      gl.uniform2f(loc.uPet, brain.x, brain.z);
      for (const piece of scene) {
        if (
          piece.cut === 'ceiling' ||
          (piece.cut === 'front' && eye[2] > -1) ||
          (piece.cut === 'right' && eye[0] > -1) ||
          (piece.cut === 'left' && eye[0] < -1) ||
          (piece.cut === 'back' && eye[2] < -1)
        )
          continue;
        draw(piece, piece.door ? hinge : null);
      }
      for (const piece of snapshot) draw(piece);
    }
    let vp = M.identity(),
      eye = [0, 0, 0],
      azimuth = 0.48,
      elevation = 0.68,
      zoom = 13.5,
      previous = 0,
      paused = false,
      frame = 0,
      contextLost = false,
      disposed = false;
    function resize(): number {
      const w = stage.clientWidth,
        h = stage.clientHeight,
        dpr = Math.min(global.devicePixelRatio || 1, 1.75);
      if (
        canvas.width !== Math.round(w * dpr) ||
        canvas.height !== Math.round(h * dpr)
      ) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      return w / h;
    }
    function previewTarget(slot?: string): number[] {
      if (world.preview && PROP_SPOTS[world.preview]) {
        const [x, z] = PROP_SPOTS[world.preview][brain.zone];
        return [x, -0.65, z];
      }
      if (slot && ['hat', 'outfit', 'coat'].includes(slot))
        return [brain.x, -0.35, brain.z];
      if (
        slot &&
        ['roof', 'walls', 'door', 'window', 'awning'].includes(slot) &&
        brain.zone === 'yard'
      )
        return [2.2, 0.1, -3];
      if (brain.zone === 'inside' && slot === 'inside_sofa')
        return [2.3, -0.4, -0.7];
      if (brain.zone === 'inside' && slot === 'inside_bed')
        return [1.9, -0.4, -2.7];
      return brain.zone === 'inside' ? [0, 0.6, 0] : [0, 0.65, 0.1];
    }

    let lastLabel = '',
      lastZone = '',
      previewCamera: CameraState | null = null;
    function loop(now: number): void {
      if (disposed) return;
      frame = requestAnimationFrame(loop);
      if (paused || contextLost) {
        previous = now;
        return;
      }
      const dt = previous ? (now - previous) / 1000 : 0;
      previous = now;
      const snapshot = runtime.tick(dt);
      const previewSlot = world.catalog?.find(
        (g) => g.id === world.preview,
      )?.slot;
      const aspect = resize(),
        target = previewTarget(previewSlot),
        distance = 19;
      eye = [
        Math.sin(azimuth) * Math.cos(elevation) * distance,
        Math.sin(elevation) * distance,
        Math.cos(azimuth) * Math.cos(elevation) * distance,
      ];
      const view = M.look(eye, target);
      const inside = brain.zone === 'inside';
      const radius = inside
        ? Math.abs(Math.cos(azimuth)) * 3.84 +
          Math.abs(Math.sin(azimuth)) * 3.64 +
          0.3
        : 5.85;
      const height = world.preview
        ? zoom / 2
        : (Math.max(6.7, radius / aspect) * zoom) / 13.5;
      const orthoNear = !inside && !world.preview ? -55 : 0.1;
      const orthoFar = !inside && !world.preview ? 120 : 70;
      vp = M.mul(
        M.ortho(
          -height * aspect,
          height * aspect,
          -height,
          height,
          orthoNear,
          orthoFar,
        ),
        view,
      );
      const dusk = effectivePlaced().includes('light_dusk');
      const skyColor: [number, number, number] = dusk
        ? [0.65, 0.65, 0.72]
        : [0.859, 0.87, 0.827];
      gl.clearColor(skyColor[0], skyColor[1], skyColor[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix4fv(loc.uVP, false, vp);
      gl.uniform3fv(loc.uEye, eye);
      gl.uniform3fv(loc.uSky, skyColor);
      lastMesh = null;
      gl.uniform3fv(loc.uTint, dusk ? [1, 0.88, 0.8] : [1, 1, 1]);
      renderScene(snapshot);
      if (lastZone !== brain.zone) {
        lastZone = brain.zone;
        const isInside = brain.zone === 'inside';
        setSceneLabel('#house-toggle-label', isInside ? '去庭院' : '进屋看看');
        setSceneLabel(
          '#scene-label',
          world.name + (isInside ? '的温暖小屋' : '的面包庭院'),
        );
        if (typeof global.onPetZoneChange === 'function')
          global.onPetZoneChange(brain.zone);
      }
      const modeLabels: Record<string, string> = {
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
      const label = modeLabels[brain.mode] || '';
      if (lastLabel !== label) {
        lastLabel = label;
        if (host) host.setLabel('#pet-activity', label);
        else doc!.querySelector('#pet-activity')!.textContent = label;
      }
      if (host) host.afterRender(gl, now);
    }
    let pointer: PointerState | null = null,
      dragged = false,
      pinching = false,
      pinchDistance = 0;
    const activePointers = new Map<number, { x: number; y: number }>();
    function currentPinchDistance(): number {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
    function releasePointer(e?: PointerEvent): void {
      if (e) {
        activePointers.delete(e.pointerId);
        if (pointer && pointer.id === e.pointerId) pointer = null;
      } else {
        activePointers.clear();
        pointer = null;
      }
      if (activePointers.size < 2) pinchDistance = 0;
      if (activePointers.size === 0) pinching = false;
    }
    canvas.style.touchAction = 'none';
    canvas.addEventListener('gesturestart', (e: Event) => e.preventDefault());
    canvas.addEventListener('gesturechange', (e: Event) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const bottomGuard = Math.max(96, rect.height * 0.14);
      if (rect.height > 0 && e.clientY > rect.bottom - bottomGuard) return;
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
      if (pointer || pinching) return;
      pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
      };
      dragged = false;
    });
    canvas.addEventListener('pointermove', (e: PointerEvent) => {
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
      if (!pointer || e.pointerId !== pointer.id) return;
      if (
        Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > 7
      )
        dragged = true;
      if (dragged) {
        azimuth -= (e.clientX - pointer.x) * 0.008;
        elevation = clamp(
          elevation + (e.clientY - pointer.y) * 0.004,
          0.38,
          1.05,
        );
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    });
    canvas.addEventListener('pointerup', (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (pinching) {
        if (activePointers.size < 2) pinchDistance = 0;
        if (activePointers.size === 0) pinching = false;
        return;
      }
      if (!pointer || pointer.id !== e.pointerId) return;
      pointer = null;
      if (dragged) return;
      const rect = canvas.getBoundingClientRect(),
        px = ((e.clientX - rect.left) / rect.width) * 2 - 1,
        py = 1 - ((e.clientY - rect.top) / rect.height) * 2;
      const door = brain.zone === 'inside' ? [0, 0.65, 3.15] : [2.1, 1, -1.55];
      const doorScreen = M.point(vp, door);
      if (
        Math.hypot(
          ((px - doorScreen[0]) * rect.width) / 2,
          ((py - doorScreen[1]) * rect.height) / 2,
        ) < 26
      ) {
        brain.portal();
        return;
      }
      for (const kind of ['eat', 'drink', 'bath']) {
        const station = CARE_STATIONS[brain.zone][kind],
          p = M.point(vp, [station.x, 0.3, station.bowlZ ?? station.z + 0.65]);
        if (
          Math.hypot(
            ((px - p[0]) * rect.width) / 2,
            ((py - p[1]) * rect.height) / 2,
          ) < 22 &&
          typeof global.performPetCare === 'function'
        ) {
          global.performPetCare(kind === 'eat' ? 'feed' : kind);
          return;
        }
      }
      const petScreen = M.point(vp, [brain.x, 1.15, brain.z]);
      if (
        Math.hypot(
          ((px - petScreen[0]) * rect.width) / 2,
          ((py - petScreen[1]) * rect.height) / 2,
        ) < 40
      ) {
        if (host) host.onPetTap();
        else (doc!.querySelector('#pet') as HTMLElement).click();
        return;
      }
      const inverse = M.inverse(vp);
      if (!inverse) return;
      const a = M.point(inverse, [px, py, -1]),
        b = M.point(inverse, [px, py, 1]),
        d = V.sub(b, a),
        t = -a[1] / d[1];
      if (t < 0) return;
      const target = { x: a[0] + d[0] * t, z: a[2] + d[2] * t };
      if (brain.working) {
        global.PetWorld.notify('小店长正在营业，领取收益后就能自由散步啦');
        return;
      }
      if (!brain.go(target))
        global.PetWorld.notify('这里有东西挡住啦，试试点庭院里的空地');
    });
    canvas.addEventListener('pointercancel', (e: PointerEvent) =>
      releasePointer(e),
    );
    canvas.addEventListener('lostpointercapture', (e: PointerEvent) =>
      releasePointer(e),
    );
    canvas.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        zoom = clamp(zoom + e.deltaY * 0.007, 9.5, 17);
      },
      { passive: false },
    );
    const thumbCache = new Map<string, string>();
    let thumbTarget: ThumbTarget | null = null;
    function previewSelection(
      id: string,
    ): { slot: string; ids: string[] } | null {
      const slot = world.catalog?.find((g) => g.id === id)?.slot;
      if (!slot) return null;
      const equipped = world.placed.filter(
        (other) => world.catalog?.find((g) => g.id === other)?.slot !== slot,
      );
      return { slot, ids: [...equipped, id] };
    }
    function previewParts(id: string, slot: string): ScenePiece[] | null {
      if (PROP_SPOTS[id]) return propParts(id);
      if (['coat', 'hat', 'outfit'].includes(slot)) return null;
      const ids = previewSelection(id)!.ids;
      const zone: ZoneKind = slot.startsWith('inside_') ? 'inside' : 'yard';
      const parts = styled(zone, ids);
      return parts.filter(({ group, shape, m, texture, cut }) => {
        const x = m[12],
          z = m[14];
        switch (slot) {
          case 'trees':
            return (
              ['trunk', 'shade', 'leaves', 'tips'].includes(shape) &&
              x < 0 &&
              z < 0
            );
          case 'pond':
            return Math.hypot(x + 3.3, z - 1.5) < 1.65;
          case 'inside_wall':
            return group === 'shell' && cut === 'back';
          case 'inside_floor':
            return texture === 'roomFloor';
          case 'inside_sofa':
            return group === 'sectional';
          case 'inside_bed':
            return group === 'bed';
          case 'path':
          case 'fence':
            return group === slot;
          case 'ground':
            return texture === 'lawn';
          case 'bench':
            return Math.hypot(x + 1.7, z + 0.7) < 1.4;
          case 'light':
            return group !== 'ground' && Math.abs(x) < 6 && Math.abs(z) < 6;
          default:
            return (
              group === 'house' ||
              (z < -1.32 && x > 0.25 && x < 4.18 && group !== 'fence')
            );
        }
      });
    }
    function previewBounds(parts: ScenePiece[]): {
      lo: number[];
      hi: number[];
    } {
      const lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      for (const p of parts) {
        const m = p.m,
          half = ['box', 'softbox'].includes(p.shape)
            ? [0.5, 0.5, 0.5]
            : p.shape === 'ball'
              ? [1, 1, 1]
              : [1, 0.5, 1];
        for (let i = 0; i < 3; i++) {
          const extent =
            Math.abs(m[i]) * half[0] +
            Math.abs(m[4 + i]) * half[1] +
            Math.abs(m[8 + i]) * half[2];
          lo[i] = Math.min(lo[i], m[12 + i] - extent);
          hi[i] = Math.max(hi[i], m[12 + i] + extent);
        }
      }
      return { lo, hi };
    }
    // Reuse one offscreen target instead of creating a WebGL context per card.
    function ensureThumbnailTarget(W: number, H: number): void {
      if (!thumbTarget) {
        const framebuffer = gl.createFramebuffer()!,
          texture = gl.createTexture()!,
          depth = gl.createRenderbuffer()!;
        thumbTarget = { framebuffer, texture, depth };
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          W,
          H,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          texture,
          0,
        );
        gl.framebufferRenderbuffer(
          gl.FRAMEBUFFER,
          gl.DEPTH_ATTACHMENT,
          gl.RENDERBUFFER,
          depth,
        );
        if (
          gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
        )
          throw Error('Thumbnail framebuffer unavailable');
      }
    }

    // Flip WebGL pixels into top-down image rows for the catalogue image.
    function encodeThumbnail(W: number, H: number): string {
      const pixels = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const output = doc!.createElement('canvas');
      output.width = W;
      output.height = H;
      const ctx = output.getContext('2d');
      if (!ctx) throw Error('Thumbnail export unavailable');
      const image = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++)
        image.data.set(
          pixels.subarray((H - y - 1) * W * 4, (H - y) * W * 4),
          y * W * 4,
        );
      ctx.putImageData(image, 0, 0);
      return output.toDataURL('image/png');
    }

    // Always restore the live scene state, even when photo export fails.
    function thumbnail(id: string): string | null {
      if (contextLost || disposed) return null;
      const selection = previewSelection(id);
      if (!selection) return null;
      const key = id + '|' + selection.ids.slice().sort().join(',');
      if (thumbCache.has(key)) return thumbCache.get(key)!;
      const W = 192,
        H = 150,
        pet = ['outfit', 'hat', 'coat'].includes(selection.slot);
      const parts = pet ? null : previewParts(id, selection.slot);
      if (!pet && !parts) return null;
      const saved = {
        preview: world.preview,
        placed: world.placed,
        brain: { ...brain },
      };
      try {
        takingPhoto = true;
        ensureThumbnailTarget(W, H);
        gl.bindFramebuffer(gl.FRAMEBUFFER, thumbTarget!.framebuffer);
        gl.viewport(0, 0, W, H);
        world.placed = selection.ids;
        world.preview = null;
        const bounds = pet
            ? { lo: [-0.85, 0, -1.3], hi: [0.85, 2.4, 0.7] }
            : previewBounds(parts!),
          center = bounds.lo.map((v, i) => (v + bounds.hi[i]) / 2),
          radius = Math.max(
            1,
            Math.hypot(...bounds.hi.map((v, i) => v - bounds.lo[i])) / 2,
          ),
          distance = radius * 3 + 5;
        const photoEye = [
            center[0] + distance * 0.46,
            center[1] + distance * 0.4,
            center[2] + distance * 0.76,
          ],
          view = M.look(photoEye, center);
        let halfX = 0,
          halfY = 0;
        for (let a = 0; a < 8; a++) {
          const p = M.point(
            view,
            bounds.lo.map((v, i) => ((a >> i) & 1 ? bounds.hi[i] : v)),
          );
          halfX = Math.max(halfX, Math.abs(p[0]));
          halfY = Math.max(halfY, Math.abs(p[1]));
        }
        const half = Math.max(halfY, halfX / (W / H)) * (pet ? 1.08 : 1.12),
          dusk = selection.ids.includes('light_dusk');
        gl.clearColor(
          dusk ? 0.73 : 0.95,
          dusk ? 0.7 : 0.95,
          dusk ? 0.73 : 0.89,
          1,
        );
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniformMatrix4fv(
          loc.uVP,
          false,
          M.mul(
            M.ortho(
              (-half * W) / H,
              (half * W) / H,
              -half,
              half,
              0.1,
              distance + radius * 4 + 10,
            ),
            view,
          ),
        );
        gl.uniform3fv(loc.uEye, photoEye);
        gl.uniform3fv(loc.uTint, dusk ? [1, 0.88, 0.8] : [1, 1, 1]);
        lastMesh = null;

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
          for (const part of runtime.portrait()) draw(part);
        } else
          for (const piece of parts!) {
            draw(piece);
          }
        const url = encodeThumbnail(W, H);
        if (thumbCache.size >= 50)
          thumbCache.delete(thumbCache.keys().next().value!);
        thumbCache.set(key, url);
        return url;
      } catch {
        return null;
      } finally {
        takingPhoto = false;
        world.preview = saved.preview;
        world.placed = saved.placed;
        Object.assign(brain, saved.brain);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        lastMesh = null;
      }
    }
    const api: PetWorldApi = {
      thumbnail,
      getPreviewInfo(id: string): PetWorldPreviewInfo | null {
        const selected = previewSelection(id);
        if (!selected) return null;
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
      sync(s: PetWorldSnapshot): void {
        world.name = s.name;
        world.placed = s.placed || [];
        world.catalog = s.catalog || [];
        refreshNavigation();
        brain.sync(s.working);
      },
      act(kind: string): boolean {
        return brain.act(kind);
      },
      portal(): boolean {
        return brain.portal();
      },
      preview(id: string | null): void {
        if (id) {
          if (!previewCamera) previewCamera = { azimuth, elevation, zoom };
          const slot = world.catalog?.find((g) => g.id === id)?.slot;
          zoom = previewCamera.zoom;
          if (PROP_SPOTS[id]) zoom = 6.2;
          else if (
            slot &&
            ['inside_sofa', 'inside_bed'].includes(slot) &&
            brain.zone === 'inside'
          )
            zoom = 7;
          else if (slot && ['hat', 'outfit', 'coat'].includes(slot)) zoom = 9.5;
          else if (
            slot &&
            ['roof', 'walls', 'door', 'window', 'awning'].includes(slot)
          )
            zoom = 11;
        } else if (previewCamera) {
          ({ azimuth, elevation, zoom } = previewCamera);
          previewCamera = null;
        }
        world.preview = id || null;
        refreshNavigation();
      },
      getZone(): ZoneKind {
        return brain.zone;
      },
      home(): void {
        azimuth = 0.48;
        elevation = 0.68;
        zoom = 13.5;
      },
      notify(msg: string): void {
        if (typeof global.showWorldToast === 'function')
          global.showWorldToast(msg);
      },
      getState(): PetWorldState {
        return {
          x: brain.x,
          z: brain.z,
          mode: brain.mode,
          zone: brain.zone,
          working: brain.working,
        };
      },
      reset(): void {
        runtime.clearNavigation();
        brain.setZone('yard');
        world.preview = null;
        brain.x = -0.6;
        brain.z = 1;
        brain.path = [];
        brain.mode = 'idle';
        brain.timer = 2;
        brain.working = false;
      },
      dispose(): void {
        disposed = true;
        cancelAnimationFrame(frame);
        for (const me of Object.values(meshes)) {
          gl.deleteBuffer(me.pb);
          gl.deleteBuffer(me.nb);
          gl.deleteBuffer(me.uv);
        }
        if (thumbTarget) {
          gl.deleteFramebuffer(thumbTarget.framebuffer);
          gl.deleteTexture(thumbTarget.texture);
          gl.deleteRenderbuffer(thumbTarget.depth);
        }
        for (const texture of textures.values()) gl.deleteTexture(texture);
        thumbCache.clear();
        propModelCache.clear();
        gl.deleteProgram(sun);
        gl.deleteTexture(shadowMap);
        gl.deleteFramebuffer(shadowTarget);
        gl.deleteProgram(program);
      },
    };
    global.PetWorld = api;
    canvas.addEventListener('webglcontextlost', (e: Event) => {
      e.preventDefault();
      contextLost = true;
      hint.hidden = false;
      hint.innerHTML =
        '<b>3D 画面暂时中断</b><span>进度已保留，请刷新页面恢复庭院。</span>';
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (host) host.onError(new Error('图形上下文已恢复，请重新进入小游戏'));
      else global.location.reload();
    });
    if (host) {
      host.onVisibility((visible) => {
        paused = !visible;
        previous = 0;
        releasePointer();
      });
    } else {
      doc!.addEventListener('visibilitychange', () => {
        paused = doc!.hidden;
        previous = 0;
      });
      const shopView = doc!.querySelector('#shop-view') as HTMLElement;
      const observer = new MutationObserver(() => {
        paused = doc!.hidden || shopView.hidden;
        previous = 0;
      });
      observer.observe(shopView, {
        attributes: true,
        attributeFilter: ['hidden'],
      });
      stage.classList.add('has-3d');
      hint.hidden = true;
      (doc!.querySelector('#camera-home') as HTMLElement).onclick = () =>
        api.home();
    }
    if (typeof global.getPetWorldSnapshot === 'function')
      api.sync(global.getPetWorldSnapshot());
    if (typeof global.onDecorWorldReady === 'function')
      global.onDecorWorldReady();
    frame = requestAnimationFrame(loop);
  } catch (error) {
    console.error('3D initialization failed', error);
    if (host) host.onError(error);
    canvas.remove();
    hint.innerHTML =
      '<b>3D 初始化未完成</b><span>已保留 2D 庭院，喂食和营业仍可使用。</span><button onclick="this.parentElement.remove()">继续体验</button>';
  }
})(
  typeof GameGlobal !== 'undefined'
    ? GameGlobal
    : typeof window !== 'undefined'
      ? window
      : globalThis,
);
