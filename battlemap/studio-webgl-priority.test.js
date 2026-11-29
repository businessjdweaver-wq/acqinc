const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-webgl.js'), 'utf8');
const functionSource = source.match(/function orderStudioWebGLMiniatureCandidates\([\s\S]*?\n}/)?.[0];
assert.ok(functionSource, 'miniature priority helper is present');
const order = vm.runInNewContext(`(${functionSource})`);

test('controlled miniature is requested before nearby and distant models', () => {
  const focal = { id: 'controlled', xy: [100, 100] };
  const candidates = [
    { id: 'distant', xy: [500, 500] },
    { id: 'near-b', xy: [102, 100] },
    focal,
    { id: 'near-a', xy: [99, 100] },
  ];
  const result = Array.from(order(candidates, focal, token => token.xy, [0, 0]), token => token.id);
  assert.deepEqual(result, ['controlled', 'near-a', 'near-b', 'distant']);
});

test('viewport center supplies a stable order when no actor is controlled', () => {
  const candidates = [
    { id: 'far', xy: [30, 30] },
    { id: 'first-tie', xy: [1, 0] },
    { id: 'near', xy: [0, 0] },
    { id: 'second-tie', xy: [0, 1] },
  ];
  const result = Array.from(order(candidates, null, token => token.xy, [0, 0]), token => token.id);
  assert.deepEqual(result, ['near', 'first-tie', 'second-tie', 'far']);
});
