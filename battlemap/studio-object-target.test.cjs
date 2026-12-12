const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const interactions = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');

function extract(source, declaration, nextDeclaration) {
  const start = source.indexOf(declaration);
  const end = source.indexOf(nextDeclaration, start);
  assert.ok(start >= 0 && end > start, `expected ${declaration}`);
  return source.slice(start, end);
}

test('point facing uses map coordinates and rejects a zero-length direction', () => {
  const source = extract(engine, 'function facingForPoint(', 'function trackedTarget(');
  const context = {
    basePoint: actor => [actor.x + actor.size / 2, actor.y + actor.size / 2],
    facingForHeading: heading => Math.round(heading * 180 / Math.PI),
    Math,
  };
  vm.runInNewContext(source, context);
  const actor = { x: 4, y: 6, size: 2, facing: 45 };
  assert.equal(context.facingForPoint(actor, [5, 7, 0]), undefined);
  assert.equal(context.facingForPoint(actor, [5, 8, 0]), 90);
  assert.equal(context.facingForPoint(actor, [4, 7, 0]), 180);
});

test('target workflow keeps standee tracking and uses authorized face direction for map points', () => {
  const workflow = extract(interactions, 'async function applyFacingTarget(', "el('moveFaceToward')");
  assert.match(workflow, /target\?\.type==='standee'/);
  assert.match(workflow, /customizeRoomObject\(actor,'target',target\.roomId\)/);
  assert.match(workflow, /const point=measurePoint\(x,y,hitFace\)/);
  assert.match(workflow, /customizeRoomObject\(actor,'face_direction',facing\)/);
  assert.match(workflow, /delete actor\.targetRoomId;delete actor\.targetId/);
  assert.doesNotMatch(workflow, /'hp'|'damage'/);
  assert.match(engine, /applyFacingTarget\(downFace\?\?hit\(x,y,null,false,null,true\),x,y\)/);
});

test('DM reconciliation adopts a player facing update and clears old tracking', () => {
  const sync = fs.readFileSync(path.join(__dirname, 'studio-room-sync.js'), 'utf8');
  const context = { canonicalSceneValue: JSON.stringify, structuredClone };
  vm.runInNewContext(extract(sync, 'function mergeRoomToken(', 'function mergeRoomPathDoorState('), context);
  const prior = { x: 1, y: 2, z: 0, facing: 20, targetId: 'old', targetRoomId: 'old-room' };
  const remote = { x: 1, y: 2, z: 0, facing: 110 };
  const local = { ...prior };
  context.mergeRoomToken(local, prior, remote);
  assert.deepEqual(local, remote);

  const pendingDmTurn = { ...prior, facing: 180 };
  context.mergeRoomToken(pendingDmTurn, prior, remote);
  assert.equal(pendingDmTurn.facing, 180);
});
