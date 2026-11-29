const assert = require('node:assert/strict');
const test = require('node:test');
const {validateManifest} = require('./tools/validate-dungeon-manifest.cjs');
const example = require('./examples/elven-sanctum.dungeon.json');

test('validates a five-map example with bidirectional links', () => {
  const manifest = structuredClone(example);
  assert.equal(manifest.maps.length, 5);
  assert.equal(manifest.connections.length, 4);
  assert.ok(manifest.connections.every(link => link.bidirectional));
  validateManifest(manifest);
  assert.deepEqual(manifest, example);
});

test('accepts catalog references only when present in the supplied catalog', () => {
  const manifest = structuredClone(example);
  delete manifest.maps[0].map;
  manifest.maps[0].sceneId = 'existing-scene';
  assert.throws(() => validateManifest(manifest), /scene was not found/);
  validateManifest(manifest, new Map([['existing-scene', true]]));
});

for (const [label, change, error] of [
  ['version', manifest => { manifest.version = 2; }, /unsupported version/],
  ['duplicate map', manifest => { manifest.maps.push(manifest.maps[0]); }, /duplicate ID/],
  ['missing start map', manifest => { manifest.start.mapId = 'absent'; }, /unknown map/],
  ['missing destination', manifest => { manifest.connections[0].to.entryId = 'absent'; }, /unknown entry/],
  ['invalid coordinate', manifest => { manifest.maps[0].entries[0].z = Infinity; }, /finite world coordinate/],
  ['invalid permission', manifest => { manifest.connections[0].gmOnly = 'false'; }, /expected a boolean/],
  ['malformed bundled map', manifest => { delete manifest.maps[0].map.tokens; }, /tokens: expected an array/],
  ['runtime payload', manifest => { manifest.actors = []; }, /unknown field/],
]) {
  test('rejects ' + label, () => {
    const manifest = structuredClone(example);
    change(manifest);
    const before = structuredClone(manifest);
    assert.throws(() => validateManifest(manifest), error);
    assert.deepEqual(manifest, before);
  });
}

test('resolves outgoing and reverse routes to the saved scene and correct entry', () => {
  const {routesFromMap} = require('./studio-dungeon-manifest.js');
  const manifest = structuredClone(example);
  const ids = new Map(manifest.maps.map(map => [map.id, 'saved-' + map.id]));
  assert.deepEqual(routesFromMap(manifest, 'grove', ids).map(route => [route.sceneId, route.entry.name]), [
    ['saved-gate', 'East approach'], ['saved-library', 'West approach'],
  ]);
  assert.equal(routesFromMap(manifest, 'bridge', ids).find(route => route.sceneId === 'saved-sanctum').locked, true);
  manifest.connections[0].bidirectional = false;
  assert.deepEqual(routesFromMap(manifest, 'grove', ids).map(route => route.sceneId), ['saved-library']);
});

test('chooses a separate folder for repeat dungeon imports, including nested folders', () => {
  const {nextDungeonFolder} = require('./studio-dungeon-manifest.js');
  assert.equal(nextDungeonFolder('Elven Sanctum', []), 'Elven Sanctum');
  assert.equal(nextDungeonFolder('Elven Sanctum', ['Elven Sanctum']), 'Elven Sanctum · Run 2');
  assert.equal(nextDungeonFolder('Elven Sanctum', ['Elven Sanctum/Archive', 'Elven Sanctum · Run 2']), 'Elven Sanctum · Run 3');
  assert.equal(nextDungeonFolder('x'.repeat(100), ['x'.repeat(100)]).length, 100);
});

test('groups tracked and older linked imports without adding referenced standalone maps', () => {
  const {listDungeonRuns} = require('./studio-dungeon-manifest.js');
  const scenes = [
    {id: 'a', folder: 'Sanctum', dungeonRoutes: [{sceneId: 'b'}, {sceneId: 'standalone'}]},
    {id: 'b', folder: 'Sanctum', dungeonRoutes: []},
    {id: 'standalone', folder: 'Sanctum'},
    {id: 'c', folder: 'Moved', dungeonRunId: 'second'},
    {id: 'd', folder: 'Sanctum', dungeonRunId: 'second'},
    {id: 'e', folder: 'Sanctum', dungeonRoutes: [{sceneId: 'c'}]},
  ];
  assert.deepEqual(listDungeonRuns(scenes).map(run => run.maps.map(scene => scene.id)), [
    ['c', 'd'], ['a', 'b'], ['e'],
  ]);
});
