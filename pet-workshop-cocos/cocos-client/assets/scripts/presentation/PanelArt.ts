import { Painter, paintSymbol } from './GardenDock';

export const careNames = ['跳跃', '坐下', '吃饭', '洗澡', '饮水', '玩耍'];
const tints = [
  '#ffdfa6',
  '#ffdad1',
  '#ffe6a4',
  '#d4eeee',
  '#d5eaff',
  '#f5dbea',
];
const cocoa = '#704430',
  gold = '#e99040',
  teal = '#398b85',
  paper = '#fffbed';

function offset(
  p: Painter,
  x: number,
  y: number,
  s: number,
  muted: boolean,
): Painter {
  const fill = (c: string) =>
    muted ? (c === paper ? '#f6f6ee' : '#92998d') : c;
  return {
    disk: (a, b, r, c) => p.disk(x + a * s, y + b * s, r * s, fill(c)),
    rect: (a, b, w, h, r, c) =>
      p.rect(x + a * s, y + b * s, w * s, h * s, r * s, fill(c)),
    path: (pts, c, w) =>
      p.path(
        pts.map((v, i) => v * s + (i % 2 ? y : x)),
        fill(c),
        w && w * s,
      ),
  };
}

function cat(g: Painter, jump: boolean) {
  const { disk, rect, path } = g;
  const x = jump ? 5 : 0;
  if (jump) {
    path([-18, 0, -14, -4, -6, -3], gold, 4);
    path([-4, -6, -12, -12], gold, 6);
    path([6, -3, 16, 4], gold, 5);
    for (const y of [-5, -10]) path([-19, y, -15, y], cocoa, 1.5);
  } else {
    path([4, -10, 12, -10, 15, -6, 14, -3], gold, 4);
    rect(-10, -13, 20, 9, 4, gold);
  }
  rect(x - 10, -12, 16, 17, 7, gold);
  rect(x - 7, -12, 10, 13, 5, paper);
  for (const side of [-1, 1]) {
    const a = x + side * 9;
    path([a, 5, a, 16, x + side * 2, 10], gold);
    path([a - side, 8, a - side, 13, a - side * 5, 9], '#ee8871');
    disk(x + side * 4, -12, 2.8, paper);
  }
  rect(x - 10, -2, 20, 14, 6, gold);
  for (const side of [-1, 1]) {
    disk(x + side * 4, 5, 1.45, cocoa);
    disk(x + side * 2, 2, 2.5, paper);
  }
  disk(x, 3, 1.2, cocoa);
}

function glyph(g: Painter, name: string) {
  const { disk, rect, path } = g;
  switch (name) {
    case '跳跃':
    case '坐下':
      cat(g, name === '跳跃');
      break;
    case '吃饭':
      paintSymbol(offset(g, 0, 0, 0.71, false), 2);
      break;
    case '玩耍':
      paintSymbol(g, 1);
      break;
    case '洗澡':
      for (const [x, y, r] of [
        [-9, 5, 5],
        [0, 7, 7],
        [8, 5, 5],
        [11, 14, 3],
        [-10, 14, 2],
      ]) {
        disk(x, y, r, '#73bdd2');
        disk(x, y, r - 0.95, paper);
      }
      rect(-12, -13, 24, 6, 3, cocoa);
      rect(-15, -11, 30, 14, 6, teal);
      rect(-13, -8, 26, 10, 5, '#6ccbc3');
      rect(-17, 0, 34, 5, 2.5, paper);
      path([-10, -3, -5, -3], paper, 2);
      break;
    case '饮水':
      path([0, 17, -10, 2, -11, -5, 11, -5, 10, 2], '#3582bd');
      disk(0, -4, 11, '#3582bd');
      path([0, 14, -9, 0, -9, -4, 9, -4, 9, 0], '#5ac5ee');
      disk(0, -3, 9, '#5ac5ee');
      path([-5, 0, -6, -4, -4, -7], paper, 2.6);
      disk(13, 9, 3, '#66bce5');
      break;
    case '经营':
    case '房屋':
    case '进屋':
      rect(-12, -12, 24, 20, 2, '#e5ac5d');
      rect(-5, -12, 10, 13, 1, cocoa);
      path([-16, 3, 0, 16, 16, 3], '#c05d44');
      if (name === '经营') {
        rect(-15, 2, 30, 9, 2, '#df7155');
        for (const x of [-9, 0, 9]) rect(x - 2, 0, 4, 11, 2, paper);
      }
      break;
    case '去庭院':
    case '庭院':
      rect(-2, -14, 4, 16, 1, cocoa);
      for (const x of [-7, 7, 0])
        disk(x, x ? 1 : 8, 8, x ? '#579459' : '#82b85b');
      break;
    case '账号':
    case '注册新账号':
    case '登录原账号':
    case '微信登录 / 恢复同一微信账号':
      rect(-13, -13, 26, 13, 6, teal);
      disk(0, 7, 8, teal);
      if (name === '注册新账号') {
        disk(11, 8, 7, gold);
        path([7, 8, 15, 8], paper, 2);
        path([11, 4, 11, 12], paper, 2);
      }
      break;
    case '改名':
      path([-14, -14, -11, -4, -4, -11], cocoa);
      path([-8, -8, 10, 10], gold, 9);
      path([7, 7, 12, 12], '#d46d6a', 9);
      break;
    case '宠物':
      disk(0, -5, 9, cocoa);
      for (const x of [-12, -4, 4, 12])
        disk(x, Math.abs(x) > 5 ? 4 : 10, 3.7, cocoa);
      break;
    case '室内':
      rect(-2, -13, 4, 19, 1, cocoa);
      rect(-10, -15, 20, 4, 2, cocoa);
      path([-9, 14, 9, 14, 15, -2, -15, -2], gold);
      path([-6, 12, 1, 12, -1, 0, -11, 0], '#ffce60');
      path([10, -2, 10, -8], cocoa, 1.5);
      disk(10, -8, 2, gold);
      break;
    case '家具':
      rect(-12, -6, 24, 19, 5, teal);
      rect(-16, -11, 32, 14, 4, '#62b8a8');
      rect(-10, -6, 20, 5, 2, paper);
      break;
    case '平视':
    case '俯视':
    case '选择物品后查看场景':
      path([-17, 0, -8, 9, 8, 9, 17, 0, 8, -9, -8, -9], teal);
      disk(0, 0, 8, paper);
      disk(0, 0, 5, teal);
      break;
    case '关闭':
      disk(0, 0, 15, '#c76147');
      path([-6, -6, 6, 6], paper, 3);
      path([6, -6, -6, 6], paper, 3);
      break;
    case '退出云端，返回本地试玩':
    case '上一页':
    case '下一页': {
      const d = name === '上一页' ? -1 : 1;
      const c = name.startsWith('退出') ? '#bb594b' : teal;
      path([-13 * d, 0, 12 * d, 0], c, 5);
      path([3 * d, 10, 13 * d, 0, 3 * d, -10], c, 5);
      break;
    }
    case '开始生产':
    case '领取面包':
      rect(-13, -13, 26, 20, 5, '#b56a37');
      rect(-16, -4, 32, 17, 8, '#eea74a');
      for (const x of [-8, 0, 8]) path([x - 1, 5, x + 2, 11], paper, 3);
      break;
    case '复位':
    case '恢复默认':
    case '恢复连接 / 确认操作':
      path(
        [-10, 6, -3, 12, 6, 11, 12, 4, 11, -6, 3, -12, -6, -11, -11, -6],
        teal,
        4,
      );
      path([-14, 14, -15, 0, -1, 3], teal);
      break;
    case '装备':
    case '保存名字':
    case '交付订单':
      disk(0, 0, 15, teal);
      path([-9, 0, -2, -7, 9, 7], paper, 4);
      break;
    default:
      if (name.startsWith('购买')) {
        disk(0, 0, 15, '#bd742b');
        disk(0, 1, 12, '#ffcd57');
        path([0, 10, 6, 1, 0, -8, -6, 1], paper);
      } else paintSymbol(g, 4);
  }
}

export function paintControl(
  p: Painter,
  name: string,
  w: number,
  h: number,
  disabled = false,
  selected = false,
) {
  const index = careNames.indexOf(name);
  const tall = index >= 0 && h > 60;
  const primary = w > 120 && !name.includes(' · ') && !name.startsWith('退出');
  const edge = disabled
    ? '#c9cec3'
    : selected
      ? '#67976a'
      : primary
        ? '#d39543'
        : '#dfbc86';
  const face = disabled
    ? '#eff0e9'
    : selected
      ? '#daf1cb'
      : primary
        ? '#ffdf90'
        : '#fff2d6';
  const r = tall ? 16 : 11;
  p.rect(-w / 2, -h / 2, w, h, r, edge);
  p.rect(-w / 2 + 1, -h / 2 + 3, w - 2, h - 4, r - 1, paper);
  p.rect(-w / 2 + 2, -h / 2 + 4, w - 4, h - 7, r - 2, face);
  const size = tall ? 14 : w < 70 ? 12 : 13;
  const labelWidth = Math.min(w - (w < 70 ? 24 : 34), name.length * size + 3);
  const gap = w < 70 ? 2 : 5;
  const iconSize = w < 60 ? 15 : w < 70 ? 18 : 22;
  const x = tall ? 0 : -(labelWidth + gap) / 2;
  if (tall) p.disk(0, 13, 21, disabled ? '#dedfd8' : tints[index]);
  glyph(offset(p, x, tall ? 13 : 1, tall ? 1 : iconSize / 36, disabled), name);
  return {
    x: tall ? 0 : (iconSize + gap) / 2,
    y: tall ? -20 : 1,
    size,
    width: tall ? w - 8 : labelWidth,
    color: disabled
      ? '#697065'
      : selected
        ? '#285733'
        : name.startsWith('退出')
          ? '#984337'
          : '#593d28',
  };
}
