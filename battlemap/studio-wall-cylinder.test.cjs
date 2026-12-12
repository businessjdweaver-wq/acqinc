const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const interactions = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');

function functionBlock(source, startName, endName) {
  const start = source.indexOf('function ' + startName + '(');
  const end = source.indexOf('function ' + endName + '(', start + 1);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}

const geometry = { areaSizes: { cone: 15, wall: 10, wallRing: 10, cylinder: 5 }, tokens: [] };
vm.runInNewContext(functionBlock(engine, 'effectiveArea', 'visibleStandeeAura'), geometry);
vm.runInNewContext(functionBlock(interactions, 'spellAreaFootprint', 'areaOutline'), geometry);
const standee = (x, y, z = 0) => ({ x, y, z, size: 1 });
const covers = (template, token) => geometry.areaCoversStandee(template, token);
const fireAffects = (template, token) => geometry.wallFireAffectsStandee(template, token);

test('a cylinder has independent radius, base elevation and height', () => {
  const cylinder = { shape: 'cylinder', origin: [8.5, 8.5, 2], size: 1, height: 20, angle: 0 };
  assert.equal(covers(cylinder, standee(8, 8, 19)), true);
  assert.equal(covers(cylinder, standee(8, 8, 22)), false);
  assert.equal(covers(cylinder, standee(8, 8, 0)), false);
  assert.equal(covers(cylinder, standee(10, 8, 19)), false);
});

test('a thin wall intersects standee spaces along its rotated footprint', () => {
  const wall = { shape: 'wall', origin: [3.5, 2.5, 0], size: 2, height: 2, width: 1 / 240, angle: Math.PI / 2 };
  assert.equal(covers(wall, standee(3, 3)), true);
  assert.equal(covers(wall, standee(4, 3)), false);
  assert.equal(covers(wall, standee(3, 5)), false);
  assert.equal(covers(wall, standee(3, 3, 2)), false);
});

test('a ring wall leaves the center empty and preserves its outside radius', () => {
  const ring = { shape: 'wallRing', origin: [6.5, 6.5, 0], size: 2, height: 4, width: 0.2, angle: 0 };
  assert.equal(covers(ring, standee(6, 6)), false);
  assert.equal(covers(ring, standee(8, 6)), true);
  assert.equal(covers(ring, standee(9, 6)), false);
  const [outside, inside] = geometry.spellAreaFootprint(ring);
  assert.equal(outside[0][0], 2);
  assert.equal(inside[0][0], 1.8);
});


test('wall fire covers the wall and the selected adjacent side only', () => {
  const wall = { shape: 'wall', origin: [0, 0, 0], size: 4, height: 2, width: 0.2, angle: 0, wallEffect: 'fire', fireSide: 1 };
  assert.deepEqual(Array.from(geometry.wallFireFloorRange(wall)), [-0.1, 2.1]);
  assert.equal(fireAffects(wall, standee(1.5, 1.5)), true);
  assert.equal(fireAffects(wall, standee(1.5, -1.5)), false);
  assert.equal(fireAffects({ ...wall, fireSide: -1 }, standee(1.5, -1)), true);
  assert.equal(fireAffects(wall, standee(1.5, 0, 2)), false);
});

test('ring fire expands the selected radial side and clamps the inner edge', () => {
  const ring = { shape: 'wallRing', origin: [5.5, 5.5, 0], size: 2, width: 0.2, height: 3, wallEffect: 'fire', fireSide: -1 };
  assert.deepEqual(Array.from(geometry.wallFireFloorRange(ring)), [0, 2]);
  assert.equal(fireAffects(ring, standee(5, 5)), true);
  assert.equal(fireAffects({ ...ring, fireSide: 1 }, standee(8, 5)), true);
  assert.equal(fireAffects(ring, standee(8, 5)), false);
});
