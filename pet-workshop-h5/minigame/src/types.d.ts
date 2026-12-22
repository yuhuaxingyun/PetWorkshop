export interface MiniGameConfig {
  apiOrigin: string;
  allowLocalHttp: boolean;
}

export interface WxWindowInfo {
  windowWidth: number;
  windowHeight: number;
  pixelRatio?: number;
  safeArea?: {
    top: number;
    bottom: number;
  };
}

export interface WxTouch {
  identifier: number;
  clientX: number;
  clientY: number;
}

export interface WxTouchEvent {
  touches: WxTouch[];
  changedTouches?: WxTouch[];
}

export interface WxCanvas {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D;
  getContext(
    type: 'webgl' | 'experimental-webgl',
    options?: Record<string, unknown>,
  ): WebGLRenderingContext;
  getContext(type: string, ...args: unknown[]): unknown;
}

export interface WxRequestOptions {
  url: string;
  method: string;
  data?: unknown;
  timeout?: number;
  header?: Record<string, string>;
  success: (res: { statusCode: number; data: any }) => void;
  fail: (err?: unknown) => void;
}

export interface WxApi {
  createCanvas(): WxCanvas;
  getWindowInfo?(): WxWindowInfo;
  getSystemInfoSync(): WxWindowInfo;
  getMenuButtonBoundingClientRect?(): { bottom: number } | null;
  getStorageSync(key: string): any;
  setStorageSync(key: string, value: unknown): void;
  removeStorageSync(key: string): void;
  onWindowResize(cb: () => void): void;
  onTouchStart(cb: (event: WxTouchEvent) => void): void;
  onTouchMove(cb: (event: WxTouchEvent) => void): void;
  onTouchEnd(cb: (event: WxTouchEvent) => void): void;
  onTouchCancel(cb: () => void): void;
  onHide(cb: () => void): void;
  onShow(cb: () => void): void;
  showModal(options: {
    title: string;
    content: string;
    showCancel?: boolean;
    success?: (res: { confirm: boolean }) => void;
  }): void;
  login(options: {
    success: (res: { code?: string }) => void;
    fail: () => void;
  }): void;
  request(options: WxRequestOptions): void;
  onKeyboardConfirm(cb: (res: { value: string }) => void): void;
  offKeyboardConfirm(cb: (res: { value: string }) => void): void;
  onKeyboardComplete(cb: () => void): void;
  offKeyboardComplete(cb: () => void): void;
  hideKeyboard(options: Record<string, unknown>): void;
  showKeyboard(options: {
    defaultValue: string;
    maxLength: number;
    multiple: boolean;
    confirmHold: boolean;
    confirmType: string;
    fail: () => void;
  }): void;
}

export interface DiaryEntry {
  id?: string;
  title: string;
  text: string;
  day?: number;
}

export interface GameState {
  version: number;
  name: string;
  coins: number;
  love: number;
  level: number;
  bread: number;
  ordersDone: number;
  workStart: number | null;
  workRate?: number | null;
  owned: string[];
  placed: string[];
  diary: DiaryEntry[];
  careCounts?: Record<string, number>;
  [key: string]: unknown;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  slot?: string;
  price: number;
}

export interface OrderItem {
  name: string;
  qty: number;
  reward: number;
}

export interface CatalogData {
  goods: CatalogItem[];
  orders: OrderItem[];
}

export interface GameRules {
  cycleMs: number;
  offlineCapMs: number;
  breadPerCycle: number;
  [key: string]: number;
}

export interface RulesModule {
  initial(now: number): GameState;
  daily(state: GameState, now: number): void;
  reduce(
    state: GameState,
    type: string,
    payload: Record<string, unknown>,
    now: number,
    makeId: () => string,
  ): { bread?: number; coins?: number; [key: string]: unknown };
  RULES: GameRules;
}

export interface PetWorldApi {
  sync(snapshot: Record<string, unknown>): void;
  act(kind: string): boolean;
  preview(itemId: string | null): void;
  getZone(): string;
  portal(): boolean;
  home(): void;
}

export interface PlatformHost {
  canvas: {
    style: Record<string, string>;
    width: number;
    height: number;
    getContext: (...args: unknown[]) => unknown;
    getBoundingClientRect: () => {
      left: number;
      top: number;
      width: number;
      height: number;
    };
    addEventListener(
      type: string,
      listener: (event: Record<string, unknown>) => void,
    ): void;
    setPointerCapture(): void;
    remove(): void;
  };
  stage: { clientWidth: number; clientHeight: number };
  labels: Record<string, string>;
  readonly info: WxWindowInfo;
  requestFrame: (callback: FrameRequestCallback) => number;
  cancelFrame: (id: number) => void;
  setLabel: (id: string, text: string) => void;
  onVisibility: (callback: (visible: boolean) => void) => number;
  onPetTap: () => void;
  afterRender: (gl: WebGLRenderingContext, now: number) => void;
  onError: (error: Error) => void;
  routeTouch: (
    callback: (phase: 'start' | 'end', x: number, y: number) => boolean,
  ) => void;
  emit: (type: string, event?: Record<string, unknown>) => void;
}

export interface MiniGameScope {
  devicePixelRatio?: number;
  requestAnimationFrame?: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame?: (id: number) => void;
  PetWorldHost?: PlatformHost;
  PetWorld?: PetWorldApi;
  showWorldToast?: (text: string) => void;
  performPetCare?: (kind: string) => void;
  getPetWorldSnapshot?: () => Record<string, unknown>;
  onPetZoneChange?: () => void;
}

declare global {
  const wx: WxApi;
  const GameGlobal: MiniGameScope;
  function require(id: string): any;
  const module: { exports: any };
}
