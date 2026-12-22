'use strict';
const $ = <T extends HTMLElement = any>(s: string): T =>
  document.querySelector(s) as T;
const $$ = <T extends HTMLElement = any>(s: string): NodeListOf<T> =>
  document.querySelectorAll(s) as NodeListOf<T>;

const KEY = 'little-paw-days-v1',
  CYCLE = 45000,
  CAP = 8 * 60 * 60 * 1000;

const GOODS: CatalogItem[] = [
  {
    id: 'plant',
    name: '窗边的小绿植',
    emoji: '🪴',
    price: 70,
    desc: '给小屋添一点绿，也添一点好心情。',
  },
  {
    id: 'rug',
    name: '云朵软软垫',
    emoji: '☁️',
    price: 110,
    desc: '忙完一天，躺在云朵上发一会儿呆。',
  },
  {
    id: 'lamp',
    name: '晚安蘑菇灯',
    emoji: '🍄',
    price: 150,
    desc: '留一盏暖灯，等小店长回家。',
  },
  {
    id: 'flowers',
    name: '一束小雏菊',
    emoji: '🌼',
    price: 90,
    desc: '普通的一天，也值得一束小花。',
  },
  {
    id: 'books',
    name: '睡前故事集',
    emoji: '📚',
    price: 130,
    desc: '听说读完，就能梦见面包星球。',
  },
  {
    id: 'sofa',
    name: '小店长的沙发',
    emoji: '🛋️',
    price: 220,
    desc: '只有一个规定：可以在这里偷懒。',
  },
];
GOODS.forEach((g) => {
  g.category = 'props';
  g.slot = 'prop_' + g.id;
});
GOODS.push(
  {
    id: 'window_sage',
    name: '鼠尾草窗框',
    emoji: '🪟',
    price: 65,
    category: 'house',
    slot: 'window',
    desc: '更换外窗与窗格配色。',
  },
  {
    id: 'tree_autumn',
    name: '秋日果树',
    emoji: '🍁',
    price: 110,
    category: 'yard',
    slot: 'trees',
    desc: '让庭院果树换上秋日颜色。',
  },
  {
    id: 'pond_lotus',
    name: '青荷池塘',
    emoji: '🪷',
    price: 90,
    category: 'yard',
    slot: 'pond',
    desc: '更换池水与荷花配色。',
  },
  {
    id: 'path_cream',
    name: '奶油石子路',
    emoji: '🪨',
    price: 60,
    category: 'yard',
    slot: 'path',
    desc: '将院子里的踏步石换成浅色。',
  },
  {
    id: 'coat_gray',
    name: '银灰毛色',
    emoji: '🐈',
    price: 80,
    category: 'pet',
    slot: 'coat',
    desc: '体验银灰色毛发，不影响能力。',
  },
  {
    id: 'roof_blue',
    name: '雾蓝瓦片',
    emoji: '🏠',
    price: 120,
    category: 'house',
    slot: 'roof',
    desc: '更换屋顶瓦片配色。',
  },
  {
    id: 'house_pink',
    name: '奶油粉外墙',
    emoji: '🏡',
    price: 130,
    category: 'house',
    slot: 'walls',
    desc: '为房屋换上温暖外墙。',
  },
  {
    id: 'door_blue',
    name: '湖蓝木门',
    emoji: '🚪',
    price: 70,
    category: 'house',
    slot: 'door',
    desc: '门与窗格使用湖蓝配色。',
  },
  {
    id: 'awning_coral',
    name: '珊瑚遮阳棚',
    emoji: '⛱️',
    price: 90,
    category: 'house',
    slot: 'awning',
    desc: '换一顶柔和的条纹棚。',
  },
  {
    id: 'ground_sage',
    name: '鼠尾草庭院',
    emoji: '🌱',
    price: 140,
    category: 'yard',
    slot: 'ground',
    desc: '庭院草地和土台配色。',
  },
  {
    id: 'fence_white',
    name: '象牙白围栏',
    emoji: '🪵',
    price: 85,
    category: 'yard',
    slot: 'fence',
    desc: '更换围栏与横梁配色。',
  },
  {
    id: 'bench_walnut',
    name: '胡桃木工作台',
    emoji: '🪑',
    price: 110,
    category: 'yard',
    slot: 'bench',
    desc: '庭院与室内工作台统一换色。',
  },
  {
    id: 'light_dusk',
    name: '日落时分',
    emoji: '🌅',
    price: 100,
    category: 'yard',
    slot: 'light',
    desc: '把世界调成暖暖的傍晚。',
  },
  {
    id: 'wall_mint',
    name: '薄荷室内墙',
    emoji: '🎨',
    price: 100,
    category: 'inside',
    slot: 'inside_wall',
    desc: '进屋后可见的墙面颜色。',
  },
  {
    id: 'floor_oak',
    name: '橡木拼板',
    emoji: '🟫',
    price: 95,
    category: 'inside',
    slot: 'inside_floor',
    desc: '室内地板换成深橡木色。',
  },
  {
    id: 'sofa_rose',
    name: '玫瑰沙发套',
    emoji: '🛋️',
    price: 80,
    category: 'inside',
    slot: 'inside_sofa',
    desc: '给室内沙发换套软装。',
  },
  {
    id: 'bed_linen',
    name: '海盐床品',
    emoji: '🛏️',
    price: 80,
    category: 'inside',
    slot: 'inside_bed',
    desc: '宠物床垫和枕头的新配色。',
  },
  {
    id: 'outfit_berry',
    name: '莓果围裙',
    emoji: '👕',
    price: 65,
    category: 'pet',
    slot: 'outfit',
    desc: '宠物围裙与口袋即时换色。',
  },
  {
    id: 'hat_beret',
    name: '栗子贝雷帽',
    emoji: '🧢',
    price: 75,
    category: 'pet',
    slot: 'hat',
    desc: '把厨师帽换成一顶贝雷帽。',
  },
);

const ORDER_POOL: OrderItem[] = [
  { name: '松鼠阿栗', qty: 3, reward: 35 },
  { name: '刺猬小团', qty: 6, reward: 75 },
  { name: '兔子小白', qty: 9, reward: 120 },
];

let decorCategory = 'house',
  decorPreview: string | null = null;

interface CareInfo {
  name: string;
  emoji: string;
  line: string;
  love: number;
  mood: number;
}

const CARE_TEXT: Record<CareKind, CareInfo> = {
  jump: {
    name: '跳跃',
    emoji: '🐾',
    line: '小小起跳，今天的开心又多了一点。',
    love: 2,
    mood: 3,
  },
  sit: {
    name: '坐下',
    emoji: '🧸',
    line: '坐下来陪你发一会儿呆，也很好。',
    love: 1,
    mood: 2,
  },
  bath: {
    name: '洗澡',
    emoji: '🛁',
    line: '泡泡飘起来，洗得香香的再去玩。',
    love: 3,
    mood: 5,
  },
  drink: {
    name: '饮水',
    emoji: '💧',
    line: '咕噜咕噜，喝水也是重要的小事。',
    love: 2,
    mood: 3,
  },
};

function normalizeState(s: GameState): GameState {
  if (!s.careCounts) s.careCounts = { jump: 0, sit: 0, bath: 0, drink: 0 };
  if (s.bread === undefined) s.bread = 0;
  if (s.ordersDone === undefined) s.ordersDone = 0;
  return s;
}

function localDay(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function initial(): GameState {
  return {
    version: 1,
    name: '麦麦',
    bread: 0,
    ordersDone: 0,
    coins: 280,
    love: 35,
    mood: 80,
    level: 1,
    created: Date.now(),
    workStart: null,
    workRate: null,
    day: localDay(),
    feedCount: 0,
    playCount: 0,
    tasks: { feed: false, play: false, work: false },
    owned: [],
    placed: [],
    diary: [
      {
        id: 'welcome',
        title: '第一天当店长，请多多关照',
        text: '系好小围裙，擦亮柜台。这家小小的面包店，今天开始有了我们的故事。',
        emoji: '🍞',
        date: Date.now(),
      },
    ],
  };
}

function valid(s: any): s is GameState {
  return (
    s &&
    s.version === 1 &&
    (s.bread === undefined ||
      (Number.isInteger(s.bread) && s.bread >= 0 && s.bread <= 99999)) &&
    (s.ordersDone === undefined ||
      (Number.isInteger(s.ordersDone) &&
        s.ordersDone >= 0 &&
        s.ordersDone <= 1e6)) &&
    typeof s.name === 'string' &&
    s.name.trim().length > 0 &&
    s.name.length <= 8 &&
    Number.isSafeInteger(s.coins) &&
    s.coins >= 0 &&
    s.coins <= 1e9 &&
    Number.isInteger(s.level) &&
    s.level >= 1 &&
    s.level <= 10 &&
    ['love', 'mood'].every(
      (k) => Number.isInteger(s[k]) && s[k] >= 0 && s[k] <= 100,
    ) &&
    Number.isFinite(s.created) &&
    s.created > 0 &&
    typeof s.day === 'string' &&
    ['feedCount', 'playCount'].every(
      (k) => Number.isInteger(s[k]) && s[k] >= 0,
    ) &&
    s.tasks &&
    ['feed', 'play', 'work'].every((k) => typeof s.tasks[k] === 'boolean') &&
    Array.isArray(s.owned) &&
    s.owned.length <= GOODS.length &&
    s.owned.every((id: string) => GOODS.some((g) => g.id === id)) &&
    new Set(s.owned).size === s.owned.length &&
    Array.isArray(s.placed) &&
    s.placed.length <= GOODS.length &&
    s.placed.every((id: string) => s.owned.includes(id)) &&
    new Set(s.placed).size === s.placed.length &&
    new Set(s.placed.map((id: string) => GOODS.find((g) => g.id === id)?.slot))
      .size === s.placed.length &&
    Array.isArray(s.diary) &&
    s.diary.length <= 80 &&
    s.diary.every(
      (d: any) =>
        typeof d.id === 'string' &&
        typeof d.title === 'string' &&
        d.title.length < 100 &&
        typeof d.text === 'string' &&
        d.text.length < 1000 &&
        typeof d.emoji === 'string' &&
        d.emoji.length < 20 &&
        Number.isFinite(d.date),
    ) &&
    (s.workStart === null ||
      (Number.isFinite(s.workStart) && s.workStart > 0)) &&
    (s.workRate === null ||
      (Number.isInteger(s.workRate) &&
        s.workRate >= 0 &&
        s.workRate <= 1000)) &&
    (s.workStart === null) === (s.workRate === null)
  );
}

let state: GameState = initial(),
  storageOK = true,
  loadWarning = false;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const data = JSON.parse(raw);
    if (valid(data)) state = data;
    else loadWarning = true;
  }
} catch {
  storageOK = false;
  loadWarning = true;
}
normalizeState(state);

let view: ViewKind = 'shop',
  toastTimer: ReturnType<typeof setTimeout> | undefined,
  speechTimer: ReturnType<typeof setTimeout> | undefined,
  confirmAction: (() => unknown) | null = null,
  modalMode = 'rename',
  busy = false;

let save: () => void = function () {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOK = true;
  } catch {
    storageOK = false;
  }
  $('#save-status').textContent = storageOK
    ? '进度已自动保存在当前浏览器。清除数据或更换设备后不会自动同步。'
    : '浏览器存储不可用，当前进度仅在本页有效，请导出备份。';
};

let rollover: () => void = function () {
  if (state.day !== localDay()) {
    state.day = localDay();
    state.tasks = { feed: false, play: false, work: false };
    state.feedCount = 0;
    state.playCount = 0;
    state.careCounts = { jump: 0, sit: 0, bath: 0, drink: 0 };
    save();
  }
};

function toast(msg: string): void {
  $('#toast').textContent = msg;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3000);
}

function say(msg: string): void {
  $('#speech').textContent = msg;
  $('#speech').classList.remove('hidden');
  clearTimeout(speechTimer);
  speechTimer = setTimeout(() => $('#speech').classList.add('hidden'), 4200);
}

function animatePet(): void {
  const el = $('#pet-actor');
  el.classList.remove('pet-bounce');
  void el.getBoundingClientRect();
  el.classList.add('pet-bounce');
  setTimeout(() => el.classList.remove('pet-bounce'), 1300);
  const heart = document.createElement('span');
  heart.className = 'float-heart';
  heart.textContent = ['♡', '♥', '✿'][Math.floor(Math.random() * 3)];
  heart.style.cssText = `left:${42 + Math.random() * 10}%;top:48%;color:#c1846c`;
  $('#scene').append(heart);
  setTimeout(() => heart.remove(), 1700);
}

function addDiary(
  id: string,
  title: string,
  text: string,
  emoji: string,
): void {
  if (state.diary.some((d) => d.id === id)) return;
  state.diary.unshift({ id, title, text, emoji, date: Date.now() });
  state.diary = state.diary.slice(0, 80);
}

function rewardTask(id: TaskKey): void {
  if (!state.tasks[id]) {
    state.tasks[id] = true;
    state.coins += 15;
    toast('今日小目标完成，额外获得 15 金币 ✦');
  }
}

function render(): void {
  rollover();
  if (window.PetWorld)
    window.PetWorld.sync({
      name: state.name,
      working: state.workStart !== null,
      placed: state.placed,
      catalog: GOODS.map((g) => ({ id: g.id, slot: g.slot })),
    });
  $$('[data-name]').forEach((el) => (el.textContent = state.name));
  $('#coins').textContent = state.coins.toLocaleString();
  $('#cottage-sign').textContent =
    (state.name.length > 4 ? state.name.slice(0, 4) : state.name) + '面包屋';
  $('#store-title').textContent = state.name + '的面包店';
  $('#scene-label').textContent =
    state.name +
    (window.PetWorld?.getZone() === 'inside' ? '的温暖小屋' : '的面包庭院');
  $('#bread-count').textContent = state.bread + ' 个面包';
  $('#level').textContent = String(state.level);
  $('#love-text').textContent = state.love + ' / 100';
  $('#love-bar').style.width = state.love + '%';
  $('#mood-text').textContent = state.mood + ' / 100';
  $('#mood-bar').style.width = state.mood + '%';
  $('#days').textContent = String(
    Math.max(1, Math.floor((Date.now() - state.created) / 86400000) + 1),
  );
  $('#upgrade-cost').textContent =
    state.level >= 10
      ? '已达到满级 · 谢谢你的照顾'
      : `需要 ${upgradeCost()} 金币 · 收益提升`;
  $<HTMLButtonElement>('#upgrade').disabled = state.level >= 10;
  $('#last-diary').textContent =
    state.diary[0]?.title || '属于我们的故事，正在发生。';
  $('#mood-caption').textContent =
    state.love >= 70
      ? '比刚出炉的面包更喜欢的，是你。'
      : '今天的心情，是刚烤好的面包味。';
  $('#tasks').replaceChildren();
  (
    [
      ['feed', '给伙伴投喂一次'],
      ['play', '陪伙伴玩一会'],
      ['work', '领取一次营业收益'],
    ] as Array<[TaskKey, string]>
  ).forEach(([id, label]) => {
    const row = document.createElement('div');
    row.className = 'task' + (state.tasks[id] ? ' done' : '');
    row.innerHTML =
      '<span class="check">' +
      (state.tasks[id] ? '✓' : '') +
      '</span><span class="task-text"></span><span class="task-reward">' +
      (state.tasks[id] ? '已获得' : '✦ +15') +
      '</span>';
    row.querySelector('.task-text')!.textContent = label;
    $('#tasks').append(row);
  });
  $('#task-count').textContent =
    Object.values(state.tasks).filter(Boolean).length + ' / 3';
  renderBusiness();
  renderFurniture();
  if (view === 'diary') renderDiary();
  save();
}

function upgradeCost(): number {
  return 120 * state.level;
}

let income: () => IncomeResult = function () {
  if (state.workStart === null) return { cycles: 0, amount: 0, elapsed: 0 };
  const elapsed = Math.min(CAP, Math.max(0, Date.now() - state.workStart));
  const cycles = Math.floor(elapsed / CYCLE);
  return { cycles, amount: cycles * (state.workRate || 0), elapsed };
};

let renderBusiness: () => void = function () {
  const working = state.workStart !== null,
    { amount, elapsed } = income();
  const btn = $<HTMLButtonElement>('#business-btn');
  btn.disabled = false;
  btn.classList.toggle('is-working', working);
  $('#earnings').textContent = amount > 0 ? String(amount) : '';
  $('#pet-actor').classList.toggle('work-wiggle', working);
  const label = !working
    ? '开店营业'
    : amount > 0
      ? '领取收益'
      : Math.max(1, Math.ceil((CYCLE - (elapsed % CYCLE)) / 1000)) +
        's · 烘烤中';
  $('#business-label').textContent = label;
  btn.setAttribute('aria-label', label);
  $('#work-bar').style.width =
    (amount > 0 ? 100 : (elapsed / CYCLE) * 100) + '%';
  $('#status-pill').textContent = working ? '营业中' : '休息中';
};

let businessDetails: () => void = function () {
  if (state.workStart === null) {
    business();
    return;
  }
  const { amount, cycles } = income();
  openModal(
    '面包小店',
    amount > 0
      ? `已完成 ${cycles} 轮营业，可领取 ${amount} 金币和 ${cycles * 3} 个订单面包。领取后收工。`
      : '小店长正在制作面包。每 45 秒结算一轮，离线最多累计 8 小时。提前收工会放弃当前未完成的一轮。',
    () => {
      if (amount > 0) business();
      else {
        state.workStart = null;
        state.workRate = null;
        render();
        toast('已经收工，陪伙伴休息一会吧');
      }
    },
  );
  $('#modal-confirm').textContent = amount > 0 ? '领取并收工' : '提前收工';
};

let openOrders: () => void = function () {
  const order = ORDER_POOL[state.ordersDone % ORDER_POOL.length];
  openModal(
    order.name + '的面包订单',
    `需要 ${order.qty} 个面包，完成可得 ${order.reward} 金币。库存 ${state.bread} 个。通过营业可获得每轮 3 个面包，订单面包不包含在基础营业收入内。`,
    () => {
      if (state.bread < order.qty) {
        toast('面包还不够，先营业烤一轮吧');
        return false;
      }
      state.bread -= order.qty;
      state.coins = Math.min(1e9, state.coins + order.reward);
      state.ordersDone++;
      addDiary(
        'order-' + state.ordersDone,
        '一份面包，一位新朋友',
        `我们把 ${order.qty} 个面包交给了${order.name}，获得 ${order.reward} 金币的订单奖励。`,
        '📦',
      );
      render();
      toast('订单送达，获得 ' + order.reward + ' 金币');
    },
  );
  $('#modal-confirm').textContent = '交付订单';
};

let interact: (type: string) => unknown = function (type: string) {
  rollover();
  if (type in CARE_TEXT) {
    const careKey = type as CareKind;
    normalizeState(state);
    const a = CARE_TEXT[careKey];
    state.careCounts![careKey] = Math.min(
      100000,
      (state.careCounts![careKey] || 0) + 1,
    );
    if (state.careCounts![careKey] <= 5) {
      state.love = Math.min(100, state.love + a.love);
      state.mood = Math.min(100, state.mood + a.mood);
    }
    window.PetWorld?.act(careKey);
    animatePet();
    say(a.line);
    addDiary(
      localDay() + '-' + careKey,
      '今天也有好好' + a.name,
      a.line,
      a.emoji,
    );
    render();
    return;
  }
  if (window.PetWorld) window.PetWorld.act(type === 'feed' ? 'eat' : 'play');
  const feed = type === 'feed';
  const count: 'feedCount' | 'playCount' = feed ? 'feedCount' : 'playCount';
  state[count]++;
  if (state[count] <= 5) {
    state.love = Math.min(100, state.love + (feed ? 5 : 3));
    state.mood = Math.min(100, state.mood + (feed ? 8 : 5));
  }
  rewardTask(feed ? 'feed' : 'play');
  animatePet();
  say(
    feed
      ? [
          '唔，是我最喜欢的小饼干！',
          '补充能量，尾巴都开心起来了～',
          '吃饱了，想给你烤个面包。',
        ][Math.floor(Math.random() * 3)]
      : [
          '毛线球归我，你也归我～',
          '今天的快乐，已经超额完成！',
          '再玩一会，就一小会儿！',
        ][Math.floor(Math.random() * 3)],
  );
  addDiary(
    localDay() + '-' + type,
    feed ? '小店长的零食时间' : '今天的快乐，是毛线球形状',
    feed
      ? '刚拆开零食袋，小店长就竖起了耳朵。认真吃东西的样子，也太让人心软了。'
      : '面包可以晚一点再烤，但滚到脚边的毛线球，一定要现在就追。',
    feed ? '🥛' : '🧶',
  );
  render();
};

let business: () => unknown = function () {
  if (busy) return;
  busy = true;
  rollover();
  if (state.workStart === null) {
    state.workStart = Date.now();
    state.workRate = 20 + state.level * 10;
    say('开门啦！今天也会有好事发生。');
    toast('开始营业啦，45 秒后回来收获第一份收益');
  } else {
    const result = income();
    if (!result.amount) {
      busy = false;
      return;
    }
    state.coins = Math.min(1e9, state.coins + result.amount);
    state.bread = Math.min(99999, state.bread + result.cycles * 3);
    state.workStart = null;
    state.workRate = null;
    rewardTask('work');
    addDiary(
      'work-' + Date.now(),
      '面包卖光啦，快乐没有',
      `今天认真烤了 ${result.cycles} 轮面包，收获 ${result.amount} 枚金币。小店长说，下班后想和你一起发呆。`,
      '🥐',
    );
    say('辛苦啦，这份收获有你的一半！');
    toast(`营业结束，收获 ${result.amount} 金币 ✦`);
  }
  render();
  busy = false;
};

function clearPreview(): void {
  decorPreview = null;
  window.PetWorld?.preview(null);
  $('#decor-preview-note').textContent = '预览不扣金币，购买后自动保存';
}

function closeDecor(): void {
  clearPreview();
  $('#decor-drawer').hidden = true;
  document.body.classList.remove('decorating');
}

function openDecor(): void {
  $('#care-sheet').hidden = true;
  navigateBase('shop');
  view = 'shop';
  document.body.classList.remove('subpage');
  document.body.classList.add('decorating');
  $('#decor-drawer').hidden = false;
  $('#task-sheet').hidden = true;
  renderFurniture();
}

// Catalogue cards and the placed object share one 3D model and material source.
function createDecorationArtwork(item: CatalogItem): HTMLDivElement {
  const artwork = document.createElement('div');
  artwork.className = 'item-art';
  const photo = window.PetWorld?.thumbnail(item.id);

  if (!photo) {
    artwork.textContent = '3D 实物预览加载中';
    artwork.classList.add('preview-unavailable');
    return artwork;
  }

  const image = document.createElement('img');
  image.src = photo;
  image.alt = item.name + ' · 场景同款实物预览';
  image.width = 192;
  image.height = 150;
  artwork.append(image);
  return artwork;
}

function previewDecoration(item: CatalogItem): void {
  decorPreview = item.id;
  window.PetWorld?.preview(item.id);
  $('#decor-preview-note').textContent =
    '正在预览：' + item.name + ' · 关闭即还原';

  if (item.category === 'inside' && window.PetWorld?.getZone() !== 'inside') {
    toast('室内装扮进屋后可见，可先关闭装扮再进屋');
  }

  renderFurniture();
}

function createDecorationCard(item: CatalogItem): HTMLElement {
  const owned = state.owned.includes(item.id);
  const equipped = state.placed.includes(item.id);
  const card = document.createElement('article');
  card.className =
    'item-card' + (decorPreview === item.id ? ' previewing' : '');
  card.append(createDecorationArtwork(item));

  const heading = document.createElement('h3');
  heading.textContent = item.name;
  card.append(heading);

  const previewButton = document.createElement('button');
  previewButton.className = 'preview-btn';
  previewButton.textContent = '主场景预览';
  previewButton.onclick = () => previewDecoration(item);
  card.append(previewButton);

  const buyButton = document.createElement('button');
  buyButton.className = 'buy-btn ' + (owned ? 'outline' : 'primary');
  buyButton.textContent = owned
    ? equipped
      ? '已使用 · 还原'
      : '使用装扮'
    : `✦ ${item.price} · 购买使用`;
  buyButton.onclick = () => buy(item.id);
  card.append(buyButton);

  const area = document.createElement('span');
  area.className = 'decor-area';
  const areaLabels: Record<string, string> = {
    inside: '室内生效',
    house: '庭院生效',
    yard: '庭院生效',
    pet: '伙伴穿戴',
    props: '庭院 / 室内',
  };
  area.textContent = areaLabels[item.category || 'props'] || '';
  card.append(area);
  return card;
}

function renderFurniture(): void {
  const root = $('#furniture');
  root.replaceChildren();

  $$('[data-category]').forEach((button) => {
    button.classList.toggle(
      'active',
      button.dataset.category === decorCategory,
    );
  });

  GOODS.filter((item) => item.category === decorCategory).forEach((item) => {
    root.append(createDecorationCard(item));
  });
}

let buy: (id: string) => unknown = function (id: string) {
  const g = GOODS.find((item) => item.id === id);
  if (!g) return;
  const owned = state.owned.includes(id),
    equipped = state.placed.includes(id);
  if (!owned && state.coins < g.price) {
    toast(`还差 ${g.price - state.coins} 金币，去营业或交订单攒一攒吧`);
    return;
  }
  clearPreview();
  if (!owned) {
    state.coins -= g.price;
    state.owned.push(id);
    addDiary(
      'furniture-' + id,
      '家又多了一点温暖',
      `我们一起添置了「${g.name}」。${g.desc}`,
      g.emoji,
    );
  }
  state.placed = state.placed.filter(
    (x) => GOODS.find((it) => it.id === x)?.slot !== g.slot,
  );
  if (!equipped) state.placed.push(id);
  render();
  toast(equipped ? '已恢复默认外观' : g.name + '已在主场景生效');
};

function renderDiary(): void {
  const root = $('#diary-list');
  root.replaceChildren();
  state.diary.forEach((d) => {
    const card = document.createElement('article');
    card.className = 'diary-card';
    card.innerHTML =
      '<div class="diary-art"></div><div class="diary-copy"><time></time><h3></h3><p></p><button>保存这份小美好 ↗</button></div>';
    card.querySelector('.diary-art')!.textContent = d.emoji;
    card.querySelector('time')!.textContent = new Date(
      d.date,
    ).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    card.querySelector('h3')!.textContent = d.title;
    card.querySelector('p')!.textContent = d.text;
    (card.querySelector('button') as HTMLButtonElement).onclick = () =>
      exportDiary(d);
    root.append(card);
  });
}

function navigateBase(next: ViewKind): void {
  view = next;
  $$('.view').forEach((el) => (el.hidden = el.id !== next + '-view'));
  $$('[data-view]').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === next);
    el.setAttribute(
      'aria-current',
      el.dataset.view === next ? 'page' : 'false',
    );
  });
  $('#crumb').textContent = {
    shop: '我的小店',
    room: '温暖小屋',
    diary: '打工日记',
    settings: '我的伙伴',
  }[next];
  if (next === 'diary') renderDiary();
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

let navigate: (next: ViewKind) => void = function (next: ViewKind) {
  $('#care-sheet').hidden = true;
  if (next === 'room') {
    openDecor();
    return;
  }
  closeDecor();
  document.body.classList.toggle('subpage', next !== 'shop');
  $('#task-sheet').hidden = true;
  navigateBase(next);
};

function download(content: string, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function xml(s: string): string {
  const map: Record<string, string> = {
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  };
  return String(s).replace(/[<>&"']/g, (c) => map[c]);
}

function exportDiary(d: DiaryEntry): void {
  const lines = Array.from(d.text).reduce<string[]>((a, c, i) => {
    const n = Math.floor(i / 19);
    a[n] = (a[n] || '') + c;
    return a;
  }, []);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="780" viewBox="0 0 600 780"><rect width="600" height="780" rx="25" fill="#f6f0e3"/><rect x="30" y="30" width="540" height="720" rx="16" fill="none" stroke="#d8d6bf"/><text x="300" y="95" text-anchor="middle" fill="#879274" font-size="13" letter-spacing="4">LITTLE PAW DAYS</text><circle cx="300" cy="235" r="92" fill="#e6e8d5"/><text x="300" y="265" text-anchor="middle" font-size="80">${xml(d.emoji)}</text><g fill="#46543e" font-family="sans-serif"><text x="300" y="394" text-anchor="middle" font-size="24">${xml(d.title)}</text>${lines.map((l, i) => `<text x="300" y="${450 + i * 32}" text-anchor="middle" fill="#8c8872" font-size="17">${xml(l)}</text>`).join('')}<text x="300" y="680" text-anchor="middle" font-size="14" fill="#899377">${xml(state.name)}的打工日记 · ${xml(new Date(d.date).toLocaleDateString('zh-CN'))}</text></g></svg>`;
  download(
    svg,
    'image/svg+xml;charset=utf-8',
    '宠物打工日记-' + new Date(d.date).toISOString().slice(0, 10) + '.svg',
  );
  toast('已发起卡片下载；若浏览器拦截，请允许下载');
}

function openModal(
  title: string,
  description: string,
  action: () => unknown,
  input = false,
): void {
  $('#modal-confirm').textContent = '确定';
  $('#modal-title').textContent = title;
  $('#modal-description').textContent = description;
  const modalInput = $<HTMLInputElement>('#modal-input');
  modalInput.hidden = !input;
  modalInput.required = input;
  modalInput.value = input ? state.name : '';
  confirmAction = action;
  $<HTMLDialogElement>('#modal').showModal();
  if (input) {
    modalInput.focus();
    modalInput.select();
  }
}

let rename: () => void = function () {
  openModal(
    '给伙伴取个名字',
    '1—8 个字。这个名字，会陪它度过许多个平凡又可爱的日子。',
    () => {
      const modalInput = $<HTMLInputElement>('#modal-input');
      const name = modalInput.value.trim();
      if (!name) {
        modalInput.setCustomValidity('请输入一个名字');
        modalInput.reportValidity();
        return false;
      }
      state.name = name;
      render();
      toast('以后，就叫' + state.name + '啦');
    },
    true,
  );
};

$$('[data-view]').forEach(
  (btn) => (btn.onclick = () => navigate(btn.dataset.view as ViewKind)),
);
$$('[data-go]').forEach(
  (btn) => (btn.onclick = () => navigate(btn.dataset.go as ViewKind)),
);
$('#feed').onclick = () => interact('feed');
$('#pet').onclick = () => {
  $('#care-sheet').hidden = !$('#care-sheet').hidden;
  closeDecor();
  $('#task-sheet').hidden = true;
};
$('#care-close').onclick = () => ($('#care-sheet').hidden = true);
$$('[data-care]').forEach(
  (btn) =>
    (btn.onclick = () => {
      $('#care-sheet').hidden = true;
      interact(btn.dataset.care!);
    }),
);
window.performPetCare = (type: string) => interact(type);
$('#pet-hit').onclick = () => interact('play');
$('#business-btn').onclick = () => businessDetails();
$('#upgrade').onclick = () => {
  if (state.level >= 10) return;
  const price = upgradeCost();
  if (state.coins < price) {
    toast(`还差 ${price - state.coins} 金币，先去营业吧`);
    return;
  }
  state.coins -= price;
  state.level++;
  addDiary(
    'level-' + state.level,
    '小店成长的第 ' + state.level + ' 步',
    `面包店升到 ${state.level} 级啦！下一轮营业每 45 秒可获得 ${20 + state.level * 10} 金币。`,
    '🏡',
  );
  render();
  say('我们的小店，又变好了一点点！');
  toast('升级成功！新收益从下一次开门营业生效');
};
$('#rename').onclick = () => rename();
$('#rename-settings').onclick = () => rename();
$('#modal-cancel').onclick = () => $<HTMLDialogElement>('#modal').close();
$<HTMLInputElement>('#modal-input').oninput = () =>
  $<HTMLInputElement>('#modal-input').setCustomValidity('');
$('#modal-form').onsubmit = (e: Event) => {
  e.preventDefault();
  if (confirmAction && confirmAction() === false) return;
  $<HTMLDialogElement>('#modal').close();
};
$('#export-save').onclick = () => {
  download(
    JSON.stringify(state, null, 2),
    'application/json',
    'little-paw-save.json',
  );
  toast('已发起存档备份下载');
};
$('#import-save').onclick = () => $('#import-file').click();
$<HTMLInputElement>('#import-file').onchange = async (e: Event) => {
  const inputEl = e.target as HTMLInputElement;
  const file = inputEl.files?.[0];
  if (!file) return;
  try {
    if (file.size > 200000) throw Error('file too large');
    const data = JSON.parse(await file.text());
    if (!valid(data)) throw Error('invalid save');
    openModal(
      '恢复这份存档？',
      `将恢复「${data.name}」的小店，当前进度会被替换。建议先导出当前备份。`,
      () => {
        state = normalizeState(data);
        if (window.PetWorld) window.PetWorld.reset();
        render();
        toast('存档恢复成功，欢迎回来');
      },
    );
  } catch {
    toast('无法读取存档，请选择有效的本游戏 JSON 备份');
  } finally {
    $<HTMLInputElement>('#import-file').value = '';
  }
};
$('#reset').onclick = () =>
  openModal(
    '重新开始这段故事？',
    '当前金币、家具与日记都会被清除。可以先取消，导出备份后再操作。',
    () => {
      state = initial();
      if (window.PetWorld) window.PetWorld.reset();
      render();
      navigate('shop');
      toast('欢迎回来，新的故事开始啦');
    },
  );
$('#task-toggle').onclick = () => {
  $('#task-sheet').hidden = !$('#task-sheet').hidden;
};
$('#task-close').onclick = () => ($('#task-sheet').hidden = true);
$('#decor-close').onclick = closeDecor;
$$('[data-category]').forEach(
  (btn) =>
    (btn.onclick = () => {
      clearPreview();
      decorCategory = btn.dataset.category || 'house';
      renderFurniture();
    }),
);
$('#house-toggle').onclick = () => {
  closeDecor();
  if (!window.PetWorld) {
    toast('进入室内需要支持 WebGL 的浏览器');
    return;
  }
  if (!window.PetWorld.portal()) toast('暂时找不到路，先让伙伴走到空地试试');
};
$('#order-toggle').onclick = () => openOrders();
window.onPetZoneChange = (zone: ZoneKind) => {
  if (zone === 'inside') say('欢迎回家！可以点击屋内地板走动。');
  else say('出门逛逛，院子里的风很舒服。');
};
window.onDecorWorldReady = () => renderFurniture();
window.showWorldToast = toast;
window.getPetWorldSnapshot = () => ({
  name: state.name,
  working: state.workStart !== null,
  placed: state.placed,
  catalog: GOODS.map((g) => ({ id: g.id, slot: g.slot })),
});
$('#today').textContent = new Date().toLocaleDateString('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    rollover();
    render();
  }
});
setInterval(() => {
  rollover();
  renderBusiness();
}, 500);
render();
if (loadWarning) toast('原存档无法读取，已启用新进度；可在我的伙伴中导入备份');
setTimeout(() => $('#speech').classList.add('hidden'), 5500);
