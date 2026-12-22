interface CatalogItem {
  id: string;
  name: string;
  emoji: string;
  price: number;
  desc: string;
  category?: string;
  slot?: string;
}

interface OrderItem {
  name: string;
  qty: number;
  reward: number;
}

interface DiaryEntry {
  id: string;
  title: string;
  text: string;
  emoji: string;
  date: number;
}

type TaskKey = 'feed' | 'play' | 'work';
type CareKind = 'jump' | 'sit' | 'bath' | 'drink';
type ZoneKind = 'yard' | 'inside';
type ViewKind = 'shop' | 'room' | 'diary' | 'settings';

interface GameState {
  version: number;
  name: string;
  bread: number;
  ordersDone: number;
  coins: number;
  love: number;
  mood: number;
  level: number;
  created: number;
  workStart: number | null;
  workRate: number | null;
  day: string;
  feedCount: number;
  playCount: number;
  tasks: Record<TaskKey, boolean>;
  owned: string[];
  placed: string[];
  diary: DiaryEntry[];
  careCounts?: Record<CareKind, number>;
}

interface IncomeResult {
  cycles: number;
  amount: number;
  elapsed: number;
  bread?: number;
}

interface CloudUser {
  id: string;
  username: string;
}

interface CloudPendingOp {
  requestId: string;
  expectedRevision: number;
  type: string;
  payload: Record<string, unknown>;
}

interface CloudGameApi {
  mode: string;
  user: CloudUser | null;
  revision: number;
  updatedAt: number;
  pending: CloudPendingOp | null;
  sending: boolean;
  serverTime: number;
  clockAt: number;
  usesCloud(): boolean;
  now(): number;
  command?(type: string, payload?: Record<string, unknown>): Promise<boolean>;
}

interface PetWorldSnapshot {
  name: string;
  working: boolean;
  placed: string[];
  catalog: Array<{ id: string; slot?: string }>;
}

interface PetWorldState {
  x: number;
  z: number;
  mode: string;
  zone: ZoneKind;
  working: boolean;
}

interface PetWorldPreviewInfo {
  slot: string;
  partCount: number;
  colors: Record<string, string>;
  modelSource: 'shared-prop' | 'scene-meshes' | 'shared-pet';
}

interface PetWorldApi {
  thumbnail(id: string): string | null;
  getPreviewInfo(id: string): PetWorldPreviewInfo | null;
  sync(snapshot: PetWorldSnapshot): void;
  act(kind: string): boolean;
  portal(): boolean;
  preview(id: string | null): void;
  getZone(): ZoneKind;
  home(): void;
  notify(msg: string): void;
  getState(): PetWorldState;
  reset(): void;
  dispose(): void;
}

interface ScenePiece {
  shape: string;
  c: string;
  m: number[];
  flat?: boolean;
  surface?: number;
  texture?: string;
  group?: string;
  cut?: string;
  door?: boolean;
  normal?: number[];
}

interface ArtGeometryEntry {
  positions: string;
  normals: string;
  uvs: string;
}

interface ArtRoomVariant {
  remove: number[];
  add: ScenePiece[];
}

interface ArtRoomData {
  base: ScenePiece[];
  variants: Record<string, ArtRoomVariant>;
}

interface ArtClip {
  period: number;
  keys: Array<string | Float32Array>;
  parts: Array<{ shape: string; c: string; surface?: number; flat?: boolean }>;
}

interface ArtBundle {
  icons: Record<string, Array<[string, ...any[]]>>;
  geometry: Record<string, ArtGeometryEntry>;
  surfaces: Record<string, string>;
  rooms: Record<ZoneKind, ArtRoomData>;
  clips: Array<Record<string, ArtClip>>;
}

interface WorldHost {
  canvas: any;
  stage: { clientWidth: number; clientHeight: number };
  labels: Record<string, string>;
  info: { pixelRatio?: number };
  requestFrame: (cb: FrameRequestCallback) => number;
  cancelFrame: (id: number) => void;
  setLabel: (id: string, text: string) => void;
  onVisibility: (cb: (visible: boolean) => void) => void;
  onPetTap: () => void;
  afterRender: (gl: WebGLRenderingContext, now: number) => void;
  onError: (error: unknown) => void;
}

declare const art: ArtBundle;
declare const GameGlobal: Record<string, any> | undefined;

interface Window {
  CloudGame?: CloudGameApi;
  PetWorld?: PetWorldApi;
  PetWorldHost?: WorldHost;
  CourtyardMath?: Record<string, unknown>;
  performPetCare?: (type: string) => void;
  onPetZoneChange?: (zone: ZoneKind) => void;
  onDecorWorldReady?: () => void;
  showWorldToast?: (msg: string) => void;
  getPetWorldSnapshot?: () => PetWorldSnapshot;
}
