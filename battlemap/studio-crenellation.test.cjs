const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-engine.js'), 'utf8');
const start = source.indexOf('function crenellationNotches(');
const end = source.indexOf("el('volumeSubtract').onclick", start);
assert.ok(start >= 0 && end > start, 'crenellation geometry and subtractor are present');
const helpers = vm.runInNewContext(`
function dimensions(p){const e=p.extents;return p.r%2?[e[1],e[0],e[2]]:e}
${source.slice(start, end)}
({crenellationNotches,crenellationCutVolumes,subtractVolume})
`);

test('repeating notches clip at the far edge and preserve the selected merlon rhythm', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.crenellationNotches(3, .5, .5, 0))), [
    { start: .5, end: 1 },
    { start: 1.5, end: 2 },
    { start: 2.5, end: 3 },
  ]);
});

test('short edges and partial end notches are clipped safely', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.crenellationNotches(.4, .5, .5, -.375))), [
    { start: .125, end: .4 },
  ]);
  assert.equal(helpers.crenellationNotches(.2, .5, .5, 0).length, 0);
});

test('cut depth and inset produce real rectangular volumes on all four edges', () => {
  const block = { type: 'volume', x: 2, y: 3, z: 1, extents: [4, 2, 2], r: 0 };
  const settings = { merlon: .25, gap: .25, offset: 0, depth: .5, inset: .25 };
  for (let edge = 0; edge < 4; edge++) {
    const cuts = [];
    const result = helpers.crenellationCutVolumes(block, edge, settings, (piece, offset, size) => {
      cuts.push({ offset, size });
      return [piece];
    });
    assert.equal(result.notchCount, edge < 2 ? 4 : 8);
    assert.equal(cuts.length, edge < 2 ? 4 : 8);
    assert.deepEqual(JSON.parse(JSON.stringify(cuts[0].offset)), edge === 0 ? [0, .25, 1.5] :
      edge === 1 ? [3.75, .25, 1.5] : edge === 2 ? [.25, 0, 1.5] : [.25, 1.75, 1.5]);
    assert.deepEqual(JSON.parse(JSON.stringify(cuts[0].size)), edge < 2 ? [.25, .25, .5] : [.25, .25, .5]);
  }
});

test('quarter-turn blocks map their world-space edge lengths correctly', () => {
  const block = { type: 'volume', x: 0, y: 0, z: 0, extents: [2, 4, 2], r: 1 };
  const calls = [];
  const result = helpers.crenellationCutVolumes(block, 0,
    { merlon: .5, gap: .5, offset: 0, depth: .5, inset: .25 },
    (piece, offset, size) => { calls.push({ offset, size }); return [piece]; });
  assert.equal(result.notchCount, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].offset)), [0, .5, 1.5]);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].size)), [.25, .5, .5]);
});

test('unsupported shaped and rotated volumes are rejected without changing them', () => {
  const base = { type: 'volume', extents: [4, 2, 2], x: 0, y: 0, z: 0 };
  const settings = { merlon: .5, gap: .5, offset: 0, depth: .5, inset: .25 };
  for (const block of [
    { ...base, form: 'cylinder' },
    { ...base, cuts: [{ kind: 'chamfer' }] },
    { ...base, terrainYaw: 15 },
    { ...base, terrainShape: { kind: 'custom' } },
  ]) assert.equal(helpers.crenellationCutVolumes(block, 0, settings, () => []), null);
});

test('excessive notch counts are capped before subtraction', () => {
  let calls = 0;
  const result = helpers.crenellationCutVolumes(
    { type: 'volume', extents: [100, 1, 1], x: 0, y: 0, z: 0 },
    2,
    { merlon: .01, gap: .01, offset: 0, depth: .25, inset: .125 },
    () => { calls++; return []; },
  );
  assert.equal(result, null);
  assert.equal(calls, 0);
});

test('subtraction fragments retain material and survive JSON persistence', () => {
  const block = {
    type: 'volume', x: 0, y: 0, z: 0, extents: [2, 1, 1], r: 0,
    wash: ['red', null, null, null, null],
    surfaceTextures: ['stone', null, null, null, null],
  };
  const remaining = helpers.subtractVolume(block, [0, 0, .5], [.25, .5, .5]);
  assert.ok(remaining.length > 0);
  assert.ok(remaining.every(piece => piece.wash === block.wash && piece.surfaceTextures === block.surfaceTextures));
  const roundTrip = JSON.parse(JSON.stringify(remaining));
  assert.deepEqual(roundTrip[0].wash, block.wash);
  assert.deepEqual(roundTrip[0].surfaceTextures, block.surfaceTextures);
});

test('existing box cutter subtraction remains the shared volume subtractor', () => {
  assert.match(source, /el\('cutApply'\)\.onclick[\s\S]*?subtractVolume\(target/);
  assert.match(source, /el\('volumeSubtract'\)\.onclick=\(\)=>startBoxCutter\(false\)/);
});
