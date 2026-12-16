const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const migration=readFileSync(join(__dirname,'../migrations/20261216005000_battlemap_dungeon_encounter_import.sql'),'utf8');
const publishedMigration=readFileSync(join(__dirname,'../migrations/20261216030211_battlemap_published_dungeon_import.sql'),'utf8');
const gm='10000000-0000-4000-8000-000000000001',player='10000000-0000-4000-8000-000000000002';
const original=id=>({type:'standee',roomId:id,name:'Oni',hp:80,maxHp:100,ac:15,x:4,y:7,z:1,src:'art',incognito:true,conditions:['prone']});
const scene=(id,token,published=false)=>({id,name:id,dungeonRunId:'run',published,map:{tokens:[token],pieces:[],areas:[]}});
const before={name:'Oni',displayName:null,hp:80,maxHp:100,ac:15,saveDc:null,conditions:['prone']};
const update=(sid,tid,cid)=>({sceneId:sid,roomId:tid,creatureId:cid,before,
 patch:{name:'Xibalban Oni',displayName:'Xibalban Oni',hp:175,maxHp:195,ac:17},
 block:{name:'Xibalban Oni',maxHp:195,ac:17,saveDc:null,checks:{str:5},saves:{str:5},skills:{},actions:[]}});
async function fixture(t){
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(
  'create role anon; create role authenticated; create schema battlemap_room;'+
  'create table battlemap_room.scene_lifecycle(singleton boolean primary key,active_scene_id text,shared_scene_id text);'+
  'create table battlemap_room.controllers(profile text, standee_id text);'+
  'create table battlemap_room.standee_combat(scene_id text,standee_id text,details jsonb,primary key(scene_id,standee_id));'+
  'create table battlemap_room.encounters(scene_id text primary key,scene jsonb,revision bigint,test_preview boolean default false);'+
  'create table battlemap_room.gm_workspace(key text primary key,version bigint);'+
  'create table battlemap_room.saved_scene_records(scene_id text primary key,scene jsonb,revision bigint,updated_at timestamptz default now());'+
  "create function battlemap_room.viewer(ticket uuid) returns text language sql stable as $$ select case ticket when '"+gm+"' then 'gm' when '"+player+"' then 'player' end $$;"+
  "insert into battlemap_room.scene_lifecycle values(true,'live','working');"+
  "insert into battlemap_room.gm_workspace values('battlemap.scenes.v1',50);"
 );
 for(const [sid,tid,published] of [['ruins','a',false],['cave','b',false],['live','c',false],['working','d',false],['pub','e',true]]){
  const token=original(tid),record=scene(sid,token,published);
  await db.query('insert into battlemap_room.saved_scene_records(scene_id,scene,revision) values($1,$2,1)',[sid,JSON.stringify(record)]);
  if(sid!=='cave')await db.query('insert into battlemap_room.encounters(scene_id,scene,revision) values($1,$2,10)',[sid,JSON.stringify(record.map)]);
 }
 await db.exec(migration);
 await db.exec(publishedMigration);
 const apply=(updates,ticket=gm,version=50)=>db.transaction(async tx=>{
  await tx.exec('set local role anon');
  return (await tx.query('select public.battlemap_room_encounter_import($1,$2,$3,$4,$5) ack',[ticket,'run','xibalba',version,JSON.stringify(updates)])).rows[0].ack;
 });
 const read=async()=> (await db.query("select (select jsonb_agg(scene order by scene_id) from battlemap_room.saved_scene_records) saved,(select jsonb_agg(scene order by scene_id) from battlemap_room.encounters) live,(select jsonb_agg(details order by scene_id,standee_id) from battlemap_room.standee_combat) private,(select version::int from battlemap_room.gm_workspace) version")).rows[0];
 return {db,apply,read};
}
test('updates unopened and previously opened inactive maps in one transaction, preserves appearance, links and private stats',async t=>{
 const {apply,read}=await fixture(t),a=update('ruins','a','oni'),b=update('cave','b','oni2');
 assert.deepEqual(await apply([a,b]),{updated:2,catalogVersion:51,sceneCount:2});
 const result=await read(),ruins=result.saved.find(s=>s.id==='ruins'),cave=result.saved.find(s=>s.id==='cave');
 assert.deepEqual(ruins.map.tokens[0],{...original('a'),...a.patch,plannerCombat:a.block});
 assert.deepEqual(cave.map.tokens[0],{...original('b'),...b.patch,plannerCombat:b.block});
 assert.deepEqual(ruins.encounterImportLinks.a,{encounterId:'xibalba',creatureId:'oni'});
 assert.deepEqual(result.live.find(s=>s.tokens[0].roomId==='a').tokens[0],{...original('a'),...a.patch});
 assert.ok(result.private.every(p=>p.plannerCombat));
 const again={...a,before:{...before,...a.patch}};
 assert.equal((await apply([again],gm,51)).updated,1);
});
test('rejects player, stale catalog, duplicate, active and working maps without partial writes',async t=>{
 const {apply,read}=await fixture(t);const initial=await read(),a=update('ruins','a','oni');
 await assert.rejects(apply([a],player),/Sign in as GM/);
 await assert.rejects(apply([a],gm,49),/catalog changed/);
 await assert.rejects(apply([a,a]),/Duplicate/);
 for(const [sid,tid] of [['working','d'],['live','c']]){
  await assert.rejects(apply([a,update(sid,tid,'other')]),/Open, live and archived/);
 }
 assert.deepEqual(await read(),initial);
});
test('rejects stale canonical stats, player assignment and independently changed private block atomically',async t=>{
 const {db,apply,read}=await fixture(t);
 const a=update('ruins','a','oni'),b=update('cave','b','other');
 await db.exec("update battlemap_room.encounters set scene=jsonb_set(scene,'{tokens,0,hp}','79') where scene_id='ruins'");
 let initial=await read();
 await assert.rejects(apply([b,a]),/authoritative encounter stats differ/);
 assert.deepEqual(await read(),initial);
 await db.exec("update battlemap_room.encounters set scene=jsonb_set(scene,'{tokens,0,hp}','80') where scene_id='ruins'; insert into battlemap_room.controllers values('player','a')");
 initial=await read();
 await assert.rejects(apply([b,a]),/protected/);
 assert.deepEqual(await read(),initial);
 await db.exec("delete from battlemap_room.controllers; insert into battlemap_room.standee_combat values('ruins','a','{\"plannerCombat\":{\"name\":\"Newer\"}}')");
 initial=await read();
 await assert.rejects(apply([b,a]),/Private combat details changed/);
 assert.deepEqual(await read(),initial);
});
test('refuses silently moving an existing association to a different standee',async t=>{
 const {apply,read}=await fixture(t);
 await apply([update('ruins','a','oni')]);
 const initial=await read();
 await assert.rejects(apply([update('cave','b','oni')],gm,51),/already linked/);
 assert.deepEqual(await read(),initial);
});

test('imports published inactive scenes without unpublishing or exposing private blocks',async t=>{
 const {apply,read}=await fixture(t),a=update('pub','e','publishedOni');
 assert.deepEqual(await apply([a]),{updated:1,catalogVersion:51,sceneCount:1});
 const result=await read(),pub=result.saved.find(s=>s.id==='pub');
 assert.equal(pub.published,true);
 assert.deepEqual(pub.map.tokens[0],{...original('e'),...a.patch,plannerCombat:a.block});
 assert.deepEqual(result.live.find(s=>s.tokens[0].roomId==='e').tokens[0],{...original('e'),...a.patch});
 assert.deepEqual(result.private,[{plannerCombat:a.block}]);
});
test('unpublishes only the metadata and protects active scenes and stale or unauthorized requests',async t=>{
 const {db,apply,read}=await fixture(t);
 await apply([update('pub','e','publishedOni')]);
 const unpublish=(id,ticket=gm,version=51)=>db.transaction(async tx=>{
  await tx.exec('set local role anon');
  return (await tx.query('select public.battlemap_room_scene_unpublish($1,$2,$3) ack',[ticket,id,version])).rows[0].ack;
 });
 const initial=await read();
 await assert.rejects(unpublish('pub',player),/Sign in as GM/);
 await assert.rejects(unpublish('pub',gm,50),/catalog changed/);
 await assert.rejects(unpublish('live'),/Deactivate the live/);
 assert.deepEqual(await read(),initial);
 assert.deepEqual(await unpublish('pub'),{published:false,catalogVersion:52,changed:true});
 const after=await read();
 assert.deepEqual(after.saved,initial.saved.map(s=>s.id==='pub'?{...s,published:false}:s));
 assert.deepEqual(after.live,initial.live);
 assert.deepEqual(after.private,initial.private);
 assert.deepEqual(await unpublish('pub',gm,52),{published:false,catalogVersion:52,changed:false});
 await db.exec("update battlemap_room.saved_scene_records set scene=jsonb_set(scene,'{archived}','true') where scene_id='pub'");
 await assert.rejects(unpublish('pub',gm,52),/Scene unavailable/);
});
