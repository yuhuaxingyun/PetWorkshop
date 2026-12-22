// Keep the original HTML buttons, focus handling, counters and accessible labels.
(function decorateScene(doc: Document | undefined) {
  if (!doc?.querySelectorAll) return;

  interface Painter {
    disk(x: number, y: number, r: number, c: string): void;
    rect(
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      c: string,
    ): void;
    path(points: number[], c: string, width?: number): void;
    [op: string]: (...args: any[]) => void;
  }

  function illustration(
    size: number,
    draw: (p: Painter) => void,
  ): HTMLCanvasElement {
    const canvas = doc!.createElement('canvas');
    canvas.width = canvas.height = size * 3;
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d')!;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(3, -3);
    ctx.lineJoin = ctx.lineCap = 'round';
    draw({
      disk(x: number, y: number, r: number, c: string) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
      },
      rect(x: number, y: number, w: number, h: number, r: number, c: string) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
      },
      path(points: number[], c: string, width?: number) {
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2)
          ctx.lineTo(points[i], points[i + 1]);
        if (width) {
          ctx.lineWidth = width;
          ctx.strokeStyle = c;
          ctx.stroke();
        } else {
          ctx.closePath();
          ctx.fillStyle = c;
          ctx.fill();
        }
      },
    });
    return canvas;
  }

  function paint(p: Painter, key: string): void {
    for (const [op, ...args] of art.icons[key]) p[op](...args);
  }

  function replaceEmoji(node: Element, canvas: HTMLCanvasElement): void {
    for (const child of [...node.childNodes])
      if (child.nodeType === 3 || child.nodeName === 'CANVAS')
        (child as ChildNode).remove();
    node.prepend(canvas);
  }

  doc.querySelectorAll('.action-bubble').forEach((node, i) => {
    replaceEmoji(
      node,
      illustration(i === 2 ? 82 : 60, (p) => paint(p, 'dock' + i)),
    );
  });

  doc.querySelectorAll('[data-care]').forEach((button) => {
    const name = button.querySelector('b')!.textContent!.trim();
    replaceEmoji(
      button,
      illustration(48, (p) => {
        paint(p, name);
      }),
    );
  });

  function small(name: string): HTMLCanvasElement {
    return illustration(38, (p) => paint(p, name));
  }

  doc
    .querySelectorAll('[data-category]')
    .forEach((button) => button.prepend(small(button.textContent!.trim())));

  for (const [selector, name] of [
    ['#business-btn', '经营'],
    ['#house-toggle', '进屋'],
    ['.garden-shortcuts [data-go="settings"]', '账号'],
    ['#order-toggle', '开始生产'],
  ] as const) {
    const target = doc.querySelector(selector + ' .shortcut-art');
    if (target) replaceEmoji(target, small(name));
  }

  for (const [selector, index] of [
    ['room', 4],
    ['diary', 0],
  ] as const) {
    const target = doc.querySelector(
      '.garden-shortcuts [data-go="' + selector + '"] .shortcut-art',
    );
    if (target)
      replaceEmoji(
        target,
        illustration(40, (p) => paint(p, 'symbol' + index)),
      );
  }

  const task = doc.querySelector('#task-toggle .shortcut-art')!;
  replaceEmoji(
    task,
    illustration(38, ({ rect, path }) => {
      rect(-13, -13, 26, 20, 3, '#de7752');
      rect(-15, 2, 30, 6, 2, '#f3a044');
      rect(-3, -13, 6, 21, 1, '#ffde81');
      path(
        [0, 7, -10, 10, -9, 15, -4, 15, 0, 7, 4, 15, 9, 15, 10, 10, 0, 7],
        '#c85540',
        3,
      );
    }),
  );

  const toggle = doc.querySelector('#house-toggle .shortcut-art')!;
  const toggleLabel = doc.querySelector('#house-toggle-label')!;
  new MutationObserver(() =>
    replaceEmoji(
      toggle,
      small(toggleLabel.textContent === '去庭院' ? '庭院' : '进屋'),
    ),
  ).observe(toggleLabel, { childList: true });

  doc.querySelector('#scene')!.classList.add('illustrated');
  doc.body?.classList.remove('booting');
})(globalThis.document);
