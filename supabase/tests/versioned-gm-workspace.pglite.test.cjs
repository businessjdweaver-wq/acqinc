const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { gzipSync } = require('node:zlib');
const { PGlite } = require('@electric-sql/pglite');

const migration = fs.readFileSync(path.join(__dirname, '../migrations/20261215220829_battlemap_versioned_gm_workspace_read.sql'), 'utf8');
const sync = fs.readFileSync(path.join(__dirname, '../../battlemap/studio-room-sync.js'), 'utf8');
const flowchart = fs.readFileSync(path.join(__dirname, '../../battlemap/studio-dungeon-flowchart.js'), 'utf8');
const gm = '10000000-0000-4000-8000-000000000001';
const player = '10000000-0000-4000-8000-000000000002';
const scenesKey = 'battlemap.scenes.v1';
const confirmation = { expected_source: 'source', expected_revision: 4, selected_ids: ['hero'] };

function scriptBetween(source, start, end) {
 const first = source.indexOf(start);
 const last = source.indexOf(end, first);
 assert.ok(first >= 0 && last > first);
 return source.slice(first, last);
}

async function fixture(t) {
 const db = new PGlite();
 t.after(() => db.close());
 await db.exec(`
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE outsider;
  CREATE SCHEMA battlemap_room;
  CREATE TABLE battlemap_room.gm_workspace(key text PRIMARY KEY, version bigint, value jsonb);
  CREATE TABLE battlemap_room.saved_scene_records(scene_id text PRIMARY KEY, scene jsonb,
    revision bigint DEFAULT 1, sort_order integer, updated_at timestamptz DEFAULT now());
  CREATE FUNCTION battlemap_room.viewer(ticket uuid) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE ticket WHEN '${gm}' THEN 'gm' WHEN '${player}' THEN 'player' END
  $$;
  INSERT INTO battlemap_room.gm_workspace VALUES
    ('battlemap.scenes.v1',10,'[]'),('preferences',5,'{"terrainLocked":true}'),
    ('battlemap.standeeLibrary.v1',2,'[]'),('internal',9,'{"private":true}');
  INSERT INTO battlemap_room.saved_scene_records(scene_id,scene,sort_order)
  SELECT id, jsonb_build_object('id',id,'name',id,'map',jsonb_build_object('pieces',
   (SELECT jsonb_agg(jsonb_build_object('roomId',md5(id||i),'height',i%6)) FROM generate_series(1,1600) i)
  )), n FROM (SELECT CASE n WHEN 1 THEN 'source' WHEN 2 THEN 'destination'
    ELSE 'scene-'||n END AS id,n FROM generate_series(1,20) n) scenes;
 `);
 await db.exec(migration);
 const read = async ({ ticket = gm, catalogOnly = false, version = null, known = null, role = 'anon' } = {}) =>
  db.transaction(async tx => {
   await tx.exec('SET LOCAL ROLE ' + role);
   const { rows } = await tx.query('SELECT public.battlemap_room_workspace_read($1,$2,$3,$4) AS body',
    [ticket, catalogOnly, version, known ? JSON.stringify(known) : null]);
   return rows[0].body;
  });
 const oldWorkspace = async () => (await db.query(`
  SELECT jsonb_object_agg(key,jsonb_build_object('version',version,'value',
    CASE WHEN key='battlemap.scenes.v1' THEN
       (SELECT jsonb_agg(scene ORDER BY sort_order) FROM battlemap_room.saved_scene_records)
    ELSE value END)) AS body FROM battlemap_room.gm_workspace
 `)).rows[0].body;
 const oldScene = async id => (await db.query(`
  SELECT jsonb_build_object('scene',scene,'revision',revision) AS body
  FROM battlemap_room.saved_scene_records WHERE scene_id=$1
 `,[id])).rows[0].body;
 return {db,read,oldWorkspace,oldScene};
}

function browser({db,read,oldWorkspace,oldScene}) {
 const calls = [];
 const state = vm.createContext({
  structuredClone, scenesKey, roomProfile: {gm:true,token:gm}, savingScenes: false,
  workspaceVersions: new Map(), workspaceCatalog: null, scenes: [],
  ticket: gm, catalog: new Map([['destination',{name:'Destination'}]]),
  graph:{},selection:{},status:{},cards:new Map(), busy:false,
  outboundRoom:Promise.resolve(),privateCombatWrite:Promise.resolve(),
  roomPatchBusy:false,roomPatchPending:false,roomPollTask:null,sceneAutosaveTimer:null,clearTimeout,
  flushRoomPatch:async()=>{},flushSceneAutosave:async()=>true,pollRoom:async()=>{},
  viewRoomScene:id=>{state.destination=id},
  roomRpc: async (name,args) => {
   let body;
   if(name==='workspace_read'){
    if(state.readError)throw state.readError;
    body=await read({ticket:args.ticket,catalogOnly:args.catalog_only,
     version:args.known_catalog_version,known:args.known_scene_versions});
   }else if(name==='workspace')body=await oldWorkspace();
   else if(name==='saved_scene')body=await oldScene(args.requested_scene);
   else if(name==='dungeon_activate'){
    if(!args.selected_ids)return {sourceId:'source',revision:4};
    await db.exec(`
     UPDATE battlemap_room.saved_scene_records SET scene=scene||'{"transferred":true}',
      revision=revision+1 WHERE scene_id IN ('source','destination');
     UPDATE battlemap_room.gm_workspace SET version=version+1 WHERE key='battlemap.scenes.v1';
    `);
    return {ok:true};
   }else throw Error('Unexpected RPC '+name);
   calls.push({name,args,body});
   return body;
  },
 });
 vm.runInContext(scriptBetween(sync,'async function readWorkspace(','function queueWorkspacePreferences(')+
  scriptBetween(flowchart,'async function travelRequest(','async function edit('),state);
 return {state,calls};
}

const bySize = (responses, size) => responses.reduce((bytes,body)=>bytes+size(JSON.stringify(body)),0);
const raw = responses => bySize(responses,value=>Buffer.byteLength(value));
const gzip = responses => bySize(responses,value=>gzipSync(value).length);

test('dungeon transfer uses the actual catalog delta RPC and skips full scene and workspace loads', async t => {
 const sql = await fixture(t);
 const {state,calls} = browser(sql);
 const initial = await state.readWorkspace(gm);
 assert.deepEqual(Object.keys(initial.items).sort(), ['battlemap.standeeLibrary.v1','preferences']);
 assert.equal(state.applyWorkspaceCatalog(initial,gm),true);
 assert.equal(state.scenes.length,20);
 state.scenes.find(scene=>scene.id==='scene-3').map.pieces.length=0;

 await state.travelRequest('destination',confirmation);
 assert.equal(state.destination,'destination',state.status.textContent);
 assert.match(state.status.textContent,/Destination is live. 1 character moved/);
 assert.equal(state.workspaceVersions.get(scenesKey),11);
 assert.equal(state.scenes.find(scene=>scene.id==='scene-3').map.pieces.length,1600);
 assert.equal(state.scenes.find(scene=>scene.id==='destination').transferred,true);
 assert.deepEqual(calls.map(call=>call.name),['workspace_read','workspace_read']);
 const delta = calls[1].body;
 assert.equal(calls[1].args.known_catalog_version,10);
 assert.deepEqual(delta.items,{});
 assert.deepEqual(delta.catalog.changed.map(scene=>scene.id).sort(),['destination','source']);

 const old = await Promise.all([sql.oldWorkspace(),sql.oldScene('source'),sql.oldScene('destination')]);
 assert.equal(await state.refreshSceneCatalog(),true);
 const unchanged = calls[2].body;
 assert.deepEqual(unchanged,{items:{},catalog:{version:11}});
 assert.ok(raw([delta])<raw(old)/5);
 assert.ok(gzip([delta])<gzip(old)/5);
 t.diagnostic(JSON.stringify({fixture:'20 synthetic saved scenes',beforeJson:raw(old),afterJson:raw([delta]),
  unchangedJson:raw([unchanged]),beforeGzip:gzip(old),afterGzip:gzip([delta]),unchangedGzip:gzip([unchanged])}));
});

test('deltas reconcile ordering, removals and reused IDs, and preserve GM-only access', async t => {
 const {db,read} = await fixture(t);
 const initial = await read();
 const known = Object.fromEntries(initial.catalog.records.map(({id,version})=>[id,version]));
 await db.exec(`
  UPDATE battlemap_room.saved_scene_records SET sort_order=0 WHERE scene_id='scene-3';
  DELETE FROM battlemap_room.saved_scene_records WHERE scene_id IN ('scene-4','scene-5');
  INSERT INTO battlemap_room.saved_scene_records VALUES
    ('scene-5','{"id":"scene-5","recreated":true}',1,5,'2030-01-01');
  UPDATE battlemap_room.gm_workspace SET version=11 WHERE key='battlemap.scenes.v1';
 `);
 const delta = await read({catalogOnly:true,known,version:10});
 assert.equal(delta.catalog.records[0].id,'scene-3');
 assert.equal(delta.catalog.records.some(record=>record.id==='scene-4'),false);
 assert.deepEqual(delta.catalog.changed,[{id:'scene-5',recreated:true}]);
 assert.match((await read({ticket:player})).error,/Sign in as GM/);
 assert.match((await read({ticket:null})).error,/Sign in as GM/);
 await assert.rejects(read({role:'outsider'}),/permission denied/);
 await db.exec("DELETE FROM battlemap_room.gm_workspace WHERE key='battlemap.scenes.v1'");
 assert.deepEqual(await read({catalogOnly:true}),{items:{},catalog:null});
});

test('older deployments use the legacy read and a failed refresh recovers both affected records', async t => {
 const sql = await fixture(t);
 const {state,calls} = browser(sql);
 state.readError = {kind:'workspace_read_missing'};
 assert.equal(state.applyWorkspaceCatalog(await state.readWorkspace(gm),gm),true);
 assert.equal(state.scenes.length,20);
 state.readError = Error('Network unavailable');
 await state.travelRequest('destination',confirmation);
 assert.deepEqual(calls.map(call=>call.name),['workspace','saved_scene','saved_scene']);
 assert.equal(state.destination,'destination',state.status.textContent);
 assert.equal(state.scenes.find(scene=>scene.id==='destination').transferred,true);
});
