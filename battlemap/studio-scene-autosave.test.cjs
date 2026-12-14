const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('./studio-interactions.js'), 'utf8');

function extractAsyncFunction(name, text = source) {
 const start = text.indexOf(`async function ${name}(`);
 assert.notEqual(start, -1, `missing async function ${name}`);
 const open = text.indexOf('{', start);
 let depth = 0;
 let quote = null;
 let lineComment = false;
 let blockComment = false;
 let escape = false;
 for (let i = open; i < text.length; i++) {
  const char = text[i], next = text[i + 1];
  if (lineComment) { if (char === '\n') lineComment = false; continue; }
  if (blockComment) { if (char === '*' && next === '/') { blockComment = false; i++; } continue; }
  if (quote) {
   if (escape) { escape = false; continue; }
   if (char === '\\') { escape = true; continue; }
   if (char === quote) quote = null;
   continue;
  }
  if (char === '/' && next === '/') { lineComment = true; i++; continue; }
  if (char === '/' && next === '*') { blockComment = true; i++; continue; }
  if (char === '"' || char === "'" || char === '`') { quote = char; continue; }
  if (char === '{') depth++;
  if (char === '}' && --depth === 0) return text.slice(start, i + 1);
 }
 throw new Error(`unterminated ${name}`);
}

function makeHarness({
 sceneMap = { pieces: [], tokens: [], areas: [], view: {} },
 currentMap = sceneMap,
 gm = true,
 attached = true,
 active = false,
 rpcResult = { catalogVersion: 2, revision: 9, changed: true },
 rpcError = null,
 rpcMutation = null,
} = {}) {
 const calls = [];
 const messages = [];
 const scheduled = [];
 const errors = [];
 const scene = { id: 'scene-a', name: 'Scene A', map: structuredClone(sceneMap) };
 const context = vm.createContext({
  console: { error(...values) { errors.push(values.map(String).join(' ')); } },
  structuredClone,
  clearTimeout() {},
  setTimeout() { return 1; },
  roomProfile: { gm, token: 'gm-ticket' },
  currentSceneId: 'scene-a',
  roomDraftAttached: attached,
  recoveryReady: true,
  roomState: { active, sceneId: 'scene-a' },
  roomRevision: 4,
  roomBaseline: { tokens: [], pieces: [], areas: [] },
  roomPatchBusy: false,
  roomPatchPending: false,
  sceneAutosaveBusy: false,
  sceneAutosaveFailures: 0,
  sceneAutosaveFailureFingerprint: null,
  sceneAutosaveAgain: false,
  sceneAutosaveTimer: null,
  sceneAutosaveGeneration: 0,
  savingScenes: false,
  workspaceQueue: Promise.resolve(),
  workspaceVersions: new Map([['battlemap.scenes.v1', 1]]),
  scenesKey: 'battlemap.scenes.v1',
  scenes: [scene],
  pieces: structuredClone(currentMap.pieces || []),
  tokens: structuredClone(currentMap.tokens || []),
  areas: structuredClone(currentMap.areas || []),
  savePanelView: () => structuredClone(currentMap.view || {}),
  roomSnapshot: () => structuredClone(currentMap),
  sceneDelta: () => [],
  roomRpc: async (name, args) => {
   calls.push({ name, args });
   if (rpcMutation) rpcMutation(context);
   if (rpcError) throw rpcError;
   return rpcResult;
  },
  storeValue: async () => {},
  renderScenes() {},
  el: () => ({ open: false }),
  message: value => messages.push(value),
  scheduleSceneAutosave(delay) { scheduled.push(delay); },
 });
 vm.runInContext(extractAsyncFunction('flushSceneAutosave'), context);
 return { context, calls, messages, scheduled, errors, scene };
}

test('three DM moves, one HP update, and three remote moves send compact patches without scene loads', async t => {
 const before = {
  pieces: [{ roomId: 'wall', points: Array.from({ length: 1200 }, (_, i) => [i, i + 1]) }],
  tokens: [{ roomId: 'hero', x: 1, hp: 10, conditions: [], miniature: { paint: { triangles: 'large paint payload' } } }],
  areas: [{ roomId: 'door', shape: 'door', open: false }], view: { zoom: 1 },
 };
 const updates = [
  map => { map.tokens[0].x = 2; },
  map => { map.tokens[0].x = 3; },
  map => { map.tokens[0].x = 4; },
  map => { map.tokens[0].hp = 8; },
  map => { map.tokens[0].x = 5; },
  map => { map.tokens[0].x = 6; },
  map => { map.tokens[0].x = 7; },
 ];
 const legacyLoadResponseBytes = Buffer.byteLength(JSON.stringify({ scene: before, revision: 1, archivedSceneText: 'x'.repeat(613 * 1024) }));
 const legacySaveResponseBytes = Buffer.byteLength(JSON.stringify({ catalogVersion: 2, saved: true, acknowledgement: 'x'.repeat(760) }));
 const legacyResponseCount = updates.length * 2;
 const legacyResponseBytes = updates.length * (legacyLoadResponseBytes + legacySaveResponseBytes);
 let totalNewResponseBytes = 0;
 let totalRequestBytes = 0;
 let lastChanges = [];
 for (const update of updates) {
  const after = structuredClone(before);
  update(after);
  const { context, calls } = makeHarness({
   sceneMap: before,
   currentMap: after,
   rpcResult: { catalogVersion: 2, revision: 9, changed: true },
  });
  assert.equal(await context.flushSceneAutosave(), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'saved_scene_autosave');
  assert.equal(calls[0].args.ticket, 'gm-ticket');
  assert.equal(calls[0].args.requested_scene, 'scene-a');
  assert.ok(Array.isArray(calls[0].args.changes));
  assert.equal(calls[0].args.live_revision, 4);
  assert.equal(calls[0].args.changes.length, 1);
  assert.equal(calls[0].args.changes[0].roomId, 'hero');
  assert.equal(calls[0].args.changes[0].path[0], 'tokens');
  assert.equal(calls[0].args.changes[0].path.length, 3);
  const encodedRequest = JSON.stringify(calls[0].args);
  lastChanges = calls[0].args.changes;
  totalRequestBytes += Buffer.byteLength(encodedRequest);
  totalNewResponseBytes += Buffer.byteLength(JSON.stringify({ catalogVersion: 2, revision: 9, changed: true }));
  assert.ok(!encodedRequest.includes('large paint payload'));
 }
 assert.equal(totalNewResponseBytes, 7 * Buffer.byteLength(JSON.stringify({ catalogVersion: 2, revision: 9, changed: true })));
 assert.ok(totalNewResponseBytes / 7 < 2_000);
 assert.ok(totalRequestBytes / 7 < 5_000, `synthetic request mean was ${Math.round(totalRequestBytes / 7)} bytes, paths ${JSON.stringify(lastChanges.map(change => change.path))}`);
 assert.equal(legacyResponseCount, 14);
 assert.ok(legacyResponseBytes > 7 * 613 * 1024);
 t.diagnostic(JSON.stringify({
  fixtureOnly: true,
  updates: updates.length,
  legacyResponseCount,
  legacyResponseBytes,
  legacyApproximateAverageBytesPerUpdate: Math.round(legacyResponseBytes / updates.length),
  optimizedResponseCount: updates.length,
  optimizedResponseBytes: totalNewResponseBytes,
  optimizedAverageRequestBytes: Math.round(totalRequestBytes / updates.length),
 }));
});

test('autosave requires a catalog acknowledgment and reports conflicts while retaining the draft', async () => {
 for (const options of [
  { rpcResult: null },
  { rpcResult: { revision: 9 } },
  { rpcError: Object.assign(new Error('Scene revision conflict'), { kind: 'conflict' }) },
 ]) {
  const oldMap = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
  const newMap = structuredClone(oldMap);
  newMap.tokens[0].hp = 9;
  const { context, messages, scene } = makeHarness({ ...options, sceneMap: oldMap, currentMap: newMap });
  assert.equal(await context.flushSceneAutosave(), false);
  assert.equal(scene.map.tokens[0].hp, 10);
  assert.ok(messages.some(message => message.includes('autosave failed')));
 }
});

test('stale live revisions retry, while permanent conflicts do not retry automatically', async () => {
 const oldMap = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const newMap = structuredClone(oldMap);
 newMap.tokens[0].hp = 9;
 const transient = makeHarness({
  sceneMap: oldMap,
  currentMap: newMap,
  rpcError: Object.assign(new Error('The live scene revision changed. Try autosave again.'), { kind: 'conflict', transient: true }),
 });
 assert.equal(await transient.context.flushSceneAutosave(), false);
 assert.equal(transient.calls[0].args.live_revision, 4);
 assert.deepEqual(transient.scheduled, [1200]);

 const permanent = makeHarness({
  sceneMap: oldMap,
  currentMap: newMap,
  rpcError: Object.assign(new Error('Saved scene changed on another device. Reload before saving.'), { kind: 'conflict', transient: true }),
 });
 assert.equal(await permanent.context.flushSceneAutosave(), false);
 assert.deepEqual(permanent.scheduled, []);
});

test('a live revision change during the RPC schedules a fresh snapshot', async () => {
 const oldMap = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const newMap = structuredClone(oldMap);
 newMap.tokens[0].hp = 9;
 const run = makeHarness({
  sceneMap: oldMap,
  currentMap: newMap,
  rpcMutation: context => { context.roomRevision = 5; },
 });
 assert.equal(await run.context.flushSceneAutosave(), true, run.errors.join('; '));
 assert.equal(run.calls[0].args.live_revision, 4);
 assert.deepEqual(run.scheduled, [250]);
});

test('autosave snapshots the map and live revision after the workspace queue settles', async () => {
 const map = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const { context, calls } = makeHarness({ sceneMap: map });
 let release;
 context.workspaceQueue = new Promise(resolve => { release = resolve; });
 const saved = context.flushSceneAutosave();
 context.tokens[0].hp = 8;
 context.roomRevision = 6;
 release();
 assert.equal(await saved, true);
 assert.equal(calls[0].args.live_revision, 6);
 assert.equal(calls[0].args.changes[0].after, 8);
});

test('a scene switch waits for the current saved scene', async () => {
 const syncSource = fs.readFileSync(require.resolve('./studio-room-sync.js'), 'utf8');
 const events = [];
 const context = vm.createContext({
  roomProfile: { gm: true, token: 'gm-ticket' },
  roomDraftAttached: true,
  currentSceneId: 'scene-a',
  roomState: { sceneId: 'scene-a' },
  startingRoomScene: false,
  roomPatchBusy: false,
  roomPatchPending: false,
  roomPollTask: null,
  outboundRoom: Promise.resolve(),
  scenes: [],
  flushRoomPatch: async () => {},
  flushOrPreserveDetachedDraft: async () => { events.push('save'); return false; },
  roomRpc: async name => { events.push(name); },
  viewRoomScene: id => { context.currentSceneId = id; },
  pollRoom: async () => true,
  el: () => ({ open: false }),
  message: () => {},
 });
 vm.runInContext(extractAsyncFunction('startRoomScene', syncSource), context);
 assert.equal(await context.startRoomScene('open', { id: 'scene-b' }), false);
 assert.deepEqual(events, ['save']);
 context.flushOrPreserveDetachedDraft = async () => { events.push('save'); return true; };
 assert.equal(await context.startRoomScene('open', { id: 'scene-b' }), true);
 assert.deepEqual(events, ['save', 'save', 'test_open']);
});

test('an already-applied retry acknowledgment succeeds without another full-scene load', async () => {
 const before = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const after = structuredClone(before);
 after.tokens[0].hp = 9;
 const { context, calls } = makeHarness({ sceneMap: before, currentMap: after, rpcResult: { catalogVersion: 2, revision: 9, changed: false, alreadyApplied: true } });
 assert.equal(await context.flushSceneAutosave(), true);
 assert.equal(calls.length, 1);
 assert.equal(calls[0].name, 'saved_scene_autosave');
});

test('conditions and door state produce narrow field patches while retaining other saved fields', async () => {
 const before = {
  pieces: [{ roomId: 'statue', points: [[0, 0], [1, 1]], texture: 'granite' }],
  tokens: [{ roomId: 'hero', hp: 10, conditions: [] }],
  areas: [{ roomId: 'door', shape: 'door', open: false, locked: true }],
  view: { zoom: 1 },
 };
 const after = structuredClone(before);
 after.tokens[0].conditions = ['poisoned'];
 after.areas[0].open = true;
 const run = makeHarness({ sceneMap: before, currentMap: after });
 assert.equal(await run.context.flushSceneAutosave(), true, run.errors.join('; '));
 const changes = run.calls[0].args.changes;
 assert.deepEqual(Array.from(changes, change => Array.from(change.path)), [
  ['tokens', '0', 'conditions'],
  ['areas', '0', 'open'],
 ]);
 assert.deepEqual(Array.from(changes, change => change.roomId), ['hero', 'door']);
 assert.ok(changes.every(change => !Object.hasOwn(change, 'after') || typeof change.after === 'string' || Array.isArray(change.after) || typeof change.after === 'boolean'));
});

test('player and detached drafts do not start catalog persistence', async () => {
 const map = { pieces: [], tokens: [{ roomId: 'hero', hp: 9 }], areas: [], view: {} };
 for (const options of [{ gm: false }, { attached: false }]) {
  const { context, calls } = makeHarness({ ...options, sceneMap: { ...map, tokens: [{ roomId: 'hero', hp: 10 }] }, currentMap: map });
  assert.equal(await context.flushSceneAutosave(), true);
  assert.equal(calls.length, 0);
 }
});
