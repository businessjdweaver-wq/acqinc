const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-engine.js'), 'utf8');
const start = source.indexOf('function drawVolumeGrid(f,paths){');
const end = source.indexOf('\nfunction volumeHandles(', start);
assert.ok(start >= 0 && end > start, 'volume grid renderer is present');

function createRenderer(localGridOverride) {
  let alignedCalls = 0;
  let strokes = 0;
  class Path2D {
    moveTo() {}
    lineTo() {}
  }
  const context = vm.createContext({
    localGridOverride,
    drawAlignedSurfaceGrid: () => alignedCalls++,
    Path2D,
    ctx: { save() {}, restore() {}, stroke() { strokes++; } },
    gridStrokeColor: () => '#ffff00',
    dimensions: () => [3, 2, 1],
    point: (x, y, z) => [x, y, z],
  });
  vm.runInContext(source.slice(start, end), context);
  return {
    draw: context.drawVolumeGrid,
    alignedCalls: () => alignedCalls,
    strokes: () => strokes,
  };
}

test('held grid does not draw a second aligned grid through the volume helper', () => {
  const renderer = createRenderer(true);
  renderer.draw({ p: { x: 0, y: 0 }, z: 1 }, new Map());
  assert.equal(renderer.alignedCalls(), 0);
  assert.equal(renderer.strokes(), 0);
});

test('regular volume grids still draw through the standard helper', () => {
  const renderer = createRenderer(false);
  renderer.draw({ p: { x: 0, y: 0 }, z: 1 }, new Map());
  assert.equal(renderer.alignedCalls(), 0);
  assert.equal(renderer.strokes(), 1);
});

test('held-grid floor patch outlines are omitted while ordinary grid styling remains', () => {
  const start = source.indexOf('function groundPatchGridStroke(){');
  const end = source.indexOf('\nfunction drawAlignedSurfaceGrid(', start);
  assert.ok(start >= 0 && end > start, 'ground patch stroke helper is present');
  const evaluate = (localGridOverride, visible = true) => {
    const context = vm.createContext({
      localGridOverride,
      gridVisible: () => visible,
      gridOpacity: () => 0.65,
      gridStrokeColor: () => '#70faffa6',
    });
    vm.runInContext(source.slice(start, end), context);
    return context.groundPatchGridStroke();
  };
  assert.equal(evaluate(true), null);
  assert.equal(evaluate(false), '#70faffa6');
  assert.equal(evaluate(false, false), null);
});
