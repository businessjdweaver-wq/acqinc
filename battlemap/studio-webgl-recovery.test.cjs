const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-webgl.js'), 'utf8');
const geometryStart = source.indexOf('// Project planar faces');
assert.ok(geometryStart > 0, 'WebGL context factory is present');

function setup() {
  const timers = new Map();
  const activeLayers = new Set();
  const renderers = [];
  const actions = [];
  let sequence = 0;
  let clock = 1000;
  let active = false;
  const context = {
    Date: class extends Date { constructor() { super(clock); } static now() { return clock; } },
    canvas: {
      classList: {
        contains: () => active,
        remove: () => { active = false; }
      },
      before(layer) { layer.isConnected = true; activeLayers.add(layer); }
    },
    preferences: { graphicsQuality: 2 },
    playing: true, topDown: false, floorEdit: false, floorSceneEditing: false,
    windowPreview: false, roomProfile: null, areas: [], currentSceneId: 'scene-a',
    navigator: {}, devicePixelRatio: 1,
    document: { getElementById: () => ({ textContent: 'test build' }) },
    window: { dispatchEvent() {} },
    CustomEvent: class {},
    message() {},
    setTimeout(fn, delay) { timers.set(++sequence, { fn, at: clock + delay }); return sequence; },
    clearTimeout(id) { timers.delete(id); },
    draw(action) { actions.push(action); active = action === 'WebGL recovery'; },
    createStudioWebGL(onLost, onRestored, restoredLayer) {
      if (context.unavailable) throw Error('WebGL 2 is unavailable.');
      const layer = restoredLayer ?? { contextId: 'context-' + (renderers.length + 1) };
      const renderer = {
        layer, contextId: layer.contextId, lost: false,
        hide() {},
        destroy() { layer.isConnected = false; activeLayers.delete(layer); },
        isLost() { return this.lost; },
        diagnostics() { return { contextId: this.contextId, lost: this.lost, simulationAvailable: true }; },
        lose() { this.lost = true; onLost(); },
        simulateLoss() {
          context.setTimeout(() => this.lose(), 0);
          return () => { this.lost = false; onRestored(); };
        }
      };
      renderers.push(renderer);
      return renderer;
    }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(geometryStart) + `
    this.api={prepare:prepareStudioWebGL,simulate:studioGraphicsSimulateLoss,retry:studioGraphicsRetry,
      toggle:toggleStudioWebGL,report:studioGraphicsReport};
  `, context);
  context.api.prepare();
  context.draw('WebGL recovery');

  function advance(ms) {
    const target = clock + ms;
    for (const [id, timer] of timers) {
      if (timer.at > target) continue;
      clock = timer.at;
      timers.delete(id);
      timer.fn();
    }
    clock = target;
  }
  return { context, api: context.api, advance, timers, activeLayers, renderers, actions };
}

test('three simulated losses paint Standard, restore the same context, and leave one canvas', () => {
  const h = setup();
  const id = h.api.report().activeContextId;
  for (let cycle = 1; cycle <= 3; cycle++) {
    h.api.simulate();
    h.advance(0);
    assert.equal(h.api.report().renderer, 'Standard');
    assert.equal(h.api.report().activeContextId, null);
    assert.equal(h.api.report().lastFailure.simulated, true);
    h.advance(250);
    const report = h.api.report();
    assert.equal(report.renderer, 'WebGL');
    assert.equal(report.activeContextId, id);
    assert.equal(report.failures, cycle);
    assert.equal(report.recovery.durationMs, 250);
    assert.equal(report.recovery.attempts, 1);
    assert.equal(h.activeLayers.size, 1);
    assert.equal(h.timers.size, 0);
  }
});

test('actual loss backs off, stops at three failures, and permits manual retry', () => {
  const h = setup();
  h.context.unavailable = true;
  h.renderers[0].lose();
  assert.equal(h.api.report().lastFailure.simulated, false);
  h.advance(999);
  assert.equal(h.api.report().recovery.attempts, 0);
  h.advance(1);
  assert.equal(h.api.report().recovery.attempts, 1);
  h.advance(499);
  assert.equal(h.api.report().recovery.attempts, 1);
  h.advance(1);
  assert.equal(h.api.report().recovery.attempts, 2);
  h.advance(1000);
  assert.equal(h.api.report().recovery.attempts, 3);
  assert.equal(h.api.report().recovery.state, 'failed');
  assert.equal(h.api.report().renderer, 'Standard');
  assert.equal(h.timers.size, 0);
  assert.equal(h.api.report().canRetry, true);
  h.context.unavailable = false;
  h.api.retry();
  assert.equal(h.api.report().renderer, 'WebGL');
  assert.equal(h.api.report().quality, 2);
  assert.notEqual(h.api.report().activeContextId, h.renderers[0].contextId);
});

test('a transition to a Standard-only scene defers recovery', () => {
  const h = setup();
  h.renderers[0].lose();
  h.context.currentSceneId = 'scene-b';
  h.context.areas = [{shape:'appearance', appearance:{mapComposerPieces:[{}]}}];
  h.advance(1000);
  assert.equal(h.api.report().renderer, 'Standard');
  assert.equal(h.api.report().recovery.state, 'deferred');
  assert.equal(h.api.report().canRetry, false);
  assert.equal(h.renderers.length, 1);
  assert.equal(h.activeLayers.size, 0);
  assert.equal(h.timers.size, 0);
});

test('keeping Standard cancels pending recovery', () => {
  const h = setup();
  h.renderers[0].lose();
  h.api.toggle();
  h.advance(3000);
  assert.equal(h.api.report().recovery.state, 'cancelled');
  assert.equal(h.api.report().webglEnabled, false);
  assert.equal(h.renderers.length, 1);
  assert.equal(h.timers.size, 0);
});
