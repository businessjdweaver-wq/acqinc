const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const migration = readFileSync(join(__dirname, '../migrations/20261205134803_battlemap_preview_authorization.sql'), 'utf8');
const gm = '10000000-0000-4000-8000-000000000001';
const player = '10000000-0000-4000-8000-000000000002';
const scene = {
 tokens: [
  { type: 'standee', roomId: 'owned' },
  { type: 'standee', roomId: 'familiar', familiarOwner: 'Ari' },
  { type: 'standee', roomId: 'another' },
  { type: 'standee', roomId: 'hidden', incognito: true },
  { type: 'crate', roomId: 'crate' },
 ],
};

test('relay authorization is ticket-, scene-, and ownership-scoped and read-only', async () => {
 const db = new PGlite();
 try {
  await db.exec(`
   CREATE ROLE anon;
   CREATE ROLE authenticated;
   CREATE SCHEMA battlemap_room;
   CREATE TABLE battlemap_room.encounters(scene_id text PRIMARY KEY, event_scope uuid, paused boolean, scene jsonb);
   CREATE TABLE battlemap_room.players(token uuid PRIMARY KEY, profile text, updated timestamptz);
   CREATE TABLE battlemap_room.profiles(name text PRIMARY KEY, approved boolean);
   CREATE TABLE battlemap_room.controllers(profile text, standee_id text);
   CREATE FUNCTION battlemap_room.scene_viewer(ticket uuid, requested_scene text)
   RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN ticket='${gm}' AND requested_scene IN ('a','b') THEN 'gm'
                WHEN ticket='${player}' AND requested_scene='a' THEN 'player' END
   $$;
   CREATE FUNCTION battlemap_room.scene_pause_applies(uuid)
   RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
   INSERT INTO battlemap_room.profiles VALUES ('Ari',true);
   INSERT INTO battlemap_room.controllers VALUES ('Ari','owned'),('Ari','hidden'),('Ari','crate'),('Bea','another');
  `);
  await db.exec(migration);
  await db.query("INSERT INTO battlemap_room.players VALUES ($1,'Ari',now())", [player]);
  const scope = '20000000-0000-4000-8000-000000000001';
  await db.query("INSERT INTO battlemap_room.encounters VALUES ('a',$1,false,$2),('b',gen_random_uuid(),false,$2)",
   [scope, JSON.stringify(scene)]);
  const asClient = (ticket, sceneId) => db.transaction(async tx => {
   await tx.exec('SET TRANSACTION READ ONLY; SET LOCAL ROLE anon');
   const result = await tx.query('SELECT public.battlemap_preview_authorize($1,$2) AS value', [ticket, sceneId]);
   return result.rows[0].value;
  });
  assert.deepEqual(await asClient(gm, 'a'), { scope, role: 'gm', sender: 'GM', standees: [] });
  assert.deepEqual(await asClient(player, 'a'), { scope, role: 'player', sender: 'Ari', standees: ['familiar','owned'] });
  assert.notEqual((await asClient(gm, 'b')).scope, scope);
  assert.equal(await asClient(player, 'b'), null);
  assert.equal(await asClient(crypto.randomUUID(), 'a'), null);
  await db.exec("DELETE FROM battlemap_room.controllers WHERE standee_id='owned'");
  assert.deepEqual((await asClient(player, 'a')).standees, ['familiar']);
  await db.exec("UPDATE battlemap_room.encounters SET paused=true WHERE scene_id='a'");
  assert.equal(await asClient(player, 'a'), null);
  await db.exec("UPDATE battlemap_room.encounters SET paused=false WHERE scene_id='a'; UPDATE battlemap_room.profiles SET approved=false");
  assert.equal(await asClient(player, 'a'), null);
  await db.exec("UPDATE battlemap_room.profiles SET approved=true; UPDATE battlemap_room.players SET updated=now()-interval '36 minutes'");
  assert.equal(await asClient(player, 'a'), null);
 } finally {
  await db.close();
 }
});

test('private preview topics are scoped to the active GM ticket and server-only route lookup', async () => {
 const db = new PGlite();
 try {
  await db.exec(`
   CREATE ROLE anon;
   CREATE ROLE authenticated;
   CREATE ROLE service_role;
   CREATE SCHEMA battlemap_room;
   CREATE SCHEMA realtime;
   CREATE TABLE battlemap_room.state(singleton boolean PRIMARY KEY, gm_token uuid);
   CREATE TABLE battlemap_room.encounters(event_scope uuid PRIMARY KEY, scene jsonb);
   CREATE TABLE realtime.messages(extension text, payload jsonb);
   ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
   GRANT USAGE ON SCHEMA realtime TO anon, authenticated;
   GRANT SELECT, INSERT ON realtime.messages TO anon, authenticated;
   CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT current_setting('realtime.topic',true)
   $$;
   CREATE FUNCTION battlemap_room.scene_viewer(ticket uuid, scene text) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN EXISTS(SELECT 1 FROM battlemap_room.state s WHERE s.gm_token=ticket) THEN 'gm' END
   $$;
   CREATE FUNCTION public.battlemap_preview_authorize(ticket uuid, requested_scene text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN requested_scene='a' AND ticket IN ('${gm}','${player}') THEN
      jsonb_build_object('scope','20000000-0000-4000-8000-000000000001','role',CASE WHEN ticket='${gm}' THEN 'gm' ELSE 'player' END)
    END
   $$;
   INSERT INTO battlemap_room.state VALUES (true,'${gm}');
   INSERT INTO battlemap_room.encounters VALUES ('20000000-0000-4000-8000-000000000001','{}');
   INSERT INTO realtime.messages VALUES ('broadcast','{"type":"update"}');
   CREATE POLICY existing_read ON realtime.messages FOR SELECT TO anon USING (true);
   CREATE POLICY existing_send ON realtime.messages FOR INSERT TO anon WITH CHECK (true);
  `);
  const sql = readFileSync(join(__dirname, '../migrations/20261205144913_battlemap_preview_private_broadcast.sql'), 'utf8');
  await db.exec(sql);
  const route = async (role, ticket, scene) => db.transaction(async tx => {
   await tx.exec('SET TRANSACTION READ ONLY; SET LOCAL ROLE '+role);
   const result = await tx.query('SELECT public.battlemap_preview_route($1,$2) AS value', [ticket, scene]);
   return result.rows[0].value;
  });
  await assert.rejects(route('anon', player, 'a'), /permission denied/);
  const gmRoute = await route('service_role', gm, 'a');
  assert.match(gmRoute.topic, /^battlemap-preview:[0-9a-f-]+:[0-9a-f]{64}$/);
  assert.equal((await route('service_role', player, 'a')).topic, gmRoute.topic);
  assert.equal(await route('service_role', player, 'b'), null);
  const canRead = topic => db.transaction(async tx => {
   await tx.exec('SET LOCAL ROLE anon');
   await tx.query("SELECT set_config('realtime.topic',$1,true)", [topic]);
   return (await tx.query('SELECT payload FROM realtime.messages')).rows.length;
  });
  assert.equal(await canRead('battlemap-ping-wakeup'), 1);
  assert.equal(await canRead(gmRoute.topic), 1);
  assert.equal(await canRead(gmRoute.topic.slice(0,-64)+'0'.repeat(64)), 0);
  await assert.rejects(db.transaction(async tx => {
   await tx.exec('SET LOCAL ROLE anon');
   await tx.query("SELECT set_config('realtime.topic',$1,true)", [gmRoute.topic]);
   await tx.exec("INSERT INTO realtime.messages VALUES ('broadcast','{}')");
  }), /row-level security/);
  await db.exec("UPDATE battlemap_room.state SET gm_token=gen_random_uuid()");
  assert.equal(await canRead(gmRoute.topic), 0);
 } finally {
  await db.close();
 }
});
