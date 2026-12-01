const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-engine.js'), 'utf8');
const start = source.indexOf('const naturalTerrainMaterials=');
const end = source.indexOf('function naturalTerrainTop', start);
assert.ok(start >= 0 && end > start, 'natural terrain material helpers are present');
const helpers = vm.runInNewContext(`${source.slice(start, end)}\n({naturalTerrainSettings,naturalTerrainSideColor})`);

test('natural terrain settings supply bounded defaults and accept custom colors', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.naturalTerrainSettings({
    terrainNatural: { material: 'moss' },
  }))), {
    material: 'moss',
    color: '#536d48',
    textureScale: 1,
    variation: 15,
  });

  assert.deepEqual(JSON.parse(JSON.stringify(helpers.naturalTerrainSettings({
    terrainNatural: {
      material: 'rock',
      color: '#aabbcc',
      textureScale: 2.5,
      variation: 80,
    },
  }))), {
    material: 'rock',
    color: '#aabbcc',
    textureScale: 2.5,
    variation: 80,
  });
});

test('natural side color variation is stable and keeps masonry fallback', () => {
  const piece = { x: 8, y: 12, z: 1, terrainNatural: { material: 'earth', variation: 30 } };
  const first = helpers.naturalTerrainSideColor(piece, '#62615c', 2);
  assert.match(first, /^#[0-9a-f]{6}$/i);
  assert.equal(helpers.naturalTerrainSideColor(piece, '#62615c', 2), first);
  assert.equal(helpers.naturalTerrainSideColor({ x: 8 }, '#62615c'), '#62615c');
});
