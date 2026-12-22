import type {
  MiniGameScope,
  PlatformHost,
  WxApi,
  WxTouch,
  WxWindowInfo,
} from './types';

interface ActiveTouch {
  id: number;
  x: number;
  y: number;
  ui: boolean;
}

export function createPlatform(
  wxApi: WxApi,
  scope: MiniGameScope,
): PlatformHost {
  const nativeCanvas = wxApi.createCanvas();
  const events = new Map<
    string,
    Array<(event: Record<string, unknown>) => void>
  >();
  const labels: Record<string, string> = {};
  const visibility: Array<(visible: boolean) => void> = [];
  let info: WxWindowInfo;
  let hidden = false;
  let routeTouch: (
    phase: 'start' | 'end',
    x: number,
    y: number,
  ) => boolean = () => false;
  let active: ActiveTouch | null = null;
  let pinch = 0;
  let multi = false;
  const stage = { clientWidth: 0, clientHeight: 0 };
  const canvas = {
    style: {} as Record<string, string>,
    get width(): number {
      return nativeCanvas.width;
    },
    set width(value: number) {
      nativeCanvas.width = value;
    },
    get height(): number {
      return nativeCanvas.height;
    },
    set height(value: number) {
      nativeCanvas.height = value;
    },
    getContext: (...args: unknown[]): unknown =>
      nativeCanvas.getContext(args[0] as string, ...args.slice(1)),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: stage.clientWidth,
      height: stage.clientHeight,
    }),
    addEventListener(
      type: string,
      listener: (event: Record<string, unknown>) => void,
    ): void {
      if (!events.has(type)) events.set(type, []);
      events.get(type)!.push(listener);
    },
    setPointerCapture(): void {},
    remove(): void {},
  };
  function emit(type: string, event: Record<string, unknown> = {}): void {
    for (const listener of events.get(type) || [])
      listener({ preventDefault() {}, ...event });
  }
  function resize(): void {
    info = wxApi.getWindowInfo
      ? wxApi.getWindowInfo()
      : wxApi.getSystemInfoSync();
    stage.clientWidth = info.windowWidth;
    stage.clientHeight = info.windowHeight;
    scope.devicePixelRatio = Math.min(info.pixelRatio || 1, 1.75);
  }
  function pointer(touch: WxTouch): Record<string, unknown> {
    return {
      pointerId: touch.identifier,
      clientX: touch.clientX,
      clientY: touch.clientY,
    };
  }
  function distance(touches: WxTouch[]): number {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY,
    );
  }
  resize();
  wxApi.onWindowResize(resize);
  wxApi.onTouchStart((event) => {
    if (hidden) return;
    if (event.touches.length > 1) {
      if (active && !active.ui) emit('pointercancel', { pointerId: active.id });
      active = null;
      multi = true;
      pinch = distance(event.touches);
      return;
    }
    if (multi || active || !event.touches.length) return;
    const t = event.touches[0];
    active = {
      id: t.identifier,
      x: t.clientX,
      y: t.clientY,
      ui: routeTouch('start', t.clientX, t.clientY),
    };
    if (!active.ui) emit('pointerdown', pointer(t));
  });
  wxApi.onTouchMove((event) => {
    if (multi) {
      if (event.touches.length > 1) {
        const next = distance(event.touches);
        emit('wheel', { deltaY: (pinch - next) * 2 });
        pinch = next;
      }
      return;
    }
    const t = event.touches.find((touch) => touch.identifier === active?.id);
    if (!t || !active || active.ui) return;
    emit('pointermove', pointer(t));
  });
  wxApi.onTouchEnd((event) => {
    if (multi) {
      if (!event.touches.length) multi = false;
      return;
    }
    const changed = event.changedTouches || [];
    const t = changed.find((touch) => touch.identifier === active?.id);
    if (!t || !active) return;
    if (active.ui) {
      if (Math.hypot(t.clientX - active.x, t.clientY - active.y) < 10)
        routeTouch('end', t.clientX, t.clientY);
    } else emit('pointerup', pointer(t));
    active = null;
  });
  wxApi.onTouchCancel(() => {
    emit('pointercancel');
    active = null;
    multi = false;
  });
  wxApi.onHide(() => {
    hidden = true;
    active = null;
    multi = false;
    emit('pointercancel');
    for (const fn of visibility) fn(false);
  });
  wxApi.onShow(() => {
    hidden = false;
    resize();
    for (const fn of visibility) fn(true);
  });
  const host: PlatformHost = {
    canvas,
    stage,
    labels,
    get info(): WxWindowInfo {
      return info;
    },
    requestFrame: (callback) =>
      (scope.requestAnimationFrame || requestAnimationFrame)(callback),
    cancelFrame: (id) =>
      (scope.cancelAnimationFrame || cancelAnimationFrame)(id),
    setLabel: (id, text) => {
      labels[id] = text;
    },
    onVisibility: (callback) => visibility.push(callback),
    onPetTap() {},
    afterRender() {},
    onError(error) {
      console.error('Mini Game renderer unavailable:', error.message);
      wxApi.showModal({
        title: '3D 画面未能启动',
        content: '请重新进入小游戏；若仍无法显示，请检查设备 WebGL 支持。',
        showCancel: false,
      });
    },
    routeTouch(callback) {
      routeTouch = callback;
    },
    emit,
  };
  scope.PetWorldHost = host;
  return host;
}
