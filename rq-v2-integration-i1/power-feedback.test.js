const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'power-feedback.js'), 'utf8');
const from = {getBoundingClientRect: () => ({left: 10, top: 20, width: 40, height: 20})};
const to = {x: 60, y: 70};

function setup({reduce = false, animate = true} = {}) {
  const nodes = new Set(), timers = [];
  const window = {
    matchMedia: () => ({matches: reduce}),
    setTimeout: fn => timers.push(fn),
    document: {
      body: {appendChild: node => nodes.add(node)},
      createElement: () => ({
        style: {},
        setAttribute(key, value) { this[key] = value; },
        animate: animate && function (frames, options) {
          return this.animation = {frames, options};
        },
        remove() { nodes.delete(this); }
      })
    }
  };
  vm.runInNewContext(source, {window});
  return {fx: window.RQPowerFeedback, nodes, timers};
}

test('projectiles depart from sprite center, scale with speed, and clean up after impact', () => {
  const {fx, nodes} = setup();
  for (const kind of ['dagger', 'ember', 'enemyEmber', 'spore', 'enemySpore']) {
    const isSpore = /spore/i.test(kind);
    fx.flight(from, to, kind, isSpore ? 1 : 2, .5);
    const [node] = nodes;
    assert.equal(node['aria-hidden'], 'true');
    assert.match(node.style.cssText, /pointer-events:none/);
    assert.equal(node.style.left, '30px');
    assert.equal(node.style.top, '30px');
    assert.equal(node.animation.options.duration, isSpore ? 105 : 210);
    assert.equal(node.animation.options.delay, isSpore ? 22.5 : 65);
    assert.match(node.animation.frames.at(-1).transform, /translate\(30px,40px\)/);
    node.animation.onfinish();
    const [ring] = nodes;
    assert.equal(ring.style.left, '60px');
    assert.equal(ring.style.top, '70px');
    ring.animation.onfinish();
    assert.equal(nodes.size, 0);
  }
});

test('stale, detached, and cancelled targets never produce an impact', () => {
  const {fx, nodes} = setup();
  let active = false;
  const launch = () => fx.flight(from, to, 'ember', 0, 1, () => active);
  launch();
  fx.flight(from, {...to, isConnected: false}, 'ember');
  assert.equal(nodes.size, 0);
  active = true;
  launch();
  active = false;
  [...nodes][0].animation.onfinish();
  assert.equal(nodes.size, 0);
  active = true;
  launch();
  [...nodes][0].animation.oncancel();
  assert.equal(nodes.size, 0);
});

test('directional links span both centers and clean up', () => {
  const {fx, nodes} = setup();
  fx.link(from, to, '#ffe173', .5);
  const [node] = nodes;
  assert.equal(node.style.width, '50px');
  assert.equal(node.animation.options.duration, 160);
  assert.match(node.animation.frames[0].transform, /scaleX\(0\)/);
  node.animation.onfinish();
  assert.equal(nodes.size, 0);
});

test('reduced motion and absent animation API show temporary static rings only', () => {
  for (const options of [{reduce: true}, {animate: false}]) {
    const {fx, nodes, timers} = setup(options);
    fx.flight(from, to, 'spore');
    fx.link(from, to, '#ffee00');
    fx.pulse(to, '#fff');
    assert.equal(nodes.size, 3);
    for (const node of nodes) {
      assert.equal(node.style.left, '60px');
      assert.equal(node.animation, undefined);
    }
    timers.forEach(fn => fn());
    assert.equal(nodes.size, 0);
  }
});
