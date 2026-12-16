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
 testPreview = false,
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
  roomState: { active, testPreview, sceneId: 'scene-a', activeSceneId: testPreview ? 'scene-b' : 'scene-a' },
  roomRevision: 4,
  roomBaseline: { tokens: [], pieces: [], areas: [] },
  roomPatchBusy: false,
  roomPatchPending: false,
  sceneAutosaveBusy: false,
  sceneAutosaveFailures: 0,
  sceneAutosaveRetryAt: 0,
  sceneAutosaveLiveConflict: null,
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
  roomSnapshot: () => structuredClone({
   pieces: context.pieces,
   tokens: context.tokens,
   areas: context.areas,
  }),
  sceneDelta: () => [],
  roomRpc: async (name, args) => {
   calls.push({ name, args });
   if (rpcMutation) rpcMutation(context);
   if (rpcError) throw rpcError;
   return rpcResult;
  },
  recoverSceneAutosaveRevision: async () => false,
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

const makeLiveRevisionConflict = () => Object.assign(
 new Error('The live scene revision changed. Try autosave again.'),
 { kind: 'live_revision', transient: true },
);

test('a stale live revision refreshes synchronization and rebuilds the terrain and token changes', async () => {
 const before = {
  pieces: [{ roomId: 'floor', height: 3 }],
  tokens: [{ roomId: 'hero', x: 1, hp: 10 }],
  areas: [{ roomId: 'appearance', shape: 'appearance', wallPaths: [{ id: 'wall', openings: [
   { kind: 'Door', material: 'Wood', doorStyle: 'single' },
  ] }] }],
  view: {},
 };
 const after = structuredClone(before);
 after.areas[0].wallPaths[0].openings[0].material = 'Iron';
 const { context, calls, messages, scheduled, errors } = makeHarness({ sceneMap: before, currentMap: after });
 const saveRpc = context.roomRpc;
 context.roomRpc = async (name, args) => {
  const result = await saveRpc(name, args);
  if (calls.length === 1) throw makeLiveRevisionConflict();
  return result;
 };
 const recovery = [];
 context.recoverSceneAutosaveRevision = async args => {
  recovery.push(args);
  context.roomRevision = 5;
  context.tokens[0].x = 2; // A remote move reconciled by room sync.
  context.pieces[0].height = 4; // A GM terrain edit while autosave is in flight.
  context.roomBaseline = context.roomSnapshot();
  return true;
 };
 assert.equal(await context.flushSceneAutosave(), true, errors.join('\n'));
 assert.deepEqual(recovery.map(({ ticket, sceneId, revision }) => [ticket, sceneId, revision]), [['gm-ticket', 'scene-a', 4]]);
 assert.deepEqual(calls.map(({ name, args }) => [name, args.live_revision]), [
  ['saved_scene_autosave', 4], ['saved_scene_autosave', 5],
 ]);
 assert.equal(calls[0].args.changes.length, 1);
 assert.deepEqual(Array.from(calls[1].args.changes, change => Array.from(change.path)), [
  ['pieces', '0', 'height'], ['tokens', '0', 'x'], ['areas', '0', 'wallPaths'],
 ]);
 assert.deepEqual(context.scenes[0].map, { ...after, pieces: [{ roomId: 'floor', height: 4 }], tokens: [{ roomId: 'hero', x: 2, hp: 10 }] });
 assert.deepEqual(messages, []);
 assert.deepEqual(scheduled, []);
});

test('repeated live revision conflicts back off without resending a stale snapshot', async () => {
 const before = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const after = structuredClone(before);
 after.tokens[0].hp = 9;
 const { context, calls, scheduled } = makeHarness({ sceneMap: before, currentMap: after, rpcError: makeLiveRevisionConflict() });
 const recovery = [];
 context.recoverSceneAutosaveRevision = async ({ revision }) => {
  recovery.push(revision);
  if (revision !== 4) return false;
  context.roomRevision = 5;
  return true;
 };
 assert.equal(await context.flushSceneAutosave(), false);
 assert.deepEqual(calls.map(({ args }) => args.live_revision), [4, 5]);
 assert.deepEqual(scheduled, [1200]);
 assert.equal(await context.flushSceneAutosave(), false);
 assert.deepEqual(recovery, [4, 5]);
 assert.deepEqual(calls.map(({ args }) => args.live_revision), [4, 5]);
 assert.deepEqual(scheduled, [1200, 2400]);
 assert.equal(context.scenes[0].map.tokens[0].hp, 10);
 assert.equal(context.tokens[0].hp, 9);
});

test('a terrain edit made during recovery waits for its room patch acknowledgment', async () => {
 const before = { pieces: [{ roomId: 'floor', height: 3 }], tokens: [], areas: [], view: {} };
 const after = structuredClone(before);
 after.pieces[0].height = 4;
 const { context, calls, scheduled } = makeHarness({ sceneMap: before, currentMap: after });
 const saveRpc = context.roomRpc;
 context.roomRpc = async (name, args) => {
  const result = await saveRpc(name, args);
  if (calls.length === 1) throw makeLiveRevisionConflict();
  return result;
 };
 context.recoverSceneAutosaveRevision = async () => {
  context.roomRevision = 5;
  context.pieces[0].height = 6;
  context.roomPatchPending = true;
  return true;
 };
 assert.equal(await context.flushSceneAutosave(), false);
 assert.deepEqual(calls.map(({ args }) => args.live_revision), [4]);
 assert.deepEqual(scheduled, [1500]);
 assert.equal(context.pieces[0].height, 6);
 assert.equal(context.scenes[0].map.pieces[0].height, 3);

 context.roomPatchPending = false;
 context.roomRevision = 6;
 context.roomBaseline = context.roomSnapshot();
 assert.equal(await context.flushSceneAutosave(), true);
 assert.deepEqual(calls.map(({ args }) => args.live_revision), [4, 6]);
 assert.equal(calls[1].args.changes[0].after, 6);
 assert.equal(context.scenes[0].map.pieces[0].height, 6);
});

test('a catalog conflict after live synchronization stops retrying and retains the local edit', async () => {
 const before = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const after = structuredClone(before);
 after.tokens[0].hp = 9;
 const { context, calls, messages, scheduled } = makeHarness({ sceneMap: before, currentMap: after });
 const saveRpc = context.roomRpc;
 context.roomRpc = async (name, args) => {
  await saveRpc(name, args);
  if (calls.length === 1) throw makeLiveRevisionConflict();
  throw Object.assign(new Error('Saved scene changed on another device. Reload before saving.'), { kind: 'catalog_conflict' });
 };
 context.recoverSceneAutosaveRevision = async () => {
  context.roomRevision = 5;
  return true;
 };
 assert.equal(await context.flushSceneAutosave(), false);
 assert.deepEqual(calls.map(({ args }) => args.live_revision), [4, 5]);
 assert.deepEqual(scheduled, []);
 assert.ok(messages.some(message => message.includes('The shared saved copy changed')));
 assert.equal(context.workspaceVersions.get(context.scenesKey), 1);
 assert.equal(context.scenes[0].map.tokens[0].hp, 10);
 assert.equal(context.tokens[0].hp, 9);
});

test('transient network failures retry', async () => {
 const oldMap = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const newMap = structuredClone(oldMap);
 newMap.tokens[0].hp = 9;
 const transient = makeHarness({
  sceneMap: oldMap,
  currentMap: newMap,
  rpcError: Object.assign(new Error('Network unavailable'), { transient: true }),
 });
 assert.equal(await transient.context.flushSceneAutosave(), false);
 assert.equal(transient.calls[0].args.live_revision, 4);
 assert.deepEqual(transient.scheduled, [1200]);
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

test('a scene switch preserves an acknowledged map after a catalog conflict', async () => {
 const original = { pieces: [], tokens: [{ roomId: 'hero', hp: 10 }], areas: [], view: {} };
 const map = structuredClone(original);
 map.tokens[0].hp = 9;
 const rpcError = Object.assign(new Error('Saved scene changed on another device. Reload before saving.'), { kind: 'catalog_conflict' });
 const { context, calls, messages } = makeHarness({ sceneMap: original, currentMap: map, rpcError });
 const saved = new Map();
 Object.assign(context, {
  canonicalSceneValue: JSON.stringify,
  crypto: { randomUUID: () => 'recovered-copy' },
  sceneSwitchRecoveryKey: profile => 'recovery.' + profile.name,
  savedValue: async (key, fallback) => saved.get(key) ?? fallback,
  storeValue: async (key, value) => { saved.set(key, value); return true; },
 });
 context.roomProfile.name = 'gm1000';
 vm.runInContext(extractAsyncFunction('preserveSceneSwitchRecovery'), context);
 assert.equal(await context.flushSceneAutosave(true), true);
 assert.equal(await context.flushSceneAutosave(true), true);
 assert.equal(calls.length, 2);
 assert.equal(context.scenes[0].map.tokens[0].hp, 10);
 assert.deepEqual(JSON.parse(JSON.stringify(saved.get('recovery.gm1000'))), [{
  sourceId: 'scene-a',
  scene: { id: 'recovered-copy', name: 'Scene A (recovery)', folder: 'Recovered scenes', published: false, map },
 }]);
 assert.ok(messages.at(-1).includes('Recovery copy saved'));

 context.storeValue = async () => false;
 context.tokens[0].hp = 8;
 await assert.rejects(context.flushSceneAutosave(true), /Could not save a recovery copy/);
 context.roomPatchPending = true;
 assert.equal(await context.preserveSceneSwitchRecovery('scene-a', 'gm-ticket'), false);
 assert.equal(saved.get('recovery.gm1000')[0].scene.map.tokens[0].hp, 9);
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
 context.flushOrPreserveDetachedDraft = async preserveOnCatalogConflict => {
  assert.equal(preserveOnCatalogConflict, true);
  events.push('save');
  return true;
 };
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

test('terrain changes in an attached inactive shared scene use its acknowledged revision', async () => {
 const sceneMap = { pieces: [{ roomId: 'column', height: 2 }], tokens: [], areas: [], view: {} };
 const currentMap = structuredClone(sceneMap);
 currentMap.pieces[0].height = 3;
 const { context, calls } = makeHarness({ sceneMap, currentMap, active: true, testPreview: true });
 assert.equal(await context.flushSceneAutosave(), true);
 assert.equal(calls.length, 1);
 assert.equal(calls[0].args.live_revision, 4);
 assert.equal(calls[0].args.changes[0].after, 3);
 assert.equal(context.scenes[0].map.pieces[0].height, 3);
});
