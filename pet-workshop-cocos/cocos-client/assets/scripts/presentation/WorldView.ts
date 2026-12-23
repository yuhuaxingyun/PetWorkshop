import {
  Camera,
  Color,
  DirectionalLight,
  gfx,
  Layers,
  Mat4,
  Material,
  Mesh,
  MeshRenderer,
  Node,
  Quat,
  Texture2D,
  Vec4,
  utils,
  Vec3,
  view,
} from 'cc';
import {
  dressCourtyard,
  dressRoom,
  sceneMotion,
  naturalFinish,
  textureSize,
  naturalMeshes,
  islandGeometry,
  meshWithUVs,
  surfacePixels,
} from './SceneArt';
import { CATALOG } from '../generated/Catalog';
import { createWorld } from '../domain/WorldKernel.js';
import { GameState } from '../domain/Contracts';

export interface Piece {
  shape: string;
  c: string;
  m: number[];
  flat?: boolean;
  surface?: number;
  cut?: string;
  door?: boolean;
  group?: string;
  texture?: string;
}
interface PetBrain {
  zone: string;
  yaw: number;
  x: number;
  z: number;
  mode: string;
  working: boolean;
  setZone(zone: string): void;
  go(target: { x: number; z: number }): boolean;
  portal(): boolean;
  act(kind: string): boolean;
}
interface SceneFrame {
  zone: string;
  statics: Piece[];
  dynamic: Piece[];
}
interface WorldRuntime {
  meshes: Record<string, { positions: number[]; normals: number[] }>;
  piece: Parameters<typeof dressCourtyard>[2];
  brain: PetBrain;
  stations: Record<
    string,
    Record<string, { x: number; z: number; bowlZ?: number; y?: number }>
  >;
  sync(snapshot: GameState & { catalog: typeof CATALOG.goods }): void;
  preview(id: string | null): void;
  effectivePlaced(): string[];
  tick(dt: number): SceneFrame;
}
interface RenderItem {
  node: Node;
  renderer: MeshRenderer;
  material: string;
}

export interface WorldMaterials {
  standard: Material;
  unlit: Material;
}

export class WorldView {
  readonly runtime = createWorld() as unknown as WorldRuntime;
  readonly camera: Camera;
  private root: Node;
  private materials = new Map<string, Material>();
  private textures = new Map<string, Texture2D>();
  private staticPieces: Piece[] = [];
  private sun: DirectionalLight;
  private meshes = new Map<string, Mesh>();
  // Creator ignores mesh rebuilds on inactive renderers with an existing model.
  // Recycle only complete, identically configured mesh/material pairs.
  private spare = new Map<string, RenderItem[]>();
  private staticItems: RenderItem[] = [];
  private dynamicItems: RenderItem[] = [];
  private lightingKey = '';
  private sceneKey = '';
  private equippedKey = '';
  private focusMode = '';
  private previewId: string | null = null;
  private matrix = new Mat4();
  private rotation = new Quat();
  private translation = new Vec3();
  private scale = new Vec3();
  private yaw = 0.48;
  private elevation = 0.68;
  private zoom = 13.5;
  private eye = new Vec3();

  constructor(
    parent: Node,
    private readonly bases: WorldMaterials,
  ) {
    bases.standard.addRef();
    bases.unlit.addRef();
    this.root = new Node('PetWorld');
    parent.addChild(this.root);
    Object.assign(this.runtime.meshes, naturalMeshes());
    for (const [name, geometry] of Object.entries(this.runtime.meshes))
      this.meshes.set(name, utils.createMesh(meshWithUVs(geometry)));
    this.meshes.set(
      'island',
      utils.createMesh(meshWithUVs(islandGeometry(this.runtime.meshes.cyl))),
    );
    const cameraNode = new Node('WorldCamera');
    parent.addChild(cameraNode);
    this.camera = cameraNode.addComponent(Camera);
    this.camera.projection = Camera.ProjectionType.ORTHO;
    this.camera.visibility = Layers.Enum.DEFAULT;
    this.camera.near = 0.1;
    this.camera.far = 100;
    this.camera.clearColor = new Color(202, 207, 209, 255);
    const lightNode = new Node('Sun');
    parent.addChild(lightNode);
    lightNode.setRotationFromEuler(-52, -38, 0);
    const light = lightNode.addComponent(DirectionalLight);
    light.color = new Color(255, 248, 234, 255);
    light.illuminance = 36000;
    this.sun = light;
    const globals = parent.scene?.globals;
    if (globals) {
      globals.ambient.skyColor = new Vec4(0.62, 0.72, 0.82, 1);
      globals.ambient.skyIllum = 7500;
      globals.ambient.groundAlbedo = new Vec4(0.26, 0.24, 0.18, 1);
      // Creator 3.8 ShadowMap = 1. Crisp 2048 soft-PCF shadows prevent blotches on flat surfaces.
      globals.shadows.type = 1;
      globals.shadows.shadowMapSize = 2048;
      globals.shadows.enabled = true;
      light.shadowEnabled = true;
      light.shadowPcf = 2;
      light.shadowBias = 0.0008;
      light.shadowNormalBias = 0.045;
      light.shadowDistance = 26;
      light.csmLevel = 1;
    }
    this.updateCamera();
  }
  get zone(): string {
    return this.runtime.brain.zone;
  }
  get activity(): string {
    return (
      (
        {
          idle: '发一会儿呆',
          walk: '散步中',
          work: '认真揉面中',
          jump: '开心地跳一跳',
          sit: '坐下来歇一会儿',
          eat: '吃饭中',
          bath: '洗香香',
          drink: '咕噜咕噜喝水',
          play: '玩耍中',
        } as Record<string, string>
      )[this.runtime.brain.mode] || '陪伴中'
    );
  }
  sync(state: GameState): void {
    this.runtime.sync({ ...state, catalog: CATALOG.goods });
    this.equippedKey = state.placed.join('|');
  }
  preview(id: string | null): void {
    this.previewId = id;
    this.focusMode = CATALOG.goods.find((g) => g.id === id)?.category || '';
    this.runtime.preview(id);
    if (!id) {
      this.zoom = 13.5;
      return;
    }
    const good = CATALOG.goods.find((item) => item.id === id);
    const zone =
      good?.category === 'inside'
        ? 'inside'
        : ['house', 'yard'].includes(good?.category || '')
          ? 'yard'
          : null;
    if (zone && this.zone !== zone) this.runtime.brain.portal();
  }
  private interiorView = false;
  private pan = 0;
  private tilt = 0;
  private lens = 64;
  get eyeLevel() {
    return this.interiorView && this.zone === 'inside' && !this.previewId;
  }
  toggleView() {
    this.interiorView = !this.interiorView;
  }
  rotate(dx: number, dy: number): void {
    if (this.eyeLevel) {
      this.pan = Math.max(-0.96, Math.min(0.67, this.pan + dx * 0.005));
      this.tilt = Math.max(-0.55, Math.min(0.6, this.tilt + dy * 0.004));
      return;
    }
    this.yaw -= dx * 0.008;
    this.elevation = Math.max(
      0.38,
      Math.min(1.05, this.elevation + dy * 0.004),
    );
  }
  zoomBy(delta: number): void {
    if (this.eyeLevel) {
      this.lens = Math.min(85, Math.max(36, this.lens + delta * 0.08));
      return;
    }
    this.zoom = Math.max(4.5, Math.min(17, this.zoom + delta * 0.015));
  }
  home(): void {
    this.interiorView = false;
    this.pan = this.tilt = 0;
    this.lens = 64;
    this.yaw = 0.48;
    this.elevation = 0.68;
    this.zoom = 13.5;
  }
  private updateCamera(): void {
    if (this.zone !== 'inside') this.interiorView = false;
    if (this.eyeLevel) {
      this.camera.projection = Camera.ProjectionType.PERSPECTIVE;
      this.camera.near = 0.06;
      this.camera.fov = this.lens;
      const angle = 0.46 + this.pan;
      this.eye.set(2.19, 1.52, 3.31);
      this.camera.node.setPosition(this.eye);
      this.camera.node.lookAt(
        new Vec3(
          2.19 - Math.sin(angle),
          1.42 - this.tilt,
          3.31 - Math.cos(angle),
        ),
      );
      return;
    }
    this.camera.projection = Camera.ProjectionType.ORTHO;
    const pet = this.focusMode === 'pet';
    const house = this.focusMode === 'house' && this.zone === 'yard';
    const yaw = pet ? this.runtime.brain.yaw + 0.12 : house ? 0.29 : this.yaw;
    const elevation = pet ? 0.16 : house ? 0.26 : this.elevation;
    const size = view.getVisibleSize();
    const aspect = Math.max(0.25, size.width / Math.max(1, size.height));
    const radius =
      this.zone === 'inside'
        ? Math.max(
            4.25,
            Math.abs(Math.cos(yaw)) * 3.84 +
              Math.abs(Math.sin(yaw)) * 3.64 +
              0.23,
          )
        : 6.5;
    const halfHeight = pet
      ? Math.max(2.8, 1.38 / aspect)
      : house
        ? Math.max(7.5, 3.15 / aspect)
        : Math.max(6.7, radius / aspect) * (this.zoom / 13.5);
    // Keep selection in the visible upper portion of the screen above the drawer.
    const offset = house || pet ? 0.43 * halfHeight : 0;
    const x =
      (pet ? this.runtime.brain.x : house ? 2.2 : 0) +
      offset * Math.sin(yaw) * Math.sin(elevation);
    const y = (pet ? 0.75 : house ? 1.67 : 0.7) - offset * Math.cos(elevation);
    const z =
      (pet ? this.runtime.brain.z : house ? -2.6 : 0) +
      offset * Math.cos(yaw) * Math.sin(elevation);
    const yardRoam = !pet && !house && this.zone === 'yard';
    const distance = yardRoam ? 60 : 19;
    this.eye.set(
      x + Math.sin(yaw) * Math.cos(elevation) * distance,
      y + Math.sin(elevation) * distance,
      z + Math.cos(yaw) * Math.cos(elevation) * distance,
    );
    this.camera.node.setPosition(this.eye);
    this.camera.node.lookAt(new Vec3(x, y, z));
    this.camera.near = pet ? 17.65 : house ? 16 : 0.1;
    this.camera.far = yardRoam ? 180 : 100;
    this.camera.orthoHeight = halfHeight;
  }
  tap(x: number, y: number): string | null {
    const brain = this.runtime.brain;
    const scale = view.getScaleX();
    const near = (position: Vec3, radius: number): boolean => {
      const screen = this.camera.worldToScreen(position);
      return Math.hypot(x - screen.x, y - screen.y) < radius * scale;
    };
    const door =
      this.zone === 'yard' ? new Vec3(2.1, 1, -1.55) : new Vec3(0, 0.65, 3.15);
    // Projected touch regions overlap at portrait scale. Select the nearest centre.
    let best = Infinity;
    let hit = '';
    const consider = (name: string, p: Vec3, radius: number) => {
      const screen = this.camera.worldToScreen(p);
      const distance = Math.hypot(x - screen.x, y - screen.y);
      if (distance < radius * scale && distance < best) {
        best = distance;
        hit = name;
      }
    };
    consider('door', door, 26);
    for (const kind of ['eat', 'drink', 'bath']) {
      const station = this.runtime.stations[this.zone][kind];
      consider(
        kind,
        new Vec3(
          station.x,
          (station.y || 0) + 0.27,
          station.bowlZ ?? station.z + 0.65,
        ),
        22,
      );
    }
    if (hit === 'door') {
      brain.portal();
      return null;
    }
    if (hit) return hit === 'eat' ? 'feed' : hit;
    if (near(new Vec3(brain.x, 1.15, brain.z), 40)) return 'pet';
    const ray = this.camera.screenPointToRay(x, y);
    if (Math.abs(ray.d.y) < 0.00001) return null;
    const t = -ray.o.y / ray.d.y;
    if (t < 0) return null;
    const target = { x: ray.o.x + ray.d.x * t, z: ray.o.z + ray.d.z * t };
    if (brain.working) return 'working';
    return brain.go(target) ? null : 'blocked';
  }
  tick(dt: number): void {
    this.updateCamera();
    const frame = this.runtime.tick(dt);
    const key = frame.zone + '|' + this.equippedKey + '|' + this.previewId;
    if (this.sceneKey !== key) {
      this.staticPieces =
        frame.zone === 'yard'
          ? dressCourtyard(
              frame.statics,
              this.runtime.effectivePlaced(),
              this.runtime.piece,
            )
          : dressRoom(
              frame.statics,
              this.runtime.effectivePlaced(),
              this.runtime.piece,
            );
      this.applyPool(this.staticItems, this.staticPieces);
      this.sceneKey = key;
    }
    // Door matrices animate each frame; static embellishments retain their cache.
    const doors = frame.statics.filter((piece) => piece.door);
    let doorIndex = 0;
    this.staticPieces.forEach((piece, index) => {
      const item = this.staticItems[index];
      if (piece.door) this.transform(item.node, doors[doorIndex++].m);
      if (piece.cut)
        item.node.active = !(
          (piece.cut === 'ceiling' && !this.eyeLevel) ||
          (piece.cut === 'right' && !this.eyeLevel && this.eye.x > -1) ||
          (piece.cut === 'front' && (this.eyeLevel || this.eye.z > -1)) ||
          (piece.cut === 'left' && this.eye.x < -1) ||
          (piece.cut === 'back' && this.eye.z < -1)
        );
    });
    this.applyPool(this.dynamicItems, sceneMotion(frame.dynamic, frame.zone));
    const dusk = this.runtime.effectivePlaced().includes('light_dusk');
    const lightingKey = frame.zone + String(dusk);
    if (this.lightingKey === lightingKey) return;
    this.lightingKey = lightingKey;
    const inside = frame.zone === 'inside';
    this.sun.illuminance = dusk
      ? inside
        ? 16000
        : 21000
      : inside
        ? 28000
        : 38000;
    this.sun.color = dusk
      ? new Color(255, 218, 186, 255)
      : new Color(255, 248, 234, 255);
    this.camera.clearColor = dusk
      ? new Color(137, 143, 153, 255)
      : new Color(204, 234, 246, 255);
  }
  private texture(kind: string): Texture2D {
    let texture = this.textures.get(kind);
    if (!texture) {
      const size = textureSize(kind);
      const levels = Math.max(1, Math.round(Math.log2(size)) + 1);
      texture = new Texture2D();
      texture.reset({
        width: size,
        height: size,
        format: Texture2D.PixelFormat.RGBA8888,
        mipmapLevel: levels,
      });
      texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
      texture.setMipFilter(Texture2D.Filter.LINEAR);
      texture.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.REPEAT);
      let mip = surfacePixels(kind, size);
      let mipSize = size;
      texture.uploadData(mip, 0);
      for (let level = 1; level < levels; level++) {
        const nextSize = Math.max(1, mipSize >> 1);
        const next = new Uint8Array(nextSize * nextSize * 4);
        for (let y = 0; y < nextSize; y++) {
          for (let x = 0; x < nextSize; x++) {
            const i00 = ((y * 2) * mipSize + x * 2) * 4;
            const i10 = ((y * 2) * mipSize + Math.min(mipSize - 1, x * 2 + 1)) * 4;
            const i01 = (Math.min(mipSize - 1, y * 2 + 1) * mipSize + x * 2) * 4;
            const i11 =
              (Math.min(mipSize - 1, y * 2 + 1) * mipSize +
                Math.min(mipSize - 1, x * 2 + 1)) *
              4;
            const dst = (y * nextSize + x) * 4;
            for (let c = 0; c < 4; c++) {
              next[dst + c] = (mip[i00 + c] + mip[i10 + c] + mip[i01 + c] + mip[i11 + c] + 2) >> 2;
            }
          }
        }
        texture.uploadData(next, level);
        mip = next;
        mipSize = nextSize;
      }
      this.textures.set(kind, texture);
    }
    return texture;
  }
  private material(piece: Piece): [string, Material] {
    const texture =
      piece.texture ||
      (piece.surface === 1
        ? 'wood'
        : piece.surface === 2
          ? 'linen'
          : piece.surface === 5
            ? 'roof'
            : 'plaster');
    const key = `${piece.c}|${piece.surface || 0}|${piece.flat || false}|${texture}`;
    let result = this.materials.get(key);
    if (!result) {
      result = new Material();
      result.copy(piece.flat ? this.bases.unlit : this.bases.standard, {
        defines: piece.flat
          ? texture === 'view'
            ? { USE_TEXTURE: true }
            : {}
          : { USE_ALBEDO_MAP: true },
        states: { rasterizerState: { cullMode: gfx.CullMode.NONE } },
      });
      if (!result.passes || result.passes.length === 0)
        throw new Error('场景材质尚未就绪，请等待资源导入完成后重新预览');
      const baseColor = Color.fromHEX(new Color(), '#' + piece.c);
      if (!piece.flat) {
        // Compensate Cocos PBR + ACES tone-mapping desaturation so yard colors match H5.
        const avg = (baseColor.r + baseColor.g + baseColor.b) / 3;
        const sat = 1.24;
        const gain = 0.91;
        baseColor.r = Math.max(0, Math.min(255, Math.round((avg + (baseColor.r - avg) * sat) * gain)));
        baseColor.g = Math.max(0, Math.min(255, Math.round((avg + (baseColor.g - avg) * sat) * gain)));
        baseColor.b = Math.max(0, Math.min(255, Math.round((avg + (baseColor.b - avg) * sat) * gain)));
      }
      result.setProperty(piece.flat ? 'mainColor' : 'albedo', baseColor);
      if (piece.flat && texture === 'view')
        result.setProperty('mainTexture', this.texture(texture));
      if (!piece.flat) {
        result.setProperty('albedoMap', this.texture(texture));
        const roughness =
          texture === 'water' || texture === 'spring' || texture === 'glass'
            ? 0.14
            : piece.surface === 3 ||
                texture === 'glaze' ||
                texture === 'porcelain'
              ? 0.22
              : piece.surface === 4
                ? 0.28
                : texture === 'walnut' ||
                    texture === 'boards' ||
                    texture === 'roomFloor' ||
                    texture === 'beech'
                  ? 0.46
                  : texture === 'fur'
                    ? 0.62
                    : texture === 'wood'
                      ? 0.66
                    : texture === 'stone' ||
                        texture === 'travertine' ||
                        texture === 'roof'
                      ? 0.76
                      : texture === 'plaster' ||
                          texture === 'linen' ||
                          texture === 'weave' ||
                          texture === 'ikat'
                        ? 0.85
                        : 0.92;
        result.setProperty('roughness', roughness);
        result.setProperty('metallic', piece.surface === 4 ? 0.65 : 0);
      }
      this.materials.set(key, result);
    }
    return [key, result];
  }
  private transform(node: Node, matrix: number[]): void {
    Mat4.fromArray(this.matrix, matrix);
    Mat4.toRTS(this.matrix, this.rotation, this.translation, this.scale);
    node.setRTS(this.rotation, this.translation, this.scale);
  }
  private applyPool(pool: RenderItem[], pieces: Piece[]): void {
    const release = (item: RenderItem) => {
      item.node.active = false;
      let bin = this.spare.get(item.material);
      if (!bin) {
        bin = [];
        this.spare.set(item.material, bin);
      }
      bin.push(item);
    };
    while (pool.length > pieces.length) release(pool.pop()!);
    pieces.forEach((piece, index) => {
      const [finish, material] = this.material(
        pool === this.dynamicItems ? naturalFinish(piece) : piece,
      );
      const key = piece.shape + '|' + finish;
      let item: RenderItem | undefined = pool[index];
      if (item?.material !== key) {
        if (item) release(item);
        item = this.spare.get(key)?.pop();
        if (!item) {
          const mesh = this.meshes.get(piece.shape);
          if (!mesh) throw new Error('缺少模型 ' + piece.shape);
          const node = new Node('Model-' + piece.shape);
          node.active = false;
          this.root.addChild(node);
          const renderer = node.addComponent(MeshRenderer);
          renderer.setSharedMaterial(material, 0);
          renderer.mesh = mesh;
          item = { node, renderer, material: key };
        }
        pool[index] = item;
      }
      item.renderer.shadowCastingMode =
        piece.group === 'ground' ||
        piece.cut === 'ceiling' ||
        piece.flat ||
        (piece.m[13] < 0.22 &&
          !['trunk', 'leaves', 'shade', 'tips', 'tap', 'enamel'].includes(
            piece.shape,
          ))
          ? MeshRenderer.ShadowCastingMode.OFF
          : MeshRenderer.ShadowCastingMode.ON;
      item.renderer.receiveShadow = MeshRenderer.ShadowReceivingMode.ON;
      this.transform(item.node, piece.m);
      item.node.active = true;
    });
  }
  dispose(): void {
    this.root.destroy();
    for (const material of this.materials.values()) material.destroy();
    for (const mesh of this.meshes.values()) mesh.destroy();
    for (const texture of this.textures.values()) texture.destroy();
    this.bases.standard.decRef();
    this.bases.unlit.decRef();
  }
}
