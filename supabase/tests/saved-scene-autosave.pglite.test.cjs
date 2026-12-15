const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const migration = readFileSync(join(__dirname, '../migrations/20261214030604_battlemap_saved_scene_autosave.sql'), 'utf8');
const gm = '10000000-0000-4000-8000-000000000001';
const player = '10000000-0000-4000-8000-000000000002';
const scene = {
 id: 'encounter',
 name: 'Keep',
 published: true,
 dungeonRunId: 'campaign',
 map: {
  pieces: [{ roomId: 'floor', height: 3, art: 'x'.repeat(613000) }],
  tokens: [{ roomId: 'hero', x: 1, hp: 9, conditions: ['prone'], note: null }],
  areas: [{ roomId: 'journal', shape: 'journal', notes: 'GM only' }],
  view: { angle: 90 },
  futureFeature: { kept: true },
 },
};

async function fixture(t) {
 const db = new PGlite();
 t.after(() => db.close());
 await db.exec(`
  create role anon;
  create role authenticated;
  create role outsider;
  create schema battlemap_room;
  create table battlemap_room.scene_lifecycle (singleton boolean primary key);
  create table battlemap_room.encounters (scene_id text primary key, revision bigint, scene jsonb, test_preview boolean not null default false);
  create table battlemap_room.gm_workspace (key text primary key, version bigint, value jsonb);
  create table battlemap_room.saved_scene_records (
   scene_id text primary key, scene jsonb, revision bigint, updated_at timestamptz default now()
  );
  create function battlemap_room.viewer(ticket uuid) returns text language sql stable as $$
   select case ticket when '${gm}' then 'gm' when '${player}' then 'player' end
  $$;
  insert into battlemap_room.scene_lifecycle values (true);
  insert into battlemap_room.encounters (scene_id, revision, scene) values ('encounter', 15, '{}');
  insert into battlemap_room.gm_workspace values ('battlemap.scenes.v1', 50, '[]'), ('unrelated', 2, '{}');
 `);
 await db.query('insert into battlemap_room.saved_scene_records(scene_id, scene, revision) values ($1, $2, 8)', [scene.id, JSON.stringify(scene)]);
 await db.exec(migration);
 return {
  db,
  save: (changes, { ticket = gm, live = 15, role = 'anon', id = scene.id } = {}) => db.transaction(async tx => {
   await tx.exec('set local role ' + role);
   const { rows } = await tx.query('select public.battlemap_saved_scene_autosave($1, $2, $3, $4) as ack',
    [ticket, id, JSON.stringify(changes), live]);
   return rows[0].ack;
  }),
  read: async () => (await db.query(`
   select revision::int, scene, (select version::int from battlemap_room.gm_workspace where key='battlemap.scenes.v1') as version
   from battlemap_room.saved_scene_records where scene_id='encounter'
  `)).rows[0],
 };
}

const x = { path: ['tokens', '0', 'x'], roomId: 'hero', before: 1, after: 2 };
const hp = { path: ['tokens', '0', 'hp'], roomId: 'hero', before: 9, after: 7 };

test('one effective write per identical patch, with an acknowledgment independent of scene size', async t => {
 const { save, read } = await fixture(t);
 // Two overlapping requests from separate tab queues, plus retry after a lost response.
 const results = await Promise.all([save([x]), save([x])]);
 assert.deepEqual(results, [
  { revision: 9, catalogVersion: 51, changed: true },
  { revision: 9, catalogVersion: 51, changed: false },
 ]);
 assert.deepEqual(await save([x]), results[1]);
 assert.ok(Buffer.byteLength(JSON.stringify(results[0])) < 100);
 const stored = await read();
 const expected = structuredClone(scene);
 expected.map.tokens[0].x = 2;
 assert.deepEqual(stored, { revision: 9, version: 51, scene: expected });
});

test('concurrent disjoint changes merge and overlapping changes fail atomically', async t => {
 const { db, save, read } = await fixture(t);
 await db.exec(`
  update battlemap_room.saved_scene_records
    set scene=jsonb_set(jsonb_set(scene,'{name}','"Keep renamed"'),
      '{map,tokens}', '[{"roomId":"summon"}]'::jsonb || (scene#>'{map,tokens}')), revision=revision+1;
  update battlemap_room.gm_workspace set version=version+1 where key='battlemap.scenes.v1';
 `);
 const [move, health] = await Promise.all([save([x]), save([hp])]);
 assert.equal(move.changed, true);
 assert.equal(health.changed, true);
 const stored = await read();
 assert.equal(stored.scene.name, 'Keep renamed');
 assert.deepEqual(stored.scene.map.tokens, [{ roomId: 'summon' }, { ...scene.map.tokens[0], x: 2, hp: 7 }]);
 const conflicting = await save([{ path: ['view','angle'], before: 90, after: 45 }, { ...x, after: 3 }]);
 assert.match(conflicting.error, /Saved scene changed/);
 assert.deepEqual(await read(), stored);
});

test('stale live revisions, malformed paths and unauthorized callers leave saved state intact', async t => {
 const { db, save, read } = await fixture(t);
 const initial = await read();
 await assert.rejects(save([x], { role: 'outsider' }), /permission denied/);
 assert.match((await save([x], { ticket: player })).error, /Sign in as GM/);
 assert.match((await save([x], { ticket: null })).error, /Sign in as GM/);
 assert.match((await save([x], { live: null })).error, /live scene revision changed/);
 assert.match((await save([{ path: ['id'], before: 'encounter', after: 'wrong' }])).error, /Invalid/);
 assert.match((await save([{ ...x, path: ['tokens', '0', 'roomId'] }])).error, /Invalid/);
 await db.exec("update battlemap_room.encounters set revision=16 where scene_id='encounter'");
 assert.match((await save([x])).error, /live scene revision changed/);
 assert.deepEqual(await read(), initial);
 assert.equal((await save([x], { live: 16 })).changed, true);
});

test('legacy JSON and scene-only changes round-trip, keeping missing and null distinct', async t => {
 const { db, save, read } = await fixture(t);
 await db.exec("delete from battlemap_room.encounters where scene_id='encounter'");
 const nextAreas = [...scene.map.areas, { roomId: 'spell', shape: 'circle' }];
 const changes = [
  { path: ['areas'], before: scene.map.areas, after: nextAreas },
  { path: ['tokens','0','note'], roomId: 'hero', before: null },
  { path: ['tokens','0','effect'], roomId: 'hero', after: null },
 ];
 assert.equal((await save(changes, { live: null, role: 'authenticated' })).changed, true);
 const saved = await read();
 assert.deepEqual(saved.scene.map.areas, nextAreas);
 assert.equal(Object.hasOwn(saved.scene.map.tokens[0], 'note'), false);
 assert.equal(saved.scene.map.tokens[0].effect, null);
 assert.equal((await save(changes, { live: null })).changed, false);
 assert.deepEqual(await read(), saved);
});

test('wall-path door edits, placement and subsequent edits persist across shared encounter revisions', async t => {
 const { db, save, read } = await fixture(t);
 const originalDoor = { kind: 'Door', at: 0.25, width: 1, material: 'Wood', doorStyle: 'single' };
 const wall = { id: 'wall', nodes: [{ p: [0, 0] }, { p: [8, 0] }], openings: [originalDoor] };
 const appearance = { roomId: 'appearance', shape: 'appearance', wallPaths: [wall] };
 const areas = [...scene.map.areas, appearance];
 await db.query("update battlemap_room.saved_scene_records set scene=jsonb_set(scene, '{map,areas}', $1) where scene_id='encounter'",
  [JSON.stringify(areas)]);

 const patchWall = (before, after) => ({
  path: ['areas', '1', 'wallPaths'], roomId: 'appearance', before: [before], after: [after],
 });
 const editedDoor = { ...originalDoor, material: 'Iron' };
 const edited = { ...wall, openings: [editedDoor] };
 assert.equal((await save([patchWall(wall, edited)])).changed, true);
 assert.deepEqual((await read()).scene.map.areas[1].wallPaths, [edited]);

 const placedDoor = { ...originalDoor, at: 0.75 };
 const placed = { ...edited, openings: [...edited.openings, placedDoor] };
 await db.exec("update battlemap_room.encounters set revision=16 where scene_id='encounter'");
 assert.match((await save([patchWall(edited, placed)])).error, /live scene revision changed/);
 assert.deepEqual((await read()).scene.map.areas[1].wallPaths, [edited]);
 assert.equal((await save([patchWall(edited, placed)], { live: 16 })).changed, true);

 const finished = { ...placed, openings: [editedDoor, { ...placedDoor, material: 'Stone', doorStyle: 'double' }] };
 assert.match((await save([patchWall(placed, finished)], { live: null })).error, /live scene revision changed/);
 assert.equal((await save([patchWall(placed, finished)], { live: 16 })).changed, true);
 assert.deepEqual((await read()).scene.map.areas, [areas[0], { ...appearance, wallPaths: [finished] }]);
});
