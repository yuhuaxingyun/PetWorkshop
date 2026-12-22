// Graphic coordinates are relative to each button centre, with Y pointing up.
export interface Painter {
  disk(x: number, y: number, r: number, c: string): void;
  rect(x: number, y: number, w: number, h: number, r: number, c: string): void;
  path(points: number[], c: string, width?: number): void;
}
export const actions = ['日记', '互动', '吃饭', '升级小店', '装扮'];

export function paintAction(g: Painter, index: number, active = false) {
  const { disk, path } = g;
  const cream = '#fff9df';
  const main = index === 2;
  const r = main ? 37 : 26;
  disk(0, -3, r, '#c19c65');
  disk(0, 0, r, cream);
  disk(0, 0, r - 2, active ? '#a0c787' : main ? '#eba343' : '#ebc88e');
  disk(0, 2, r - 4, active ? '#d8ebbc' : main ? '#ffda84' : '#fff0c8');
  path(
    [-r * 0.62, r * 0.57, -r * 0.44, r * 0.7, -r * 0.2, r * 0.79],
    '#fff9df',
    2.2,
  );
  paintSymbol(g, index);
}

export function paintSymbol(g: Painter, index: number) {
  const { disk, rect, path } = g;
  const ink = '#784928',
    cream = '#fff9df',
    green = '#528052';
  const main = index === 2;
  if (index === 0) {
    rect(-16, -12, 32, 24, 4, ink);
    rect(-15, -10, 30, 22, 3, '#bc6c42');
    for (const side of [-1, 1]) {
      path(
        [
          0,
          -9,
          side * 6,
          -7,
          side * 13,
          -8,
          side * 13,
          11,
          side * 6,
          12,
          0,
          10,
        ],
        side < 0 ? '#fffdf3' : '#ffedbe',
      );
      for (const h of [6, 2, -2])
        path([side * 3, h, side * 9, h + 0.7], '#ceae7b', 1.2);
    }
    path([0, 10, 0, -9], '#b6844f', 1.5);
    path([7, 11, 10, 11, 10, 3, 8.5, 5, 7, 3], '#df6349');
  } else if (index === 1) {
    path([4, -8, 9, -13, 15, -13, 17, -10, 14, -8, 11, -10], '#a13d52', 2.6);
    disk(-2, 1, 14, '#a43c56');
    disk(-2, 2, 12.7, '#ee7180');
    for (let i = 0; i < 3; i++) {
      const x = -13 + i * 3;
      path(
        [x, 5 + i * 2, x + 6, 4 + i * 2, x + 12, i * 2, x + 16, -5 + i * 2],
        '#ffb2ac',
        1.7,
      );
    }
    path([-12, -5, -6, -1, 0, 5, 3, 12], '#ab3950', 2);
    path([-8, -9, -1, -4, 5, 3, 8, 9], '#bd445a', 2);
    path([-3, -11, 4, -6, 9, 0], '#ffd0bb', 1.7);
  } else if (main) {
    rect(-14, -19, 28, 6, 3, '#65442c');
    path([-24, 5, -18, -11, -12, -17, 12, -17, 18, -11, 24, 5], ink);
    path([-21, 4, -16, -10, -11, -14, 11, -14, 16, -10, 21, 4], '#489c91');
    path([-21, 6, -20, 17, -10, 10, 10, 10, 20, 17, 21, 6], ink);
    path([-19, 6, -18, 14, -9, 8, 9, 8, 18, 14, 19, 6], cream);
    rect(-24, 0, 48, 11, 5.4, cream);
    rect(-21, 3, 42, 7, 3.4, '#865136');
    for (let i = 0; i < 11; i++) {
      const x = i < 6 ? i * 6 - 15 : (i - 6) * 6 - 12;
      const y = i < 6 ? 7 : 11;
      disk(x, y, 3.5, '#844522');
      disk(x, y + 0.6, 2.65, i % 2 ? '#e69341' : '#ba622a');
      disk(x - 0.5, y + 1.4, 0.85, '#ffd482');
    }
    disk(0, -9, 3, cream);
    for (const x of [-4, 0, 4]) disk(x, x === 0 ? -3.3 : -4.8, 1.45, cream);
    path(
      [-27, 16, -25, 20, -23, 16, -19, 14, -23, 13, -25, 9, -27, 13, -31, 14],
      '#fffef1',
    );
  } else if (index === 3) {
    path([-11, -12, 10, 10], ink, 7);
    path([-11, -12, 10, 10], '#d9843b', 4);
    path([2, 13, 7, 17, 15, 9, 11, 5], '#4b5c67');
    path([4, 13, 7, 15, 13, 9, 11, 7], '#8fa5ad');
    path([-9, 9, 11, -11], '#49586a', 7);
    path([-9, 9, 11, -11], '#91a9bc', 4);
    disk(-9, 9, 6.6, '#49586a');
    disk(-10, 10, 4.9, '#9fb3bf');
    path([-16, 15, -10, 9, -7, 12, -11, 17], '#fff0c8');
    disk(11, -11, 4.4, '#49586a');
    disk(11, -11, 2, '#f9deac');
  } else {
    path([0, -11, -1, 8], green, 2.6);
    path([0, -10, -8, -8, -14, 2, -6, 0], green);
    path([0, -10, 10, -7, 15, 2, 6, 0], '#76a75c');
    path(
      [-10, 13, -5, 10, 0, 17, 5, 10, 10, 13, 9, 4, 5, 0, 0, -2, -6, 1, -9, 5],
      '#b7404f',
    );
    path([-8, 11, 3, 6, 6, 1, 0, 0, -5, 3], '#f88b85');
    path([9, 11, 8, 5, 4, 1, -2, 0, 1, 6], '#e65362');
    path([-9, -8, 9, -8, 6, -17, -6, -17], '#99523a');
    rect(-10, -11, 20, 4, 2, '#ec9559');
    rect(-6, -15, 12, 4, 1, '#cf7346');
  }
}
