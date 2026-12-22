// Generated ES module for Cocos by npm run sync:cocos. Do not edit.

import { CATALOG } from './CatalogData.js';
const RULES = {
  version: 'cloud-v1',
  cycleMs: 45000,
  offlineCapMs: 28800000,
  breadPerCycle: 3,
};
const CARE = {
  jump: { love: 2, mood: 3, name: '跳跃', emoji: '🐾' },
  sit: { love: 1, mood: 2, name: '坐下', emoji: '🧸' },
  bath: { love: 3, mood: 5, name: '洗澡', emoji: '🛁' },
  drink: { love: 2, mood: 3, name: '饮水', emoji: '💧' },
};
function ensureCare(s) {
  if (!s.careCounts) {
    s.careCounts = { jump: 0, sit: 0, bath: 0, drink: 0 };
    return true;
  }
  return false;
}
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
const fail = (status, code, message, details) => {
  throw new AppError(status, code, message, details);
};
const day = (now) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);
function initial(now) {
  return {
    version: 1,
    name: '麦麦',
    coins: 280,
    bread: 0,
    ordersDone: 0,
    love: 35,
    mood: 80,
    level: 1,
    created: now,
    careCounts: { jump: 0, sit: 0, bath: 0, drink: 0 },
    workStart: null,
    workRate: null,
    day: day(now),
    feedCount: 0,
    playCount: 0,
    tasks: { feed: false, play: false, work: false },
    owned: [],
    placed: [],
    diary: [
      {
        id: 'welcome',
        title: '欢迎来到云端小庭院',
        text: '这一段新的故事，将由服务端为你保存。',
        emoji: '☁️',
        date: now,
      },
    ],
  };
}
function daily(s, now) {
  if (s.day === day(now)) return false;
  s.day = day(now);
  s.tasks = { feed: false, play: false, work: false };
  s.feedCount = 0;
  s.playCount = 0;
  s.careCounts = { jump: 0, sit: 0, bath: 0, drink: 0 };
  return true;
}
function note(s, id, title, text, emoji, now) {
  if (s.diary.some((d) => d.id === id)) return;
  s.diary.unshift({ id, title, text, emoji, date: now });
  s.diary = s.diary.slice(0, 80);
}
function task(s, k) {
  if (s.tasks[k]) return 0;
  s.tasks[k] = true;
  s.coins += 15;
  return 15;
}
function exact(obj, fields) {
  if (
    !obj ||
    typeof obj !== 'object' ||
    Array.isArray(obj) ||
    Object.keys(obj).some((k) => !fields.includes(k))
  )
    fail(400, 'INVALID_FIELDS', '请求字段不符合接口约定');
}
function nameOf(value) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    [...value.trim()].length > 8 ||
    /[\x00-\x1f\x7f]/.test(value)
  )
    fail(400, 'INVALID_NAME', '伙伴名字需为 1—8 个可见字符');
  return value.trim();
}
function reduce(s, type, p, now, makeId) {
  let effects = {};
  ensureCare(s);
  switch (type) {
    case 'pet.interact': {
      exact(p, ['kind']);
      if (typeof p.kind !== 'string') fail(400, 'INVALID_ACTION', '未知互动');
      if (CARE[p.kind] && Object.hasOwn(CARE, p.kind)) {
        const a = CARE[p.kind];
        s.careCounts[p.kind] = Math.min(100000, s.careCounts[p.kind] + 1);
        if (s.careCounts[p.kind] <= 5) {
          s.love = Math.min(100, s.love + a.love);
          s.mood = Math.min(100, s.mood + a.mood);
        }
        note(
          s,
          s.day + '-' + p.kind,
          '今天也有好好' + a.name,
          '和小店长一起完成了' + a.name + '，又收获一个小日常。',
          a.emoji,
          now,
        );
        break;
      }
      if (!['feed', 'play'].includes(p.kind))
        fail(400, 'INVALID_ACTION', '未知互动');
      const feed = p.kind === 'feed',
        field = feed ? 'feedCount' : 'playCount';
      s[field] = Math.min(100000, s[field] + 1);
      if (s[field] <= 5) {
        s.love = Math.min(100, s.love + (feed ? 5 : 3));
        s.mood = Math.min(100, s.mood + (feed ? 8 : 5));
      }
      effects.coins = task(s, p.kind);
      note(
        s,
        s.day + '-' + p.kind,
        feed ? '零食时间到了' : '一起玩一会儿',
        feed
          ? '吃饱以后，小店长又有精神了。'
          : '毛线球和你的陪伴，都是今天的小快乐。',
        feed ? '🥣' : '🧶',
        now,
      );
      break;
    }
    case 'production.start':
      exact(p, []);
      if (s.workStart !== null)
        fail(409, 'ALREADY_WORKING', '当前已有生产任务');
      s.workStart = now;
      s.workRate = 0;
      break;
    case 'production.collect': {
      exact(p, []);
      if (s.workStart === null) fail(409, 'NOT_WORKING', '没有进行中的生产');
      const cycles = Math.floor(
        Math.min(RULES.offlineCapMs, Math.max(0, now - s.workStart)) /
          RULES.cycleMs,
      );
      if (cycles < 1) fail(409, 'NOT_READY', '面包还没有烤好');
      const quantity = cycles * RULES.breadPerCycle;
      if (s.bread + quantity > 99999)
        fail(409, 'INVENTORY_FULL', '库存已满，请先交付订单');
      s.bread += quantity;
      s.workStart = null;
      s.workRate = null;
      effects = { bread: quantity, coins: task(s, 'work') };
      note(
        s,
        'bake-' + makeId(),
        '今天的面包出炉了',
        `获得 ${quantity} 个面包，可以交付给等候的邻居。`,
        '🍞',
        now,
      );
      break;
    }
    case 'production.stop':
      exact(p, []);
      if (s.workStart === null) fail(409, 'NOT_WORKING', '当前没有生产任务');
      s.workStart = null;
      s.workRate = null;
      break;
    case 'order.deliver': {
      exact(p, ['orderId']);
      if (p.orderId !== 'order-' + s.ordersDone)
        fail(409, 'ORDER_CHANGED', '订单已变化，请刷新后重试');
      const order = CATALOG.orders[s.ordersDone % CATALOG.orders.length];
      if (s.bread < order.qty) fail(409, 'INSUFFICIENT_BREAD', '面包库存不足');
      s.bread -= order.qty;
      s.coins += order.reward;
      s.ordersDone++;
      effects = { coins: order.reward, bread: -order.qty };
      note(
        s,
        'order-' + s.ordersDone,
        '一份面包，一位朋友',
        `${order.name}收到了 ${order.qty} 个面包，支付了 ${order.reward} 金币。`,
        '📦',
        now,
      );
      break;
    }
    case 'decor.apply': {
      exact(p, ['itemId', 'equip']);
      const g = CATALOG.goods.find((g) => g.id === p.itemId);
      if (!g || typeof p.equip !== 'boolean')
        fail(400, 'INVALID_ITEM', '无效装扮');
      if (!s.owned.includes(g.id)) {
        if (!p.equip) fail(409, 'NOT_OWNED', '尚未拥有该装扮');
        if (s.coins < g.price) fail(409, 'INSUFFICIENT_COINS', '金币不足');
        s.coins -= g.price;
        s.owned.push(g.id);
        effects.coins = -g.price;
        note(
          s,
          'decor-' + g.id,
          '家又多了一点温暖',
          `添置了「${g.name}」。`,
          g.emoji,
          now,
        );
      }
      s.placed = s.placed.filter(
        (id) => CATALOG.goods.find((g) => g.id === id).slot !== g.slot,
      );
      if (p.equip) s.placed.push(g.id);
      break;
    }
    case 'pet.rename':
      exact(p, ['name']);
      s.name = nameOf(p.name);
      break;
    case 'shop.upgrade': {
      exact(p, []);
      if (s.level >= 10) fail(409, 'MAX_LEVEL', '已达到当前最高等级');
      const cost = 120 * s.level;
      if (s.coins < cost) fail(409, 'INSUFFICIENT_COINS', '金币不足');
      s.coins -= cost;
      s.level++;
      effects.coins = -cost;
      note(
        s,
        'level-' + s.level,
        '小店成长的第 ' + s.level + ' 步',
        '谢谢你，陪我把小店经营得更好。',
        '🏡',
        now,
      );
      break;
    }
    default:
      fail(400, 'UNKNOWN_COMMAND', '不支持该操作');
  }
  if (
    !Number.isSafeInteger(s.coins) ||
    s.coins < 0 ||
    s.coins > 1e9 ||
    s.ordersDone > 1e6
  )
    fail(409, 'STATE_LIMIT', '已达到当前资源上限');
  return effects;
}

export {
  RULES,
  AppError,
  fail,
  initial,
  daily,
  ensureCare,
  reduce,
  day,
  exact,
};
