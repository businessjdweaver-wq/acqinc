// Run with @electric-sql/pglite@0.6.1 available to Node. This fixture only uses an in-memory database.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const migration = fs.readFileSync(path.join(__dirname, '../migrations/20261203174518_battlemap_journal_audience.sql'), 'utf8');
const gmTicket = '10000000-0000-0000-0000-000000000001';
const playerTicket = '20000000-0000-0000-0000-000000000002';
const otherPlayerTicket = '30000000-0000-0000-0000-000000000003';

test('journal grant RPC and sync audience projection enforce disclosure boundaries', async () => {
 const db = new PGlite();
 try {
  await db.exec(`
   CREATE ROLE anon;
   CREATE ROLE authenticated;
   CREATE SCHEMA battlemap_room;
   CREATE TABLE battlemap_room.scene_lifecycle(singleton boolean PRIMARY KEY, active_scene_id text, shared_scene_id text);
   CREATE TABLE battlemap_room.gm_workspace(key text PRIMARY KEY, value jsonb NOT NULL);
   CREATE TABLE battlemap_room.encounters(scene_id text PRIMARY KEY, scene jsonb, test_preview boolean NOT NULL DEFAULT false);
   CREATE TABLE battlemap_room.players(token uuid PRIMARY KEY, profile text NOT NULL, character_key text);
   CREATE TABLE battlemap_room.controllers(profile text NOT NULL, standee_id text NOT NULL, character_name text NOT NULL);
   CREATE TABLE battlemap_room.profiles(name text PRIMARY KEY, approved boolean NOT NULL, can_test boolean NOT NULL DEFAULT false, password_hash text);
   CREATE TABLE battlemap_room.events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL, body jsonb NOT NULL);
   CREATE FUNCTION battlemap_room.dungeon_character_id(standee jsonb)
   RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT coalesce(nullif(standee->>'characterRoomId',''),standee->>'roomId') $$;
   CREATE FUNCTION battlemap_room.scene_viewer(ticket uuid, requested_scene text)
   RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN ticket='${gmTicket}'::uuid THEN 'gm'
      WHEN EXISTS(SELECT FROM battlemap_room.players p JOIN battlemap_room.profiles f ON f.name=p.profile
                  WHERE p.token=ticket AND f.approved) THEN 'player' END
   $$;
   CREATE FUNCTION battlemap_room.battlemap_scene_sync(ticket uuid, requested_scene text DEFAULT NULL,
     since_event bigint DEFAULT -1, snapshot boolean DEFAULT false)
   RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
   DECLARE scene_value jsonb;
   BEGIN
    SELECT scene INTO scene_value FROM battlemap_room.encounters WHERE scene_id=requested_scene;
    RETURN jsonb_build_object('sceneId',requested_scene,'scene',scene_value,
      'events',CASE WHEN since_event>=0 THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'body',body) ORDER BY id),'[]'::jsonb)
        FROM battlemap_room.events WHERE id>since_event) ELSE '[]'::jsonb END);
   END $$;
   CREATE FUNCTION public.battlemap_scene_publish(ticket uuid, requested_scene text, operation text, payload jsonb DEFAULT NULL)
   RETURNS jsonb LANGUAGE plpgsql AS $$
   BEGIN
    INSERT INTO battlemap_room.events(kind,body) VALUES('chat',jsonb_build_object('card',payload->'card','sender','Ari'));
    RETURN jsonb_build_object('ok',true);
   END $$;
  `);

  await db.exec(migration);
  await db.exec(`INSERT INTO battlemap_room.scene_lifecycle VALUES (true,'scene-a','scene-a');
   INSERT INTO battlemap_room.profiles VALUES ('Ari',true),('Bea',true);
   INSERT INTO battlemap_room.controllers VALUES ('Ari','standee-ari','Ari'),('Ari','standee-ari-linked','Ari renamed'),
    ('Ari','standee-ari-copy','Ari alt'),('Ari','standee-owner-sibling','Ari owner sibling'),('Bea','standee-bea','Bea');`);
  await db.query('INSERT INTO battlemap_room.players VALUES ($1,\'Ari\',\'ari\')', [playerTicket]);
  await db.query('INSERT INTO battlemap_room.players VALUES ($1,\'Bea\',\'bea\')', [otherPlayerTicket]);
  await db.query(`INSERT INTO battlemap_room.encounters(scene_id,scene) VALUES ('scene-a',$1::jsonb)`, [JSON.stringify({areas:[
    {roomId:'secret-flag',shape:'journal',title:'Crypt passage',notes:'Private full content',image:'https://private.test/image.png',node:{id:'private-node'},origin:[1,2,0]},
    {roomId:'other-flag',shape:'journal',title:'Sibling character clue',notes:'Different character',origin:[2,3,0]},
    {roomId:'public-flag',shape:'journal_public',title:'Public marker',origin:[3,4,0]}
   ],tokens:[
    {roomId:'standee-ari',characterRoomId:'ari',type:'standee',baseRole:'pc'},
    {roomId:'standee-ari-linked',characterRoomId:'ari',displayName:'Ari Renamed',type:'standee',baseRole:'pc'},
    {roomId:'standee-ari-copy',characterRoomId:'other',type:'standee',baseRole:'pc'},
    {roomId:'standee-owner-sibling',ownerStandeeId:'standee-ari',type:'standee',baseRole:'pc'},
    {roomId:'standee-bea',characterRoomId:'bea',type:'standee',baseRole:'pc'}
   ]})]);
  await db.query(`INSERT INTO battlemap_room.gm_workspace(key,value) VALUES ('battlemap.scenes.v1',$1::jsonb)`, [JSON.stringify([{id:'scene-a',map:{areas:[
    {roomId:'secret-flag',shape:'journal',title:'Crypt passage',notes:'Private full content',image:'https://private.test/image.png',node:{id:'private-node'},origin:[1,2,0],
     playerVisibility:{revealed:false,icon:false,marker:false,title:true,description:true}}
    ,{roomId:'other-flag',shape:'journal',title:'Sibling character clue',notes:'Different character',origin:[2,3,0],
     playerVisibility:{revealed:false,icon:false,marker:false,title:true,description:true}}
   ]}}])]);
  await db.query(`INSERT INTO battlemap_room.events(kind,body) VALUES ('delta',$1::jsonb)`, [JSON.stringify({
   changes:[{bucket:'areas',id:'secret-flag',item:{roomId:'secret-flag',shape:'journal',notes:'LEAK FROM EVENT',image:'https://private.test/image.png'}}]
  })]);

  const grant = await db.query(`SELECT public.battlemap_journal_grant($1,'scene-a','secret-flag',ARRAY['character:ari'],true,false) AS value`, [gmTicket]);
  assert.equal(grant.rows[0].value.ok, true);
  await db.query(`SELECT public.battlemap_journal_grant($1,'scene-a','secret-flag',ARRAY['character:ari'],true,false)`, [gmTicket]);
  await db.query(`SELECT public.battlemap_journal_grant($1,'scene-a','other-flag',ARRAY['character:other'],true,false)`, [gmTicket]);
  await assert.rejects(
   db.query(`SELECT public.battlemap_journal_grant($1,'scene-a','secret-flag',ARRAY['character:ari'],true,false)`, [playerTicket]),
   /Sign in as GM/
  );
  const rawSync = await db.query(`SELECT battlemap_room.battlemap_scene_sync($1,'scene-a',-1,true) AS value`, [playerTicket]);
  assert.deepEqual(rawSync.rows[0].value.events, []);

  const playerSync = await db.query(`SELECT public.battlemap_scene_sync($1,'scene-a',-1,true) AS value`, [playerTicket]);
  const player = playerSync.rows[0].value;
  assert.deepEqual(player.scene.areas.map(area => area.roomId), ['public-flag']);
  assert.equal(player.journalAudience.sceneId, 'scene-a');
  assert.equal(player.journalAudience.pins.length, 1);
  assert.equal(player.journalAudience.pins[0].title, 'Crypt passage');
  assert.equal(player.journalAudience.pins[0].notes, 'Private full content');
  assert.deepEqual(player.journalAudience.pins.map(pin => pin.roomId), ['secret-flag']);
  assert.equal('image' in player.journalAudience.pins[0], false);
  assert.equal('node' in player.journalAudience.pins[0], false);

  const beaSync = await db.query(`SELECT public.battlemap_scene_sync($1,'scene-a',-1,true) AS value`, [otherPlayerTicket]);
  assert.deepEqual(beaSync.rows[0].value.journalAudience.pins, []);

  const gmSync = await db.query(`SELECT public.battlemap_scene_sync($1,'scene-a',-1,true) AS value`, [gmTicket]);
  assert.equal(gmSync.rows[0].value.scene.areas[0].notes, 'Private full content');
  assert.deepEqual(gmSync.rows[0].value.journalAudience.grants['secret-flag'], ['character:ari']);

  await assert.rejects(
   db.query(`SELECT public.battlemap_journal_grant($1,'scene-b','secret-flag',ARRAY['character:ari'],true,false)`, [gmTicket]),
   /active scene/
  );
  await assert.rejects(
   db.query(`SELECT public.battlemap_journal_grant($1,'scene-a','secret-flag',ARRAY['character:unknown'],true,false)`, [gmTicket]),
   /not in the active scene/
  );

  await db.query(`SELECT public.battlemap_scene_publish($1,'scene-a','chat',$2::jsonb)`, [playerTicket, JSON.stringify({card:{
   journalSkillCheck:'true',journalStandeeId:'standee-ari-copy',journalSceneId:'forged-scene',journalVerifiedCharacterId:'character:bea'
  }})]);
  const rejectedStamp = await db.query(`SELECT body FROM battlemap_room.events WHERE kind='chat' ORDER BY id DESC LIMIT 1`);
  assert.equal(rejectedStamp.rows[0].body.journalSceneId, 'scene-a');
  assert.equal('journalVerifiedCharacterId' in rejectedStamp.rows[0].body, false);
  assert.equal('journalSceneId' in rejectedStamp.rows[0].body.card, false);
  assert.equal('journalVerifiedCharacterId' in rejectedStamp.rows[0].body.card, false);
  assert.equal('journalStandeeId' in rejectedStamp.rows[0].body.card, false);

  await db.query(`SELECT public.battlemap_scene_publish($1,'scene-a','chat',$2::jsonb)`, [playerTicket, JSON.stringify({card:{
   journalSkillCheck:'true',journalStandeeId:'standee-owner-sibling',journalSceneId:'forged-scene',journalVerifiedCharacterId:'character:ari'
  }})]);
  const ownerSiblingStamp = await db.query(`SELECT body FROM battlemap_room.events WHERE kind='chat' ORDER BY id DESC LIMIT 1`);
  assert.equal('journalVerifiedCharacterId' in ownerSiblingStamp.rows[0].body, false);

  await db.query(`SELECT public.battlemap_scene_publish($1,'scene-a','chat',$2::jsonb)`, [playerTicket, JSON.stringify({card:{
   journalSkillCheck:'true',journalStandeeId:'standee-ari-linked',journalSceneId:'forged-scene',journalVerifiedCharacterId:'character:bea'
  }})]);
  const verifiedStamp = await db.query(`SELECT body FROM battlemap_room.events WHERE kind='chat' ORDER BY id DESC LIMIT 1`);
  assert.equal(verifiedStamp.rows[0].body.journalSceneId, 'scene-a');
  assert.equal(verifiedStamp.rows[0].body.journalVerifiedCharacterId, 'character:ari');
  assert.equal('journalCharacterId' in verifiedStamp.rows[0].body.card, false);
  assert.equal('journalStandeeId' in verifiedStamp.rows[0].body.card, false);

  const incremental = await db.query(`SELECT public.battlemap_scene_sync($1,'scene-a',0,false) AS value`, [playerTicket]);
  const serializedDelta = JSON.stringify(incremental.rows[0].value.events);
  assert.equal(serializedDelta.includes('LEAK FROM EVENT'), false);
  assert.equal(serializedDelta.includes('private.test/image.png'), false);
  assert.equal(serializedDelta.includes('journalVerifiedCharacterId'), false);

  const revoke = await db.query(`SELECT public.battlemap_journal_grant($1,'scene-a','secret-flag',ARRAY['character:ari'],false,false) AS value`, [gmTicket]);
  assert.equal(revoke.rows[0].value.ok, true);
  const afterRevoke = await db.query(`SELECT public.battlemap_scene_sync($1,'scene-a',-1,true) AS value`, [playerTicket]);
  assert.deepEqual(afterRevoke.rows[0].value.journalAudience.pins, []);
 } finally {
  await db.close();
 }
});
