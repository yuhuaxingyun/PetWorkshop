// Reuse the Cocos illustrations in the product specification.
const fs = require('node:fs');
const {
  actions,
  paintAction,
} = require('../.local-test/cocos/presentation/GardenDock.js');
const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 128" width="1170" height="384" font-family="PingFang SC, sans-serif">',
];
const painter = {
  disk(x, y, r, c) {
    svg.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
  },
  rect(x, y, w, h, r, c) {
    svg.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`,
    );
  },
  path(points, c, line) {
    const style = line
      ? `fill="none" stroke="${c}" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="round"`
      : `fill="${c}"`;
    svg.push(`<path d="M${points.join(' ')}${line ? '' : 'Z'}" ${style}/>`);
  },
};
painter.rect(0, 0, 390, 128, 0, '#dbded3');
painter.rect(9, 45, 372, 70, 12, '#d7b985');
painter.rect(9, 42, 372, 70, 12, '#fffbeb');
actions.forEach((name, i) => {
  const x = 12 + ((i + 0.5) * 366) / 5;
  const main = i === 2;
  svg.push(`<g transform="translate(${x} ${main ? 46 : 57}) scale(1 -1)">`);
  paintAction(painter, i);
  svg.push(
    `</g><text x="${x}" y="103" text-anchor="middle" fill="${main ? '#8a4820' : '#405636'}" font-size="${main ? 14 : 12}" font-weight="bold">${name}</text>`,
  );
});
svg.push('</svg>');
fs.writeFileSync('docs/prototypes/garden-dock.svg', svg.join('\n'));

const {
  paintControl,
  careNames,
} = require('../.local-test/cocos/presentation/PanelArt.js');
svg.length = 0;
svg.push(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 346" width="975" height="865" font-family="PingFang SC, sans-serif">',
);
painter.rect(0, 0, 390, 346, 0, '#fffdf4');
function button(name, x, y, w, h, active = false) {
  svg.push(`<g transform="translate(${x + w / 2} ${y + h / 2}) scale(1 -1)">`);
  const art = paintControl(painter, name, w, h, false, active);
  svg.push(
    `</g><text x="${x + w / 2 + art.x}" y="${y + h / 2 - art.y + art.size * 0.36}" text-anchor="middle" fill="${art.color}" font-size="${art.size}" font-weight="bold">${name}</text>`,
  );
}
['经营', '进屋', '账号', '改名'].forEach((name, i) =>
  button(name, 12 + i * 93, 10, 87, 40),
);
svg.push(
  '<text x="24" y="84" font-size="16" fill="#384c3e" font-weight="bold">陪伴小店长</text>',
);
button('关闭', 310, 58, 56, 40);
careNames.forEach((name, i) =>
  button(
    name,
    24 + ((i % 3) * 350) / 3,
    106 + Math.floor(i / 3) * 92,
    326 / 3,
    84,
  ),
);
['家具', '房屋', '庭院', '室内', '宠物'].forEach((name, i) =>
  button(name, 24 + i * 69.2, 296, 65.2, 40, i === 0),
);
svg.push('</svg>');
fs.writeFileSync('docs/prototypes/panel-buttons.svg', svg.join('\n'));
