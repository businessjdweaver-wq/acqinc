const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-engine.js'), 'utf8');
const seed = source.slice(source.indexOf('function terrainThemeSeed('), source.indexOf('function caveCeiling('));
const geometry = source.slice(source.indexOf('function formationSize('), source.indexOf('function formationDiameter('));
const { boulderGeometry, boulderSizeFields, validBoulderSize } = vm.runInNewContext(
  seed + geometry + '\n({ boulderGeometry, boulderSizeFields, validBoulderSize })',
  {
    types: { column: ['Round column', .5, .5, 3] },
    terrainShapeDefaults: { rockHeight: 50, rockDiameter: 55, rockBulb: 55, rockCrannies: 55 },
  },
);

const rock = { x: 17.25, y: 17.25, z: 2.25 };
const horizontalPoints = rings => rings.flat().map(([x, y]) => [x, y]);

test('boulder diameter and height scale independently from a legacy rock', () => {
  const legacy = boulderGeometry(rock, { rockCrannies: 100 });
  const widened = boulderGeometry(rock, { rockCrannies: 100, rockDiameterFt: 60 });
  const raised = boulderGeometry(rock, { rockCrannies: 100, rockHeightFt: 40 });

  assert.equal(legacy.top, widened.top);
  assert.deepEqual(horizontalPoints(legacy.rings), horizontalPoints(raised.rings));
  assert.equal(raised.top - rock.z, 8);
});

test('a 60-foot boulder uses the bounds of the rendered mesh', () => {
  const { rings, bounds } = boulderGeometry(rock, { rockDiameterFt: 60, rockHeightFt: 40, rockCrannies: 100 });
  const xs = rings.flat().map(([x]) => x);
  const ys = rings.flat().map(([, y]) => y);
  const [left, near, right, far, base, top] = bounds;

  assert.equal(left, Math.min(...xs));
  assert.equal(right, Math.max(...xs));
  assert.equal(near, Math.min(...ys));
  assert.equal(far, Math.max(...ys));
  assert.ok(Math.abs(Math.max(right - left, far - near) * 5 - 60) < 1e-10);
  assert.equal(top - base, 8);
});

test('size limits and landing height increments are shared by persistence paths', () => {
  const [[,,diameterMin, diameterMax, diameterStep], [,,heightMin, heightMax, heightStep]] = boulderSizeFields;

  assert.ok(validBoulderSize(60, diameterMin, diameterMax, diameterStep));
  assert.ok(!validBoulderSize(60.1, diameterMin, diameterMax, diameterStep));
  assert.ok(validBoulderSize(40, heightMin, heightMax, heightStep));
  assert.ok(!validBoulderSize(41.25, heightMin, heightMax, heightStep));
  assert.ok(!validBoulderSize(39.9, heightMin, heightMax, heightStep));
});
