import { paintControl, careNames } from './PanelArt';
import { actions, paintAction, Painter } from './GardenDock';
import {
  BlockInputEvents,
  Button,
  Camera,
  Canvas,
  Color,
  EditBox,
  gfx,
  Graphics,
  HorizontalTextAlignment,
  Label,
  Layers,
  native,
  Node,
  Sprite,
  SpriteFrame,
  sys,
  Texture2D,
  UITransform,
  Vec2,
  VerticalTextAlignment,
  view,
} from 'cc';
import { CATALOG } from '../generated/Catalog';
import { RULES } from '../generated/Rules.js';
import { CareKind, CommandType } from '../domain/Contracts';
import { GameRepository } from '../domain/GameRepository';
import { wechatTopInset } from '../platform/PlatformAdapter';
import { WorldView } from './WorldView';

type Goods = (typeof CATALOG.goods)[number];
interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface NativeFieldSpec {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  value: string;
  placeholder: string;
  password: boolean;
  maxLength: number;
  returnType: 'next' | 'done';
  nextId: string;
}
interface NativeFieldHandler {
  change: (value: string) => void;
  onReturn?: () => void;
}

export class GameUI {
  private root: Node;
  private pageNode: Node;
  private camera: Camera;
  private regions: Region[] = [];
  private width = 390;
  private height = 844;
  private panel = '';
  private category = 'props';
  private page = 0;
  private selected: Goods | null = null;
  private statusLabel: Label | null = null;
  private activityLabel: Label | null = null;
  private workLabel: Label | null = null;
  private message = '';
  private messageUntil = 0;
  private username = '';
  private password = '';
  private name = '';
  private activeEditBoxes: EditBox[] = [];
  private skyFrames = new Map<boolean, SpriteFrame>();
  private skyTextures = new Map<boolean, Texture2D>();
  private nativeFieldSpecs: NativeFieldSpec[] = [];
  private nativeHandlers = new Map<string, NativeFieldHandler>();
  private panelRoot: Node | null = null;
  private currentParent: Node;
  private editingCount = 0;
  private panelShiftY = 0;
  private dirty = true;
  private lastZone = '';

  constructor(
    parent: Node,
    readonly repository: GameRepository,
    readonly world: WorldView,
  ) {
    this.root = new Node('GameCanvas');
    this.root.layer = Layers.Enum.UI_2D;
    parent.addChild(this.root);
    this.root.addComponent(UITransform);
    const canvas = this.root.addComponent(Canvas);
    canvas.alignCanvasWithScreen = false;
    const cameraNode = new Node('UICamera');
    this.root.addChild(cameraNode);
    cameraNode.setPosition(0, 0, 1000);
    this.camera = cameraNode.addComponent(Camera);
    this.camera.projection = Camera.ProjectionType.ORTHO;
    this.camera.clearFlags = gfx.ClearFlagBit.DEPTH;
    this.camera.visibility = Layers.Enum.UI_2D;
    this.camera.priority = 2;
    this.camera.near = 0.1;
    this.camera.far = 2000;
    canvas.cameraComponent = this.camera;
    this.pageNode = new Node('Page');
    this.pageNode.layer = Layers.Enum.UI_2D;
    this.root.addChild(this.pageNode);
    this.currentParent = this.pageNode;
    if (this.useNativeInlineInput()) {
      native.bridge.onNative = (arg0: string, arg1?: string | null) => {
        if (!arg1) return;
        let data: { id?: string; value?: string };
        try {
          data = JSON.parse(arg1) as { id?: string; value?: string };
        } catch {
          return;
        }
        const handler = data.id ? this.nativeHandlers.get(data.id) : undefined;
        if (!handler) return;
        const val = typeof data.value === 'string' ? data.value : '';
        if (arg0 === 'inlineInput:change') {
          handler.change(val);
        } else if (arg0 === 'inlineInput:return') {
          handler.change(val);
          handler.onReturn?.();
        }
      };
    }
  }
  private useNativeInlineInput(): boolean {
    return (
      sys.isNative &&
      (sys.os === sys.OS.IOS || sys.os === sys.OS.ANDROID) &&
      typeof native !== 'undefined' &&
      !!native?.bridge
    );
  }
  invalidate(): void {
    this.dirty = true;
  }
  toast(text: string): void {
    this.message = text;
    this.messageUntil = Date.now() + 4000;
  }
  hit(point: Vec2): boolean {
    const x = point.x;
    const y = this.height - point.y;
    return this.regions.some(
      (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h,
    );
  }
  private run(task: () => Promise<unknown>): void {
    task().catch((error: Error) => this.toast(error.message));
  }
  async care(kind: CareKind): Promise<void> {
    await this.repository.command('pet.interact', { kind });
    this.world.runtime.brain.act(kind === 'feed' ? 'eat' : kind);
  }
  private async command(
    type: CommandType,
    payload: Record<string, unknown> = {},
  ): Promise<void> {
    const result = await this.repository.command(type, payload);
    const e = result?.effects;
    this.toast(
      e?.bread
        ? `获得 ${e.bread} 个面包`
        : e?.coins
          ? `金币 ${e.coins > 0 ? '+' : ''}${e.coins}`
          : '已保存',
    );
  }
  private blurAll(): void {
    if (this.useNativeInlineInput()) {
      native.bridge.sendToNative('inlineInput:blur', '');
    }
    for (const box of this.activeEditBoxes) {
      try {
        if (box.isValid) box.blur();
      } catch {
        // ignore if native EditBox already torn down
      }
    }
  }
  private onEditFocus(focused: boolean): void {
    this.editingCount = Math.max(0, this.editingCount + (focused ? 1 : -1));
    if (!this.panelRoot || !this.panelRoot.isValid) return;
    const desired =
      this.editingCount > 0 && this.panel === 'account'
        ? 90
        : this.editingCount > 0 && this.panel === 'rename'
          ? 24
          : 0;
    const delta = desired - this.panelShiftY;
    if (delta === 0) return;
    this.panelShiftY = desired;
    const pos = this.panelRoot.position;
    this.panelRoot.setPosition(pos.x, pos.y + delta, pos.z);
  }
  open(panel: string): void {
    this.blurAll();
    this.world.preview(null);
    this.panel = panel;
    this.selected = null;
    this.page = 0;
    if (panel === 'rename') {
      this.name = '';
    }
    this.editingCount = 0;
    this.panelShiftY = 0;
    this.invalidate();
  }
  private widget(
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    this.currentParent.addChild(node);
    node.addComponent(UITransform).setContentSize(w, h);
    node.setPosition(x + w / 2 - this.width / 2, this.height / 2 - y - h / 2);
    return node;
  }
  private box(
    x: number,
    y: number,
    w: number,
    h: number,
    block = false,
    color = '#fffdf4',
  ): Node {
    const node = this.widget('Card', x, y, w, h);
    const graphics = node.addComponent(Graphics);
    graphics.fillColor = Color.fromHEX(new Color(), color);
    graphics.roundRect(-w / 2, -h / 2, w, h, 12);
    graphics.fill();
    if (block) {
      node.addComponent(BlockInputEvents);
      this.regions.push({ x, y, w, h });
    }
    return node;
  }
  private skySpriteFrame(dusk: boolean): SpriteFrame {
    let frame = this.skyFrames.get(dusk);
    if (frame) return frame;
    const texW = 2;
    const texH = 256;
    const pixels = new Uint8Array(texW * texH * 4);
    for (let y = 0; y < texH; y++) {
      const t = y / (texH - 1);
      const s = 1 - t;
      const smooth = s * s * (3 - 2 * s);
      const alpha = Math.round((dusk ? 240 : 248) * smooth);
      const r = dusk
        ? Math.round(176 + (232 - 176) * t)
        : Math.round(230 + (198 - 230) * t);
      const gr = dusk
        ? Math.round(186 + (196 - 186) * t)
        : Math.round(248 + (234 - 248) * t);
      const b = dusk
        ? Math.round(214 + (178 - 214) * t)
        : Math.round(255 + (248 - 255) * t);
      for (let x = 0; x < texW; x++) {
        const idx = (y * texW + x) * 4;
        pixels[idx] = r;
        pixels[idx + 1] = gr;
        pixels[idx + 2] = b;
        pixels[idx + 3] = alpha;
      }
    }
    const texture = new Texture2D();
    texture.reset({
      width: texW,
      height: texH,
      format: Texture2D.PixelFormat.RGBA8888,
      mipmapLevel: 1,
    });
    texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
    texture.setWrapMode(
      Texture2D.WrapMode.CLAMP_TO_EDGE,
      Texture2D.WrapMode.CLAMP_TO_EDGE,
    );
    texture.uploadData(pixels);
    frame = new SpriteFrame();
    frame.texture = texture;
    this.skyTextures.set(dusk, texture);
    this.skyFrames.set(dusk, frame);
    return frame;
  }
  private drawSkyBackdrop(w: number, h: number, dusk: boolean): void {
    const skyH = Math.round(h * 0.36);
    const node = this.widget('Sky', 0, 0, w, skyH);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.type = Sprite.Type.SIMPLE;
    sprite.spriteFrame = this.skySpriteFrame(dusk);
    node.getComponent(UITransform)!.setContentSize(w, skyH);
  }
  private text(
    value: string,
    x: number,
    y: number,
    w: number,
    size = 14,
  ): Label {
    const node = this.widget('Text', x, y, w, 28);
    const label = node.addComponent(Label);
    label.string = value;
    label.fontSize = size;
    label.lineHeight = 26;
    label.color = new Color(56, 76, 62, 255);
    label.horizontalAlign = HorizontalTextAlignment.LEFT;
    label.overflow = Label.Overflow.CLAMP;
    return label;
  }
  private painter(g: Graphics): Painter {
    const color = (c: string) => Color.fromHEX(new Color(), c);
    return {
      disk: (cx, cy, r, c) => {
        g.fillColor = color(c);
        g.circle(cx, cy, r);
        g.fill();
      },
      rect: (cx, cy, w, h, r, c) => {
        g.fillColor = color(c);
        g.roundRect(cx, cy, w, h, r);
        g.fill();
      },
      path: (points, c, line) => {
        g.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2)
          g.lineTo(points[i], points[i + 1]);
        if (line) {
          g.strokeColor = color(c);
          g.lineWidth = line;
          g.stroke();
        } else {
          g.close();
          g.fillColor = color(c);
          g.fill();
        }
      },
    };
  }
  private button(
    value: string,
    x: number,
    y: number,
    w: number,
    callback: () => void,
    disabled = false,
    selected = false,
    h = 40,
  ): void {
    const node = this.widget('Button-' + value, x, y, w, h);
    this.regions.push({ x, y, w, h });
    const art = paintControl(
      this.painter(node.addComponent(Graphics)),
      value,
      w,
      h,
      disabled,
      selected,
    );
    const text = new Node('Label');
    text.layer = Layers.Enum.UI_2D;
    node.addChild(text);
    text.addComponent(UITransform).setContentSize(art.width, 23);
    text.setPosition(art.x, art.y, 0);
    const label = text.addComponent(Label);
    label.string = value;
    label.fontSize = art.size;
    label.isBold = true;
    label.lineHeight = 21;
    label.horizontalAlign = HorizontalTextAlignment.CENTER;
    label.color = Color.fromHEX(new Color(), art.color);
    label.overflow = Label.Overflow.SHRINK;
    const button = node.addComponent(Button);
    button.transition = Button.Transition.SCALE;
    button.zoomScale = 0.95;
    button.interactable = !disabled;
    node.on(Button.EventType.CLICK, callback);
  }
  private gardenDock(footer: number) {
    const width = this.width;
    const cell = (width - 24) / 5;
    this.box(9, footer + 35, width - 18, 70, true, '#d7b985');
    this.box(9, footer + 32, width - 18, 70, true, '#fffbeb');
    const callbacks = [
      () => this.open('diary'),
      () => this.open('care'),
      () => this.run(() => this.care('feed')),
      () => this.run(() => this.command('shop.upgrade')),
      () => this.open('decor'),
    ];
    actions.forEach((name, index) => {
      const x = 12 + index * cell;
      const main = index === 2;
      const y = footer + (main ? 0 : 20),
        h = footer + 102 - y;
      const holder = this.widget('Dock-' + name, x, y, cell, h);
      this.regions.push({ x, y, w: cell, h });
      const icon = new Node('Illustration');
      icon.layer = Layers.Enum.UI_2D;
      holder.addChild(icon);
      icon.setPosition(0, h / 2 - (main ? 36 : 27), 0);
      const g = icon.addComponent(Graphics);
      const color = (c: string) => Color.fromHEX(new Color(), c);
      paintAction(
        this.painter(g),
        index,
        ['diary', 'care', '', '', 'decor'][index] === this.panel &&
          !!this.panel,
      );
      const caption = new Node('Caption');
      caption.layer = Layers.Enum.UI_2D;
      holder.addChild(caption);
      caption.addComponent(UITransform).setContentSize(cell - 1, 23);
      caption.setPosition(0, -h / 2 + 14, 0);
      const text = caption.addComponent(Label);
      text.string = name;
      text.fontSize = main ? 14 : 12;
      text.lineHeight = 21;
      text.isBold = true;
      text.horizontalAlign = HorizontalTextAlignment.CENTER;
      text.color = color(main ? '#8a4820' : '#405636');
      text.overflow = Label.Overflow.SHRINK;
      const button = holder.addComponent(Button);
      button.interactable =
        this.repository.canChange || ![2, 3].includes(index);
      button.transition = Button.Transition.SCALE;
      button.zoomScale = 0.93;
      holder.on(Button.EventType.CLICK, callbacks[index]);
    });
  }
  private input(
    id: string,
    value: string,
    placeholder: string,
    x: number,
    y: number,
    width: number,
    change: (value: string) => void,
    options: {
      password?: boolean;
      maxLength?: number;
      returnType?: number;
      nextId?: string;
      onReturn?: () => void;
    } = {},
  ): EditBox | null {
    const {
      password = false,
      maxLength = password ? 128 : 24,
      returnType = EditBox.KeyboardReturnType.DONE,
      nextId = '',
      onReturn,
    } = options;
    const bg = this.box(x, y, width, 40, false, '#e9eddf');
    this.regions.push({ x, y, w: width, h: 40 });
    if (this.useNativeInlineInput()) {
      this.nativeFieldSpecs.push({
        id,
        x,
        y,
        w: width,
        h: 40,
        value,
        placeholder,
        password,
        maxLength,
        returnType:
          returnType === EditBox.KeyboardReturnType.NEXT ? 'next' : 'done',
        nextId,
      });
      this.nativeHandlers.set(id, { change, onReturn });
      return null;
    }
    // EditBox auto-adds a Sprite component on enable, which conflicts with
    // Graphics (both are UIRenderer) on the same node in Cocos Creator 3.8.
    const editNode = new Node('EditBox');
    editNode.active = false;
    editNode.layer = Layers.Enum.UI_2D;
    editNode.addComponent(UITransform).setContentSize(width - 20, 36);
    const field = new Node('InputText');
    editNode.addChild(field);
    field.layer = Layers.Enum.UI_2D;
    const fieldTransform = field.addComponent(UITransform);
    fieldTransform.setContentSize(width - 20, 36);
    fieldTransform.setAnchorPoint(0, 0.5);
    field.setPosition(-(width - 20) / 2, 0, 0);
    const label = field.addComponent(Label);
    label.fontSize = 14;
    label.lineHeight = 20;
    label.color = new Color(56, 76, 62, 255);
    label.horizontalAlign = HorizontalTextAlignment.LEFT;
    label.verticalAlign = VerticalTextAlignment.CENTER;
    label.enableWrapText = false;
    label.overflow = Label.Overflow.CLAMP;
    const hint = new Node('Placeholder');
    editNode.addChild(hint);
    hint.layer = Layers.Enum.UI_2D;
    const hintTransform = hint.addComponent(UITransform);
    hintTransform.setContentSize(width - 20, 36);
    hintTransform.setAnchorPoint(0, 0.5);
    hint.setPosition(-(width - 20) / 2, 0, 0);
    const hintLabel = hint.addComponent(Label);
    hintLabel.fontSize = 13;
    hintLabel.lineHeight = 20;
    hintLabel.color = new Color(125, 137, 118, 255);
    hintLabel.horizontalAlign = HorizontalTextAlignment.LEFT;
    hintLabel.verticalAlign = VerticalTextAlignment.CENTER;
    hintLabel.enableWrapText = false;
    hintLabel.overflow = Label.Overflow.CLAMP;
    const edit = editNode.addComponent(EditBox);
    edit.textLabel = label;
    edit.placeholderLabel = hintLabel;
    edit.placeholder = placeholder;
    edit.maxLength = maxLength;
    edit.inputMode = EditBox.InputMode.SINGLE_LINE;
    edit.inputFlag = password
      ? EditBox.InputFlag.PASSWORD
      : EditBox.InputFlag.DEFAULT;
    edit.returnType = returnType;
    edit.string = value;
    editNode.on(EditBox.EventType.TEXT_CHANGED, (box: EditBox) =>
      change(box.string),
    );
    editNode.on(EditBox.EventType.EDITING_DID_BEGAN, () =>
      this.onEditFocus(true),
    );
    editNode.on(EditBox.EventType.EDITING_DID_ENDED, (box: EditBox) => {
      // Sync committed IME text (e.g. iOS Pinyin) when editing finishes.
      change(box.string);
      this.onEditFocus(false);
    });
    editNode.on(EditBox.EventType.EDITING_RETURN, (box: EditBox) => {
      change(box.string);
      onReturn?.();
    });
    bg.addChild(editNode);
    editNode.active = true;
    this.activeEditBoxes.push(edit);
    return edit;
  }
  tick(): void {
    const size = view.getVisibleSize();
    if (
      size.width !== this.width ||
      size.height !== this.height ||
      this.lastZone !== this.world.zone
    )
      this.dirty = true;
    if (this.dirty) this.render();
    if (this.statusLabel) this.statusLabel.string = this.repository.status;
    if (this.activityLabel)
      this.activityLabel.string =
        Date.now() < this.messageUntil ? this.message : this.world.activity;
    if (this.workLabel) {
      const start = this.repository.state.workStart;
      const elapsed =
        start === null ? 0 : Math.max(0, this.repository.now() - start);
      const cycles = Math.floor(
        Math.min(elapsed, RULES.offlineCapMs) / RULES.cycleMs,
      );
      this.workLabel.string =
        start === null
          ? '每 45 秒制作一轮面包'
          : cycles > 0
            ? `可领取 ${cycles * RULES.breadPerCycle} 个面包`
            : `制作中，约 ${Math.ceil((RULES.cycleMs - elapsed) / 1000)} 秒`;
    }
  }
  private render(): void {
    this.dirty = false;
    this.lastZone = this.world.zone;
    const size = view.getVisibleSize();
    this.width = size.width;
    this.height = size.height;
    this.root.getComponent(UITransform)!.setContentSize(size);
    this.camera.orthoHeight = size.height / 2;
    this.blurAll();
    this.activeEditBoxes = [];
    this.nativeFieldSpecs = [];
    this.nativeHandlers.clear();
    this.panelRoot = null;
    this.panelShiftY = 0;
    this.editingCount = 0;
    this.currentParent = this.pageNode;
    for (const child of [...this.pageNode.children]) {
      child.active = false;
      child.destroy();
    }
    this.regions = [];
    this.workLabel = null;
    const w = this.width;
    const h = this.height;
    // The engine safe area covers App cutouts; WeChat adds its capsule inset.
    const safe = view.getVisibleSize();
    const area = sys.getSafeAreaRect(false);
    const top = Math.max(
      16,
      h - area.y - area.height + 8,
      wechatTopInset(safe.height) + 8,
    );
    const footer = h - Math.max(16, area.y + 8) - 106;
    const s = this.repository.state;
    if (this.world.zone === 'yard') {
      const dusk = this.world.runtime.effectivePlaced().includes('light_dusk');
      this.drawSkyBackdrop(w, h, dusk);
    }
    this.box(12, top, w - 24, 94, true);
    this.text(
      s.name + (this.world.zone === 'inside' ? '的温暖小屋' : '的面包庭院'),
      24,
      top + 6,
      w - (this.world.zone === 'inside' ? 175 : 105),
      17,
    );
    if (this.world.zone === 'inside')
      this.button(
        this.world.eyeLevel ? '俯视' : '平视',
        w - 138,
        top + 7,
        55,
        () => {
          this.world.toggleView();
          this.invalidate();
        },
      );
    this.button('复位', w - 75, top + 7, 51, () => {
      this.world.home();
      this.invalidate();
    });
    this.text(
      `金币 ${s.coins}   面包 ${s.bread}   Lv.${s.level}`,
      24,
      top + 33,
      w - 48,
    );
    this.statusLabel = this.text(
      this.repository.status,
      24,
      top + 62,
      w - 48,
      12,
    );
    this.activityLabel = this.text(
      this.world.activity,
      22,
      footer - 34,
      w - 44,
      12,
    );
    const quick = [
      ['经营', 'work'],
      [this.world.zone === 'inside' ? '去庭院' : '进屋', 'portal'],
      ['账号', 'account'],
      ['改名', 'rename'],
    ];
    const quickWidth = (w - 42) / 4;
    quick.forEach(([name, target], i) =>
      this.button(
        name,
        12 + i * (quickWidth + 6),
        top + 100,
        quickWidth,
        () => {
          if (target === 'portal') {
            this.open('');
            this.world.runtime.brain.portal();
          } else this.open(target);
        },
        false,
        this.panel === target,
      ),
    );
    this.gardenDock(footer);
    if (!this.panel) {
      if (this.useNativeInlineInput()) {
        native.bridge.sendToNative('inlineInput:clear', '');
      }
      return;
    }
    const isInputPanel = this.panel === 'account' || this.panel === 'rename';
    const isWechatAccount =
      this.panel === 'account' && this.repository.platform.kind === 'wechat';
    const maxPh = Math.max(180, footer - top - 160);
    const ph =
      this.panel === 'rename'
        ? Math.min(186, maxPh)
        : this.panel === 'account'
          ? Math.min(isWechatAccount ? 196 : 332, maxPh)
          : Math.min(this.panel === 'decor' ? 350 : 275, footer - top - 190);
    // Anchor input panels near the top so the soft keyboard doesn't cover them.
    const y = isInputPanel ? top + 148 : footer - 44 - ph;
    const panelRoot = new Node('PanelRoot');
    panelRoot.layer = Layers.Enum.UI_2D;
    this.pageNode.addChild(panelRoot);
    this.panelRoot = panelRoot;
    this.currentParent = panelRoot;
    this.box(12, y, w - 24, ph, true);
    const titles: Record<string, string> = {
      care: '陪伴小店长',
      work: '面包小店',
      decor: '装扮家园 · 实景预览',
      account: '账号与云存档',
      diary: '成长日记',
      rename: '伙伴的名字',
    };
    this.text(titles[this.panel], 24, y + 10, w - 120, 16);
    this.button('关闭', w - 80, y + 6, 56, () => this.open(''));
    const row = y + 52;
    const locked = !this.repository.canChange;
    if (this.panel === 'care') {
      const kinds: CareKind[] = [
        'jump',
        'sit',
        'feed',
        'bath',
        'drink',
        'play',
      ];
      const width = (w - 64) / 3;
      const height = Math.min(84, Math.floor((ph - 100) / 2));
      kinds.forEach((kind, index) =>
        this.button(
          careNames[index],
          24 + (index % 3) * (width + 8),
          row + Math.floor(index / 3) * (height + 8),
          width,
          () => this.run(() => this.care(kind)),
          locked,
          false,
          height,
        ),
      );
      this.text(
        '完成动作后继续散步或工作',
        24,
        row + height * 2 + 12,
        w - 48,
        12,
      ).horizontalAlign = HorizontalTextAlignment.CENTER;
    } else if (this.panel === 'work') {
      this.workLabel = this.text('', 24, row, w - 48);
      this.button(
        s.workStart === null ? '开始生产' : '领取面包',
        24,
        row + 35,
        w - 48,
        () =>
          this.run(() =>
            this.command(
              s.workStart === null ? 'production.start' : 'production.collect',
            ),
          ),
        locked,
      );
      const order = CATALOG.orders[s.ordersDone % CATALOG.orders.length];
      this.text(
        `${order.name}：${order.qty} 面包 → ${order.reward} 金币`,
        24,
        row + 93,
        w - 48,
        13,
      );
      this.button(
        '交付订单',
        24,
        row + 125,
        w - 48,
        () =>
          this.run(() =>
            this.command('order.deliver', { orderId: 'order-' + s.ordersDone }),
          ),
        locked || s.bread < order.qty,
      );
    } else if (this.panel === 'decor') {
      const categories = [
        ['家具', 'props'],
        ['房屋', 'house'],
        ['庭院', 'yard'],
        ['室内', 'inside'],
        ['宠物', 'pet'],
      ];
      categories.forEach(([name, id], index) =>
        this.button(
          name,
          24 + index * ((w - 64) / 5 + 4),
          row,
          (w - 64) / 5,
          () => {
            this.category = id;
            this.page = 0;
            this.selected = null;
            this.world.preview(null);
            this.invalidate();
          },
          false,
          this.category === id,
        ),
      );
      const goods = CATALOG.goods.filter((g) => g.category === this.category);
      const count = Math.max(1, Math.min(3, Math.floor((ph - 196) / 44)));
      const pages = Math.ceil(goods.length / count);
      this.page = Math.min(this.page, pages - 1);
      goods
        .slice(this.page * count, this.page * count + count)
        .forEach((good, index) =>
          this.button(
            good.name +
              ' · ' +
              (s.placed.includes(good.id)
                ? '已装备'
                : s.owned.includes(good.id)
                  ? '已拥有'
                  : good.price + '币'),
            24,
            row + 46 + index * 44,
            w - 48,
            () => {
              this.selected = good;
              this.world.preview(good.id);
              this.invalidate();
            },
            false,
            good.id === this.selected?.id,
          ),
        );
      this.button(
        '上一页',
        24,
        y + ph - 92,
        82,
        () => {
          this.page--;
          this.invalidate();
        },
        this.page === 0,
      );
      this.text(`${this.page + 1}/${pages}`, w / 2 - 16, y + ph - 85, 50, 12);
      this.button(
        '下一页',
        w - 106,
        y + ph - 92,
        82,
        () => {
          this.page++;
          this.invalidate();
        },
        this.page >= pages - 1,
      );
      const good = this.selected;
      const owned = !!good && s.owned.includes(good.id);
      const equipped = !!good && s.placed.includes(good.id);
      this.button(
        !good
          ? '选择物品后查看场景'
          : equipped
            ? '恢复默认'
            : owned
              ? '装备'
              : `购买并装备 ${good.price}币`,
        24,
        y + ph - 46,
        w - 48,
        () => {
          if (!good) return;
          this.run(async () => {
            await this.command('decor.apply', {
              itemId: good.id,
              equip: !equipped,
            });
            this.selected = null;
            this.world.preview(null);
            this.invalidate();
          });
        },
        !good || locked || (!owned && s.coins < good.price),
      );
    } else if (this.panel === 'account') {
      this.text(
        this.repository.user?.username
          ? `当前账号：${this.repository.user.username}`
          : '本地试玩与云端进度独立',
        24,
        row,
        w - 48,
        13,
      );
      if (this.repository.platform.kind !== 'wechat') {
        let passwordBox: EditBox | null = null;
        this.input(
          'account.username',
          this.username,
          '原账号 / 新账号（3–24 位）',
          24,
          row + 28,
          w - 48,
          (value) => {
            this.username = value;
          },
          {
            maxLength: 24,
            returnType: EditBox.KeyboardReturnType.NEXT,
            nextId: 'account.password',
            onReturn: () => passwordBox?.focus(),
          },
        );
        passwordBox = this.input(
          'account.password',
          this.password,
          '密码（至少 10 位）',
          24,
          row + 76,
          w - 48,
          (value) => {
            this.password = value;
          },
          {
            password: true,
            maxLength: 128,
            returnType: EditBox.KeyboardReturnType.DONE,
            onReturn: () => this.blurAll(),
          },
        );
        this.button(
          '登录原账号',
          24,
          row + 126,
          (w - 56) / 2,
          () => this.authenticate(false),
          this.repository.busy,
        );
        this.button(
          '注册新账号',
          w / 2 + 4,
          row + 126,
          (w - 56) / 2,
          () => this.authenticate(true),
          this.repository.busy || this.repository.waiting,
        );
        this.button(
          '恢复连接 / 确认操作',
          24,
          row + 174,
          w - 48,
          () => {
            this.blurAll();
            this.run(() => this.repository.resume());
          },
          this.repository.busy,
        );
        this.button(
          '退出云端，返回本地试玩',
          24,
          row + 222,
          w - 48,
          () => {
            this.blurAll();
            this.run(() => this.repository.logout());
          },
          !this.repository.cloud ||
            this.repository.busy ||
            this.repository.waiting,
        );
      } else {
        this.button(
          '微信登录 / 恢复同一微信账号',
          24,
          row + 34,
          w - 48,
          () => this.authenticate(false),
          this.repository.busy,
        );
        this.button(
          '退出云端，返回本地试玩',
          24,
          row + 82,
          w - 48,
          () => this.run(() => this.repository.logout()),
          !this.repository.cloud ||
            this.repository.busy ||
            this.repository.waiting,
        );
      }
    } else if (this.panel === 'rename') {
      const submitRename = () => {
        this.blurAll();
        const nextName = this.name.trim();
        if (!nextName) {
          this.toast('请输入 1–8 个字的名字');
          return;
        }
        this.run(async () => {
          await this.command('pet.rename', { name: nextName });
          this.name = '';
          this.open('');
        });
      };
      this.text(`当前名字：${s.name}`, 24, row, w - 48, 13);
      this.input(
        'rename.name',
        this.name,
        '输入新名字（1–8 个字）',
        24,
        row + 28,
        w - 48,
        (value) => {
          this.name = value;
        },
        {
          maxLength: 8,
          returnType: EditBox.KeyboardReturnType.DONE,
          onReturn: submitRename,
        },
      );
      this.button('保存名字', 24, row + 80, w - 48, submitRename, locked);
    } else if (this.panel === 'diary') {
      const count = Math.max(1, Math.floor((ph - 112) / 48));
      const pages = Math.max(1, Math.ceil(s.diary.length / count));
      s.diary
        .slice(this.page * count, this.page * count + count)
        .forEach((note, index) => {
          this.text(note.title, 24, row + index * 48, w - 48, 14);
          this.text(note.text, 24, row + index * 48 + 23, w - 48, 12);
        });
      this.button(
        '上一页',
        24,
        y + ph - 46,
        90,
        () => {
          this.page--;
          this.invalidate();
        },
        this.page === 0,
      );
      this.button(
        '下一页',
        w - 114,
        y + ph - 46,
        90,
        () => {
          this.page++;
          this.invalidate();
        },
        this.page >= pages - 1,
      );
    }
    this.currentParent = this.pageNode;
    if (this.useNativeInlineInput()) {
      if (this.nativeFieldSpecs.length > 0) {
        native.bridge.sendToNative(
          'inlineInput:sync',
          JSON.stringify({
            designW: this.width,
            designH: this.height,
            fields: this.nativeFieldSpecs,
          }),
        );
      } else {
        native.bridge.sendToNative('inlineInput:clear', '');
      }
    }
  }
  private authenticate(register: boolean): void {
    this.blurAll();
    this.run(async () => {
      try {
        await this.repository.connect(this.username, this.password, register);
      } finally {
        this.password = '';
        this.invalidate();
      }
    });
  }
  dispose(): void {
    this.blurAll();
    if (this.useNativeInlineInput()) {
      native.bridge.sendToNative('inlineInput:clear', '');
    }
    for (const frame of this.skyFrames.values()) frame.destroy();
    for (const texture of this.skyTextures.values()) texture.destroy();
    this.skyFrames.clear();
    this.skyTextures.clear();
    this.root.destroy();
  }
}
