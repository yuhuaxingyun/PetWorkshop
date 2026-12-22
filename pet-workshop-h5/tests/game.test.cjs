const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert');
const html = fs.readFileSync(
  require('path').join(__dirname, '../index.html'),
  'utf8',
);
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element {
  constructor() {
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.value = '';
    this.classList = { add() {}, remove() {}, toggle() {} };
  }
  set innerHTML(v) {
    this.markup = v;
  }
  get innerHTML() {
    return this.markup;
  }
  querySelector(k) {
    return (this[k] ??= new Element());
  }
  append(...x) {
    this.children.push(...x);
  }
  replaceChildren(...x) {
    this.children = x;
  }
  setAttribute() {}
  getBoundingClientRect() {
    return {};
  }
  remove() {}
  click() {}
  focus() {}
  select() {}
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
}
function boot(raw) {
  const nodes = new Map(),
    store = new Map(raw ? [['little-paw-days-v1', raw]] : []);
  const q = (s) => {
    if (!nodes.has(s)) nodes.set(s, new Element());
    return nodes.get(s);
  };
  let now = Date.now();
  class Clock extends Date {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
    static now() {
      return now;
    }
  }
  const c = vm.createContext({
    console,
    Date: Clock,
    document: {
      querySelector: q,
      querySelectorAll: () => [],
      createElement: () => new Element(),
      body: new Element(),
      addEventListener() {},
    },
    localStorage: {
      getItem: (k) => store.get(k) || null,
      setItem: (k, v) => store.set(k, v),
    },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval() {},
    window: { scrollTo() {} },
    URL: { createObjectURL: () => '', revokeObjectURL() {} },
    Blob: function () {},
  });
  vm.runInContext(script, c);
  return {
    run: (s) => vm.runInContext(s, c),
    advance: (ms) => (now += ms),
    store,
  };
}
const a = boot();
assert.equal(a.run('state.coins'), 280);
a.run("interact('feed')");
assert.equal(a.run('state.coins'), 295);
assert.equal(a.run('state.love'), 40);
a.run("interact('feed')");
assert.equal(a.run('state.coins'), 295, 'task cannot pay twice');
a.run('business()');
assert.equal(a.run('income().amount'), 0);
a.run('business()');
assert.equal(a.run('state.coins'), 295, 'early claim does not pay');
a.advance(45000);
assert.equal(a.run('income().amount'), 30);
a.run('business()');
assert.equal(a.run('state.coins'), 340, 'income + first work task');
a.run('business()');
assert.equal(
  a.run('state.coins'),
  340,
  'repeat click starts new round without extra payout',
);
a.advance(10 * 3600000);
assert.equal(
  a.run('income().amount'),
  640 * 30,
  'offline capped at eight hours',
);
a.run('business()');
const before = a.run('state.coins');
a.run("buy('plant')");
assert.equal(a.run('state.coins'), before - 70);
assert.equal(a.run("state.placed.includes('plant')"), true);
a.run("buy('plant')");
assert.equal(
  a.run('state.coins'),
  before - 70,
  'owned furniture is free to toggle',
);
assert.equal(a.run("state.placed.includes('plant')"), false);
a.run('state.coins=0;save()');
a.run("buy('lamp')");
assert.equal(
  a.run("state.owned.includes('lamp')"),
  false,
  'insufficient funds does not buy',
);
assert(a.run('valid(state)'));
const saved = a.store.get('little-paw-days-v1');
const b = boot(saved);
assert.equal(b.run('state.coins'), 0);
assert(b.run("state.owned.includes('plant')"), 'reload restores furniture');
assert.equal(b.run('valid({...state,coins:-1})'), false);
assert.equal(b.run('valid({...state,workStart:10,workRate:null})'), false);
const bad = boot('{oops');
assert.equal(bad.run('state.coins'), 280);
assert.equal(bad.run('loadWarning'), true);
assert.equal(a.run('valid({...state,bread:-1})'), false);
assert.equal(a.run("valid({...state,owned:['plant','plant']})"), false);
const c = boot();
c.run("buy('roof_blue')");
assert.equal(c.run('state.coins'), 160);
assert(c.run("state.placed.includes('roof_blue')"));
c.run("buy('roof_blue')");
assert.equal(c.run('state.coins'), 160);
assert(!c.run("state.placed.includes('roof_blue')"));
c.run("buy('roof_blue')");
assert.equal(c.run('state.coins'), 160);
c.run('business()');
c.advance(45000);
c.run('business()');
assert.equal(c.run('state.bread'), 3);
c.run('openOrders();confirmAction()');
assert.equal(c.run('state.bread'), 0);
assert.equal(c.run('state.ordersDone'), 1);
const cash = c.run('state.coins');
c.run('openOrders();confirmAction()');
assert.equal(c.run('state.coins'), cash);
assert.equal(c.run('state.ordersDone'), 1);
const legacy = JSON.parse(saved);
delete legacy.bread;
delete legacy.ordersDone;
const l = boot(JSON.stringify(legacy));
assert.equal(l.run('state.bread'), 0);
assert.equal(l.run('state.ordersDone'), 0);
assert.equal(a.run("xml('<script>')"), '&lt;script&gt;');
console.log(
  'PASS: startup, interaction rewards, repeat claims, 45s earnings, offline cap, furniture costs, placement toggle, insufficient balance, persistence, invalid saves, legacy migration, decoration equip/restore, bread inventory, order delivery, insufficient order stock and SVG escaping.',
);
