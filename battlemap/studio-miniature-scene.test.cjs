const test = require('node:test');
const assert = require('node:assert/strict');
const miniatureScene = require('./studio-miniature-scene.js');

const assetRef = 'a'.repeat(64);

test('serializes only JSON-safe appearance metadata for scene snapshots', () => {
 const localFile = new Blob(['model bytes']);
 const assignment = {
  id: 'local-account-asset-key', enabled: true, scale: 1.25, scaleMode: 'height',
  facing: 15, rotation: [0, 90, 0], base: { shape: 'round', color: '#123456' },
  paint: { 12: '#abcdef' }, stlTarget: 200000, edgeStyle: 'cel',
  finishes: { material: 'gloss' }, file: localFile, workerAsset: { positions: new Float32Array([1, 2, 3]) },
  privateEditorState: 'omit me'
 };

 const result = miniatureScene.serialize(assignment, assetRef);
 const snapshot = JSON.parse(JSON.stringify({ tokens: [{ roomId: 'standee-1', miniature: result }] }));

 assert.equal(snapshot.tokens[0].miniature.assetRef, assetRef);
 assert.equal(snapshot.tokens[0].miniature.version, 1);
 assert.equal(snapshot.tokens[0].miniature.paint[12], '#abcdef');
 assert.equal(snapshot.tokens[0].miniature.stlTarget, 200000);
 assert.equal(snapshot.tokens[0].miniature.finishes.material, 'gloss');
 assert.equal('id' in snapshot.tokens[0].miniature, false);
 assert.equal('file' in snapshot.tokens[0].miniature, false);
 assert.equal('workerAsset' in snapshot.tokens[0].miniature, false);
 assert.equal('privateEditorState' in snapshot.tokens[0].miniature, false);
});

test('copies standee appearances without sharing nested paint or base data', () => {
 const source = {
  roomId: 'source',
  miniature: miniatureScene.serialize({
   enabled: true, paint: { 4: '#fedcba' }, base: { shape: 'square', ringColors: ['#111111'] }
  }, assetRef)
 };
 const duplicate = miniatureScene.copy(source);
 duplicate.miniature.paint[4] = '#000000';
 duplicate.miniature.base.ringColors[0] = '#ffffff';

 assert.equal(source.miniature.paint[4], '#fedcba');
 assert.equal(source.miniature.base.ringColors[0], '#111111');
 assert.equal(miniatureScene.fromToken(duplicate).paint[4], '#000000');
});

test('preserves disabled appearances and removes a cleared appearance', () => {
 const token = { roomId: 'standee-2', miniature: { old: true } };
 miniatureScene.apply(token, { enabled: false, scale: 1 }, assetRef);
 assert.equal(token.miniature.enabled, false);
 assert.equal(token.miniature.assetRef, assetRef);
 assert.equal(miniatureScene.serialize(null), null);

 miniatureScene.apply(token, null);
 assert.equal(Object.hasOwn(token, 'miniature'), false);
});
