import {
  _decorator,
  Component,
  EventTouch,
  EventMouse,
  game,
  Game,
  input,
  Input,
  JsonAsset,
  Material,
  ResolutionPolicy,
  resources,
  profiler,
  view,
} from 'cc';
import { CareKind } from '../domain/Contracts';
import { GameRepository } from '../domain/GameRepository';
import { BackendConfig, createPlatform } from '../platform/PlatformAdapter';
import { GameUI } from '../presentation/GameUI';
import { WorldMaterials, WorldView } from '../presentation/WorldView';

const { ccclass } = _decorator;

@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  private repository: GameRepository | null = null;
  private world: WorldView | null = null;
  private ui: GameUI | null = null;
  private unsubscribe: (() => void) | null = null;
  private visible = true;
  private touch: {
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null = null;
  private mouse: {
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null = null;
  private pinch = 0;
  private multi = false;

  start(): void {
    profiler?.hideStats();
    view.setDesignResolutionSize(390, 844, ResolutionPolicy.SHOW_ALL);
    const loadMaterial = (name: string): Promise<Material> =>
      new Promise((resolve, reject) => {
        resources.load('materials/' + name, Material, (error, asset) =>
          error ? reject(error) : resolve(asset),
        );
      });
    const loadConfig = new Promise<BackendConfig>((resolve) => {
      resources.load('BackendConfig', JsonAsset, (error, asset) =>
        resolve(
          error
            ? { apiOrigin: '', allowLocalHttp: false }
            : (asset.json as BackendConfig),
        ),
      );
    });
    Promise.all([
      loadConfig,
      loadMaterial('WorldStandard'),
      loadMaterial('WorldUnlit'),
    ])
      .then(([config, standard, unlit]) => {
        if (this.isValid) this.initialize(config, { standard, unlit });
      })
      .catch((error: Error) => console.error('游戏启动资源加载失败：', error));
  }
  private initialize(config: BackendConfig, materials: WorldMaterials): void {
    this.repository = new GameRepository(createPlatform(config));
    this.world = new WorldView(this.node, materials);
    this.ui = new GameUI(this.node, this.repository, this.world);
    this.world.sync(this.repository.state);
    this.unsubscribe = this.repository.subscribe(() => {
      this.world!.sync(this.repository!.state);
      this.ui!.invalidate();
    });
    input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
    input.on(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
    input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
    input.on(Input.EventType.MOUSE_WHEEL, this.onMouseWheel, this);
    game.on(Game.EVENT_HIDE, this.onHide, this);
    game.on(Game.EVENT_SHOW, this.onShow, this);
    this.repository
      .resume()
      .catch((error: Error) => this.ui!.toast(error.message));
  }
  update(dt: number): void {
    if (!this.visible || !this.world || !this.ui) return;
    this.world.tick(Math.min(dt, 0.05));
    this.ui.tick();
  }
  private onHide(): void {
    this.visible = false;
    this.onTouchCancel();
  }
  private onShow(): void {
    this.visible = true;
    this.ui?.invalidate();
    if (this.repository?.cloud)
      this.repository
        .resume()
        .catch((error: Error) => this.ui?.toast(error.message));
  }
  private onTouchStart(event: EventTouch): void {
    if (!this.ui || !this.visible) return;
    const touches = event.getAllTouches();
    if (touches.length > 1) {
      this.touch = null;
      this.multi = true;
      this.pinch = touches[0]
        .getLocation()
        .subtract(touches[1].getLocation())
        .length();
      return;
    }
    const uiPoint = event.getUILocation();
    if (this.multi || this.ui.hit(uiPoint)) return;
    const visibleHeight = view.getVisibleSize().height;
    if (visibleHeight > 0 && uiPoint.y < Math.max(110, visibleHeight * 0.14))
      return;
    const point = event.getLocation();
    const id = event.getID();
    if (id === null) return;
    this.touch = {
      id,
      x: point.x,
      y: point.y,
      startX: point.x,
      startY: point.y,
    };
  }
  private onTouchMove(event: EventTouch): void {
    const touches = event.getAllTouches();
    if (this.multi) {
      if (touches.length > 1) {
        const next = touches[0]
          .getLocation()
          .subtract(touches[1].getLocation())
          .length();
        this.world?.zoomBy(this.pinch - next);
        this.pinch = next;
      }
      return;
    }
    if (!this.touch || event.getID() !== this.touch.id) return;
    const point = event.getLocation();
    this.world?.rotate(point.x - this.touch.x, -(point.y - this.touch.y));
    this.touch.x = point.x;
    this.touch.y = point.y;
  }
  private onTouchEnd(event: EventTouch): void {
    if (this.multi) {
      if (event.getAllTouches().length <= 1) this.multi = false;
      return;
    }
    if (
      !this.touch ||
      !this.world ||
      !this.ui ||
      event.getID() !== this.touch.id
    )
      return;
    const point = event.getLocation();
    const touch = this.touch;
    this.touch = null;
    if (Math.hypot(point.x - touch.startX, point.y - touch.startY) > 8) return;
    this.tapScene(point.x, point.y);
  }
  private tapScene(x: number, y: number): void {
    if (!this.world || !this.ui) return;
    const result = this.world.tap(x, y);
    if (result === 'pet') this.ui.open('care');
    else if (result === 'working') this.ui.toast('领取面包后可以继续自由散步');
    else if (result === 'blocked')
      this.ui.toast('这里有物品挡住了，请选择空地');
    else if (result)
      this.ui
        .care(result as CareKind)
        .catch((error: Error) => this.ui!.toast(error.message));
  }
  private onMouseDown(event: EventMouse): void {
    if (
      !this.visible ||
      !this.ui ||
      event.getButton() !== EventMouse.BUTTON_LEFT ||
      this.ui.hit(event.getUILocation())
    )
      return;
    const point = event.getLocation();
    this.mouse = { x: point.x, y: point.y, startX: point.x, startY: point.y };
  }
  private onMouseMove(event: EventMouse): void {
    if (!this.mouse) return;
    const point = event.getLocation();
    this.world?.rotate(point.x - this.mouse.x, -(point.y - this.mouse.y));
    this.mouse.x = point.x;
    this.mouse.y = point.y;
  }
  private onMouseUp(event: EventMouse): void {
    if (!this.mouse || event.getButton() !== EventMouse.BUTTON_LEFT) return;
    const point = event.getLocation();
    const start = this.mouse;
    this.mouse = null;
    if (Math.hypot(point.x - start.startX, point.y - start.startY) <= 8)
      this.tapScene(point.x, point.y);
  }
  private onMouseWheel(event: EventMouse): void {
    if (this.visible && this.ui && !this.ui.hit(event.getUILocation()))
      this.world?.zoomBy(event.getScrollY());
  }
  private onTouchCancel(): void {
    this.touch = null;
    this.mouse = null;
    this.multi = false;
  }
  onDestroy(): void {
    this.unsubscribe?.();
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    input.off(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
    input.off(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
    input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
    input.off(Input.EventType.MOUSE_WHEEL, this.onMouseWheel, this);
    game.off(Game.EVENT_HIDE, this.onHide, this);
    game.off(Game.EVENT_SHOW, this.onShow, this);
    this.ui?.dispose();
    this.world?.dispose();
  }
}
