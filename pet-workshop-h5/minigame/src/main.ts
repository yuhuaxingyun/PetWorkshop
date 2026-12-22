import { createPlatform } from './platform.js';
import { GameStore, CATALOG, RULES } from './store.js';
import { CanvasHUD } from './hud.js';
import config = require('./config.js');
import type { CatalogItem } from './types';

type PanelKind = '' | 'care' | 'work' | 'decor' | 'account' | 'diary';

const scope = GameGlobal;
const host = createPlatform(wx, scope);
const store = new GameStore(wx, config);
let panel: PanelKind = '';
let page = 0;
let category = 'props';
let selected: CatalogItem | null = null;
let message = '';
let messageUntil = 0;
let hud: CanvasHUD | undefined;

function notify(text: string): void {
  message = text;
  messageUntil = Date.now() + 4000;
  if (hud) hud.invalidate();
}

function run(task: () => unknown): void {
  Promise.resolve()
    .then(task)
    .catch((error: Error) => notify(error.message));
}

function sync(): void {
  if (scope.PetWorld)
    scope.PetWorld.sync({
      ...store.state,
      working: store.state.workStart !== null,
      catalog: CATALOG.goods,
    });
  if (hud) hud.invalidate();
}

function closePanel(): void {
  panel = '';
  selected = null;
  if (scope.PetWorld) scope.PetWorld.preview(null);
}

function openPanel(next: Exclude<PanelKind, ''>): void {
  closePanel();
  panel = next;
  page = 0;
}

async function interact(kind: string): Promise<void> {
  await store.command('pet.interact', { kind });
  scope.PetWorld!.act(kind === 'feed' ? 'eat' : kind);
}

async function command(
  type: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const result = await store.command(type, payload);
  const effects = result?.effects || {};
  notify(
    effects.bread
      ? `获得 ${effects.bread} 个面包`
      : effects.coins
        ? `金币 ${effects.coins > 0 ? '+' : ''}${effects.coins}`
        : '已保存',
  );
}

function preview(item: CatalogItem): void {
  selected = item;
  const zone =
    item.category === 'inside'
      ? 'inside'
      : ['house', 'yard'].includes(item.category)
        ? 'yard'
        : null;
  if (zone && scope.PetWorld!.getZone() !== zone) {
    scope.PetWorld!.portal();
    notify('宠物正在前往预览区域');
  }
  scope.PetWorld!.preview(item.id);
}

async function rename(): Promise<void> {
  closePanel();
  const name = await new Promise<string>((resolve, reject) => {
    const finish = (res: { value: string }): void => {
      cleanup();
      resolve(res.value);
    };
    const cancel = (): void => {
      cleanup();
      reject(new Error('已取消改名'));
    };
    const cleanup = (): void => {
      wx.offKeyboardConfirm(finish);
      wx.offKeyboardComplete(cancel);
      wx.hideKeyboard({});
    };
    wx.onKeyboardConfirm(finish);
    wx.onKeyboardComplete(cancel);
    wx.showKeyboard({
      defaultValue: store.state.name,
      maxLength: 8,
      multiple: false,
      confirmHold: false,
      confirmType: 'done',
      fail: () => {
        cleanup();
        reject(new Error('键盘未能打开'));
      },
    });
  });
  await command('pet.rename', { name });
}

function render(ui: CanvasHUD, w: number, h: number): void {
  const safe = host.info.safeArea || { top: 0, bottom: h };
  const menu = wx.getMenuButtonBoundingClientRect
    ? wx.getMenuButtonBoundingClientRect()
    : null;
  const top = Math.max(safe.top || 0, menu?.bottom || 0) + 10;
  const bottom = Math.max(10, h - (safe.bottom || h) + 8);
  const foot = h - bottom - 100;
  const s = store.state;
  const locked =
    store.busy || !!store.pending || (store.cloud && store.mode !== 'cloud');
  ui.box(12, top, w - 24, 92);
  ui.block(12, top, w - 24, 92);
  ui.text(
    host.labels['#scene-label'] || '麦麦的面包庭院',
    24,
    top + 20,
    17,
    '#384c3e',
    w - 110,
  );
  ui.button('复位', w - 72, top + 7, 48, 30, () => scope.PetWorld!.home());
  ui.text(
    `金币 ${s.coins}     面包 ${s.bread}     Lv.${s.level}`,
    24,
    top + 47,
    14,
  );
  ui.text(
    store.status(),
    24,
    top + 73,
    12,
    locked ? '#9a6650' : '#64765c',
    w - 48,
  );
  ui.box(18, foot - 35, w - 36, 28, 'rgba(255,253,244,0.82)');
  ui.text(
    Date.now() < messageUntil
      ? message
      : host.labels['#pet-activity'] || '点击空地移动 · 拖动旋转 · 双指缩放',
    28,
    foot - 21,
    12,
    '#4b6148',
    w - 58,
  );
  const gap = 8;
  const cell = (w - 24 - gap * 3) / 4;
  const nav: Array<[string, () => void]> = [
    ['互动', () => openPanel('care')],
    ['经营', () => openPanel('work')],
    ['装扮', () => openPanel('decor')],
    [
      host.labels['#house-toggle-label'] || '进屋',
      () => {
        closePanel();
        scope.PetWorld!.portal();
      },
    ],
    ['云存档', () => openPanel('account')],
    ['日记', () => openPanel('diary')],
    ['改名', () => run(rename)],
    ['升级', () => run(() => command('shop.upgrade', {}))],
  ];
  nav.forEach(([label, fn], i) =>
    ui.button(
      label,
      12 + (i % 4) * (cell + gap),
      foot + Math.floor(i / 4) * 50,
      cell,
      44,
      fn,
      i === 7 && locked,
    ),
  );
  if (!panel) return;
  const panelHeight = Math.min(panel === 'decor' ? 340 : 270, foot - top - 146);
  const y = foot - 44 - panelHeight;
  ui.box(12, y, w - 24, panelHeight);
  ui.block(12, y, w - 24, panelHeight);
  const titles: Record<Exclude<PanelKind, ''>, string> = {
    care: '陪伴小店长',
    work: '面包小店',
    decor: '装扮家园 · 实景预览',
    account: '账号与云存档',
    diary: '成长日记',
  };
  ui.text(titles[panel], 24, y + 24, 16);
  ui.button('关闭', w - 76, y + 8, 52, 32, closePanel);
  const row = y + 53;
  if (panel === 'care') {
    const actions: Array<[string, string]> = [
      ['跳跃', 'jump'],
      ['坐下', 'sit'],
      ['吃饭', 'feed'],
      ['洗澡', 'bath'],
      ['饮水', 'drink'],
      ['玩耍', 'play'],
    ];
    const width = (w - 64) / 3;
    actions.forEach(([name, kind], i) =>
      ui.button(
        name,
        24 + (i % 3) * (width + 8),
        row + Math.floor(i / 3) * 52,
        width,
        44,
        () => run(() => interact(kind)),
        locked,
      ),
    );
    ui.text('完成动作后继续散步或工作', 24, row + 123, 12);
  } else if (panel === 'work') {
    const elapsed =
      s.workStart === null ? 0 : Math.max(0, store.now() - s.workStart);
    const cycles = Math.floor(
      Math.min(elapsed, RULES.offlineCapMs) / RULES.cycleMs,
    );
    ui.text(
      s.workStart === null
        ? '开工后每 45 秒生产一轮面包'
        : cycles
          ? `可领取 ${cycles * RULES.breadPerCycle} 个面包`
          : `制作中 · 约 ${Math.ceil((RULES.cycleMs - elapsed) / 1000)} 秒`,
      24,
      row + 12,
      14,
    );
    ui.button(
      s.workStart === null ? '开始生产' : '领取面包',
      24,
      row + 36,
      w - 48,
      44,
      () =>
        run(() =>
          command(
            s.workStart === null ? 'production.start' : 'production.collect',
            {},
          ),
        ),
      locked || (s.workStart !== null && !cycles),
    );
    const order = CATALOG.orders[s.ordersDone % CATALOG.orders.length];
    ui.text(
      `${order.name}：${order.qty} 面包 → ${order.reward} 金币`,
      24,
      row + 105,
      13,
    );
    ui.button(
      '交付订单',
      24,
      row + 125,
      w - 48,
      44,
      () =>
        run(() =>
          command('order.deliver', { orderId: 'order-' + s.ordersDone }),
        ),
      locked || s.bread < order.qty,
    );
  } else if (panel === 'decor') {
    const categories: Array<[string, string]> = [
      ['家具', 'props'],
      ['房屋', 'house'],
      ['庭院', 'yard'],
      ['室内', 'inside'],
      ['宠物', 'pet'],
    ];
    const width = (w - 64) / 5;
    categories.forEach(([name, id], i) =>
      ui.button(
        name,
        24 + i * (width + 4),
        row,
        width,
        32,
        () => {
          category = id;
          page = 0;
          selected = null;
          scope.PetWorld!.preview(null);
        },
        false,
        category === id,
      ),
    );
    const goods = CATALOG.goods.filter((g) => g.category === category);
    const count = Math.max(
      1,
      Math.min(3, Math.floor((panelHeight - 177) / 40)),
    );
    const pages = Math.ceil(goods.length / count);
    page = Math.min(page, pages - 1);
    goods.slice(page * count, page * count + count).forEach((g, i) => {
      const owned = s.owned.includes(g.id);
      const equipped = s.placed.includes(g.id);
      ui.button(
        `${g.name} · ${equipped ? '已装备' : owned ? '已拥有' : g.price + '币'}`,
        24,
        row + 40 + i * 40,
        w - 48,
        35,
        () => preview(g),
        false,
        selected?.id === g.id,
      );
    });
    const controls = y + panelHeight - 80;
    ui.button(
      '上一页',
      24,
      controls,
      74,
      32,
      () => {
        page--;
      },
      page === 0,
    );
    ui.text(`${page + 1}/${pages}`, 112, controls + 16, 12);
    ui.button(
      '下一页',
      w - 98,
      controls,
      74,
      32,
      () => {
        page++;
      },
      page >= pages - 1,
    );
    const equipped = !!(selected && s.placed.includes(selected.id));
    const owned = !!(selected && s.owned.includes(selected.id));
    ui.button(
      selected
        ? equipped
          ? '恢复默认'
          : owned
            ? '装备'
            : `购买并装备 ${selected.price}币`
        : '选择物品后可在场景预览',
      24,
      y + panelHeight - 41,
      w - 48,
      32,
      () => {
        const item = selected!;
        wx.showModal({
          title: equipped ? '恢复默认' : owned ? '装备装扮' : '购买装扮',
          content: `${item.name}${owned ? '' : ' · 消耗 ' + item.price + ' 金币'}`,
          success: (res) => {
            if (!res.confirm) return;
            run(async () => {
              await command('decor.apply', {
                itemId: item.id,
                equip: !equipped,
              });
              scope.PetWorld!.preview(null);
              selected = null;
            });
          },
        });
      },
      !selected || locked || (!owned && s.coins < selected.price),
    );
  } else if (panel === 'account') {
    ui.text(
      store.cloud ? '微信账号 · 云端进度' : '当前为微信本地试玩',
      24,
      row + 8,
      14,
    );
    ui.text('试玩与云端独立，不上传本地金币', 24, row + 33, 12);
    ui.button(
      store.cloud ? '重新连接 / 确认待处理操作' : '微信登录并读取云存档',
      24,
      row + 53,
      w - 48,
      44,
      () => run(() => (store.cloud ? store.reconnect() : store.login())),
      store.busy,
    );
    ui.button(
      '退出云端，返回本地试玩',
      24,
      row + 111,
      w - 48,
      44,
      () => run(() => store.logout()),
      !store.cloud || store.busy || !!store.pending,
    );
  } else if (panel === 'diary') {
    const perPage = Math.max(1, Math.floor((panelHeight - 100) / 47));
    const pages = Math.max(1, Math.ceil(s.diary.length / perPage));
    s.diary
      .slice(page * perPage, page * perPage + perPage)
      .forEach((note, i) => {
        ui.text(note.title, 24, row + i * 47 + 4, 14, '#384c3e', w - 48);
        ui.text(note.text, 24, row + i * 47 + 24, 12, '#78816d', w - 48);
      });
    ui.button(
      '上一页',
      24,
      y + panelHeight - 39,
      80,
      30,
      () => {
        page--;
      },
      page === 0,
    );
    ui.text(`${page + 1}/${pages}`, w / 2 - 14, y + panelHeight - 24, 12);
    ui.button(
      '下一页',
      w - 104,
      y + panelHeight - 39,
      80,
      30,
      () => {
        page++;
      },
      page >= pages - 1,
    );
  }
}

hud = new CanvasHUD(wx, host, render);
host.afterRender = (gl, now) => hud!.draw(gl, now);
host.onPetTap = () => {
  openPanel('care');
  hud!.invalidate();
};
scope.showWorldToast = notify;
scope.performPetCare = (kind) => run(() => interact(kind));
scope.getPetWorldSnapshot = () => ({
  ...store.state,
  working: store.state.workStart !== null,
  catalog: CATALOG.goods,
});
scope.onPetZoneChange = () => hud!.invalidate();
store.subscribe(sync);
host.onVisibility((visible) => {
  if (visible) {
    hud!.invalidate();
    if (store.cloud) run(() => store.refresh());
  }
});
require('../shared/courtyard3d.js');
sync();
if (store.cloud) run(() => store.refresh());
