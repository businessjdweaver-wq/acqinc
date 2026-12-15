const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-room-sync.js'), 'utf8');

function loadFunction(name, nextName, state) {
 const start = source.indexOf('async function '+name+'(');
 const end = source.indexOf('\nfunction '+nextName+'(', start);
 assert.ok(start >= 0 && end > start);
 vm.runInContext(source.slice(start, end), vm.createContext(state));
 return state[name];
}

test('autosave distinguishes retryable live revision conflicts from catalog conflicts', async () => {
 const state = {
  sceneActionNames: new Set(), roomApi: 'https://example.test/room_', roomKey: 'test-key',
  AbortSignal, roomProblem: (message, kind, transient = false) => Object.assign(Error(message), { kind, transient }),
 };
 const rpc = loadFunction('roomRpc', 'roomOptions', state);
 for (const [error, kind, transient] of [
  ['The live scene revision changed. Try autosave again.', 'live_revision', true],
  ['Saved scene changed on another device. Reload before saving.', 'catalog_conflict', false],
 ]) {
  state.fetch = async () => ({ ok: true, json: async () => ({ error }) });
  await assert.rejects(rpc('saved_scene_autosave', {}), { message: error, kind, transient });
 }
});

test('a room patch stays pending through an older poll and its post-publish acknowledgment', async () => {
 let finishOlderPoll, finishAcknowledgment;
 const olderPoll = new Promise(resolve => { finishOlderPoll = resolve; });
 const acknowledgment = new Promise(resolve => { finishAcknowledgment = resolve; });
 const baseline = { tokens: [], areas: [{ roomId: 'wall', material: 'wood' }] };
 const changes = [{ bucket: 'areas', id: 'wall', item: { roomId: 'wall', material: 'iron' } }];
 const calls = [];
 const state = {
  roomProfile: { gm: true, token: 'ticket' }, roomDraftAttached: true,
  roomState: { sceneId: 'room' }, currentSceneId: 'room', roomBaseline: baseline,
  roomRevision: 4, roomRetryAt: 0, roomPatchBusy: false, roomPatchPending: false,
  roomPatchFailures: 0, gmAmbientPending: null, roomPollTask: olderPoll, roomPatchAcknowledged: null,
  navigator: { onLine: true }, roomSnapshot: () => ({}), sceneDelta: () => state.roomRevision===4?changes:[],
  inheritStandeeOwners: async () => {},
  roomRpc: async (name, args) => { calls.push(name); assert.equal(args.requested_scene, 'room'); assert.equal(args.payload.revision, 4); },
  pollRoom: () => { calls.push('sync'); return acknowledgment; },
  scheduleSceneAutosave: () => { calls.push('autosave'); assert.equal(state.roomRevision, 5); },
  scheduleRoomPatch: () => {},
 };
 const flush = loadFunction('flushRoomPatch', 'publishRoom', state);
 const pending = flush();
 await new Promise(setImmediate);
 assert.deepEqual(calls, ['publish']);
 assert.equal(state.roomPatchBusy, true);
 assert.equal(state.roomPatchPending, true);
 assert.equal(baseline.areas[0].material, 'wood');
 finishOlderPoll(true);
 await new Promise(setImmediate);
 assert.deepEqual(calls, ['publish', 'sync']);
 assert.equal(state.roomPatchBusy, true);
 state.roomRevision = 5;
 finishAcknowledgment(true);
 await pending;
 assert.deepEqual(calls, ['publish', 'sync', 'autosave']);
 assert.equal(state.roomPatchBusy, false);
 assert.equal(state.roomPatchPending, false);
});

test('lighting-only patches preserve map geometry and count toward the shared revision', () => {
 const context=vm.createContext({structuredClone});
 const helpers=source.slice(source.indexOf('function canonicalSceneValue('),source.indexOf('function applySceneChange('));
 const continuity=source.slice(source.indexOf('function hasCompleteRoomDeltas('),source.indexOf('function reconcileRoomPatchSnapshot('));
 vm.runInContext(helpers+continuity,context);
 const prior={roomId:'appearance',shape:'appearance',appearance:{ambient:{level:1},fogOfWar:true,wallPaths:[{id:'wall'}]}};
 const local=structuredClone(prior);
 const next=structuredClone(prior);
 next.appearance.ambient.level=2;
 const settings=JSON.parse(JSON.stringify(context.compactAppearanceSettings(prior,next)));
 assert.deepEqual(settings,{ambient:{level:2}});
 const event={kind:'lighting',body:{revision:5,areaId:'appearance',settings}};
 assert.equal(context.hasCompleteRoomDeltas({revision:5,events:[event]},4),true);
 assert.equal(context.hasCompleteRoomDeltas({revision:5,events:[]},4),false);
 context.mergeRoomLightingSettings(local,prior,settings);
 assert.equal(local.appearance.ambient.level,2);
 assert.deepEqual(local.appearance.wallPaths,[{id:'wall'}]);
 assert.equal(local.appearance.fogOfWar,true);
 local.appearance.ambient.level=3;
 context.mergeRoomLightingSettings(local,next,{ambient:{level:4}});
 assert.equal(local.appearance.ambient.level,3,'a later local change stays pending');
 next.appearance.wallPaths[0].id='other-wall';
 assert.equal(context.compactAppearanceSettings(prior,next),null);
});

test('a gap snapshot uses the accepted room patch as its merge base', () => {
 const baseline = { areas: [{ roomId: 'door', open: true }] };
 const change = { bucket: 'areas', id: 'door', item: { roomId: 'door', open: false } };
 const state = vm.createContext({
  roomProfile: { token: 'ticket' }, roomRevision: 4, roomBaseline: baseline,
  roomPatchAcknowledged: { ticket: 'ticket', sceneId: 'room', baseline, revision: 4, changes: [change] },
  applySceneChange: (scene, delta) => { scene.areas[0] = delta.item; },
 });
 const start = source.indexOf('function reconcileRoomPatchSnapshot(');
 const end = source.indexOf('\nlet roomPollTask', start);
 assert.ok(start >= 0 && end > start);
 vm.runInContext(source.slice(start, end), state);
 state.reconcileRoomPatchSnapshot({ sceneId: 'room', revision: 4 });
 assert.equal(baseline.areas[0].open, true);
 state.reconcileRoomPatchSnapshot({ sceneId: 'room', revision: 6, scene: { areas: [{ roomId: 'door', open: true }] } });
 assert.equal(baseline.areas[0].open, false);
 assert.equal(state.roomPatchAcknowledged, null);
});

test('conflict recovery reuses an advancing poll and rejects stale or different scenes', async () => {
 let finishPoll;
 let reads = 0;
 const poll = new Promise(resolve => { finishPoll = resolve; });
 const state = {
  roomProfile: { gm: true, token: 'ticket' }, roomDraftAttached: true,
  roomState: { sceneId: 'room' }, currentSceneId: 'room', requestedRoomScene: 'room',
  roomBaseline: {}, roomRevision: 4, roomPollTask: poll, restoreActiveRoom: false,
  pollRoom: async () => { reads++; return true; },
 };
 const recover = loadFunction('recoverSceneAutosaveRevision', 'isDungeonRunScene', state);
 const conflict = { ticket: 'ticket', sceneId: 'room', revision: 4 };
 const pending = recover(conflict);
 state.roomRevision = 5;
 state.roomPollTask = null;
 finishPoll(true);
 assert.equal(await pending, true);
 assert.equal(reads, 0);
 assert.equal(await recover({ ...conflict, revision: 5 }), false);
 assert.equal(reads, 1);
 state.requestedRoomScene = 'next';
 assert.equal(await recover(conflict), false);
 assert.equal(reads, 1);
});
