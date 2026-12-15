// Run with @electric-sql/pglite@0.6.1 available to Node. This fixture uses
// only an in-memory database and applies the compact-lighting migration.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');

const migration = fs.readFileSync(
 path.join(__dirname, '../migrations/20261215005815_battlemap_compact_lighting_sync.sql'),
 'utf8',
);

const gmTicket = '10000000-0000-4000-8000-000000000001';
const playerTicket = '20000000-0000-4000-8000-000000000002';
const missingTicket = '30000000-0000-4000-8000-000000000003';
const sceneId = 'compact-lighting-scene';
const appearanceId = 'ambient-appearance';

function initialScene() {
 const entropy = randomBytes(138_000).toString('base64');
 return {
  pieces: [],
  tokens: [{ type: 'standee', roomId: 'hero', name: 'Synthetic Hero', x: 5, y: 5 }],
  areas: [
   {
    roomId: appearanceId,
    shape: 'appearance',
    appearance: {
     ambient: { level: 12, color: '#334455' },
     ambientVariants: { light: { level: 30 }, dark: { level: 8 } },
     floorImageVariant: 'light',
     fogOfWar: true,
     fogPresentation: 'dim',
     fogRevision: 7,
     terrainTheme: 'stone',
     terrain: { preserved: true },
     privateNotes: 'preserve this unrelated field',
    },
    fixtureEntropy: entropy,
   },
   { roomId: 'torch-area', shape: 'light', on: true, origin: [2, 3, 4], radius: 20 },
   { roomId: 'wall-area', shape: 'wall', origin: [1, 1, 0], nodes: [[1, 1], [4, 1]] },
  ],
  sceneMetadata: { preserve: true },
 };
}

async function createDb() {
 const db = new PGlite();
 await db.exec(`
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE SCHEMA battlemap_room;

  CREATE TABLE battlemap_room.scene_lifecycle(
   singleton boolean PRIMARY KEY CHECK(singleton),
   active_scene_id text,
   shared_scene_id text
  );
  CREATE TABLE battlemap_room.state(
   id boolean PRIMARY KEY CHECK(id), gm_token uuid, heartbeat timestamptz
  );
  CREATE TABLE battlemap_room.profiles(
   name text PRIMARY KEY, approved boolean NOT NULL DEFAULT false,
   can_test boolean NOT NULL DEFAULT false, password_hash text
  );
  CREATE TABLE battlemap_room.players(
   token uuid PRIMARY KEY, profile text NOT NULL, updated timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE battlemap_room.encounters(
   scene_id text PRIMARY KEY,
   event_scope uuid NOT NULL DEFAULT gen_random_uuid(),
   scene jsonb NOT NULL,
   revision bigint NOT NULL DEFAULT 1,
   paused boolean NOT NULL DEFAULT false,
   test_preview boolean NOT NULL DEFAULT false
  );
  CREATE TABLE battlemap_room.events(
   id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
   kind text NOT NULL, body jsonb NOT NULL,
   gm_only boolean NOT NULL DEFAULT false,
   encounter_scope uuid
  );
  CREATE TABLE public.battlemap_room_signal(id boolean PRIMARY KEY DEFAULT true, version bigint NOT NULL DEFAULT 0);
  INSERT INTO public.battlemap_room_signal(id,version) VALUES(true,0);

  -- Mirrors the production scene ticket authorization boundary for these tests:
  -- GM requires the active heartbeat; players require an approved ticket and
  -- may only access the lifecycle's active scene.
  CREATE FUNCTION battlemap_room.scene_viewer(ticket uuid, requested_scene text)
  RETURNS text LANGUAGE sql STABLE SET search_path TO '' AS $$
   SELECT CASE
    WHEN EXISTS(SELECT 1 FROM battlemap_room.state s
      WHERE s.id AND s.gm_token=ticket AND s.heartbeat>now()-interval '35 minutes') THEN 'gm'
    WHEN EXISTS(SELECT 1 FROM battlemap_room.players p
      JOIN battlemap_room.profiles f ON f.name=p.profile AND f.approved
      CROSS JOIN battlemap_room.scene_lifecycle l
      WHERE p.token=ticket AND p.updated>now()-interval '35 minutes'
       AND requested_scene=l.active_scene_id) THEN 'player'
   END
  $$;

  -- Regression stand-in for the generic scene trigger. The lighting RPC must
  -- set battlemap.explicit_delta=yes so only its compact event is emitted.
  CREATE FUNCTION battlemap_room.generic_scene_event()
  RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
  BEGIN
   IF NEW.revision<>OLD.revision AND current_setting('battlemap.explicit_delta',true) IS DISTINCT FROM 'yes' THEN
    INSERT INTO battlemap_room.events(kind,body,encounter_scope)
     VALUES('delta',jsonb_build_object('revision',NEW.revision,'scene',NEW.scene),NEW.event_scope);
   END IF;
   RETURN NEW;
  END $$;
  CREATE TRIGGER encounters_scene_event AFTER UPDATE OF scene,revision
   ON battlemap_room.encounters FOR EACH ROW EXECUTE FUNCTION battlemap_room.generic_scene_event();

  CREATE FUNCTION battlemap_room.emit(event_kind text, event_body jsonb)
  RETURNS void LANGUAGE plpgsql SET search_path TO '' AS $$
  BEGIN
   INSERT INTO battlemap_room.events(kind,body,encounter_scope)
    VALUES(event_kind,event_body,current_setting('battlemap.encounter_scope',true)::uuid);
   UPDATE public.battlemap_room_signal SET version=version+1 WHERE id;
  END $$;
 `);
 await db.exec(migration);
 await db.exec(`
  INSERT INTO battlemap_room.scene_lifecycle VALUES(true,'${sceneId}','${sceneId}');
  INSERT INTO battlemap_room.state VALUES(true,'${gmTicket}',now());
  INSERT INTO battlemap_room.profiles(name,approved) VALUES('Test Player',true);
  INSERT INTO battlemap_room.players(token,profile) VALUES('${playerTicket}','Test Player');
 `);
 await db.query(
  `INSERT INTO battlemap_room.encounters(scene_id,scene,revision)
   VALUES($1,$2::jsonb,1)`,
  [sceneId, JSON.stringify(initialScene())],
 );
 return db;
}

test('compact lighting RPC is GM-only, revision-checked, idempotent, and preserves non-light scene data', async () => {
 const db = await createDb();
 try {
  const playerDenied = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,1,$3,$4::jsonb) AS value`,
   [playerTicket, sceneId, appearanceId, JSON.stringify({ ambient: { level: 50 } })],
  );
  assert.ok(playerDenied.rows[0].value.error, 'an approved player ticket cannot use the GM lighting writer');
  const unknownDenied = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,1,$3,$4::jsonb) AS value`,
   [missingTicket, sceneId, appearanceId, JSON.stringify({ ambient: { level: 50 } })],
  );
  assert.ok(unknownDenied.rows[0].value.error, 'an unknown ticket is rejected');

  const patch = {
   ambient: { level: 42, color: '#aabbcc' },
   ambientVariants: { light: { level: 68 }, dark: { level: 11 } },
   floorImageVariant: 'dark',
  };
  const applied = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,1,$3,$4::jsonb) AS value`,
   [gmTicket, sceneId, appearanceId, JSON.stringify(patch)],
  );
  assert.deepEqual(applied.rows[0].value, { ok: true, revision: 2 });

  const stored = await db.query(
   `SELECT scene,revision,event_scope FROM battlemap_room.encounters WHERE scene_id=$1`, [sceneId],
  );
  const scene = stored.rows[0].scene;
  assert.equal(stored.rows[0].revision, 2);
  const appearance = scene.areas.find(area => area.roomId === appearanceId);
  assert.deepEqual(appearance.appearance.ambient, patch.ambient);
  assert.deepEqual(appearance.appearance.ambientVariants, patch.ambientVariants);
  assert.equal(appearance.appearance.floorImageVariant, 'dark');
  assert.equal(appearance.appearance.fogOfWar, true);
  assert.equal(appearance.appearance.fogPresentation, 'dim');
  assert.equal(appearance.appearance.fogRevision, 7);
  assert.equal(appearance.appearance.terrainTheme, 'stone');
  assert.deepEqual(appearance.appearance.terrain, { preserved: true });
  assert.equal(appearance.appearance.privateNotes, 'preserve this unrelated field');
  assert.equal(appearance.fixtureEntropy.length, 184000);
  assert.deepEqual(scene.areas.find(area => area.roomId === 'torch-area'), {
   roomId: 'torch-area', shape: 'light', on: true, origin: [2, 3, 4], radius: 20,
  });
  assert.deepEqual(scene.areas.find(area => area.roomId === 'wall-area'), {
   roomId: 'wall-area', shape: 'wall', origin: [1, 1, 0], nodes: [[1, 1], [4, 1]],
  });
  assert.deepEqual(scene.tokens, initialScene().tokens);
  assert.deepEqual(scene.pieces, []);
  assert.deepEqual(scene.sceneMetadata, { preserve: true });

  const emitted = await db.query(
   `SELECT kind,body,encounter_scope FROM battlemap_room.events ORDER BY id`,
  );
  assert.equal(emitted.rows.length, 1, 'the generic full-scene delta trigger must be bypassed');
  assert.equal(emitted.rows[0].kind, 'lighting');
  assert.deepEqual(emitted.rows[0].body, { revision: 2, areaId: appearanceId, settings: patch });
  assert.equal(emitted.rows[0].encounter_scope, stored.rows[0].event_scope);
  assert.ok(Buffer.byteLength(JSON.stringify(emitted.rows[0].body)) < 1024,
   'lighting event must remain compact and exclude the large area payload');

  const eventCount = emitted.rows.length;
  const noOp = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,2,$3,$4::jsonb) AS value`,
   [gmTicket, sceneId, appearanceId, JSON.stringify(patch)],
  );
  assert.deepEqual(noOp.rows[0].value, { ok: true, revision: 2 });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM battlemap_room.events')).rows[0].n, eventCount,
   'repeating the exact settings at the current revision must not emit an event');
  assert.equal((await db.query(
   'SELECT revision FROM battlemap_room.encounters WHERE scene_id=$1', [sceneId],
  )).rows[0].revision, 2, 'a no-op must not bump scene revision');

  const stale = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,1,$3,$4::jsonb) AS value`,
   [gmTicket, sceneId, appearanceId, JSON.stringify({ ambient: { level: 99 } })],
  );
  assert.ok(stale.rows[0].value.error, 'stale compare-and-swap revision must fail');
  assert.deepEqual((await db.query(
   `SELECT scene->'areas'->0->'appearance'->'ambient' AS ambient,
      revision FROM battlemap_room.encounters WHERE scene_id=$1`, [sceneId],
  )).rows[0], { ambient: patch.ambient, revision: 2 });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM battlemap_room.events')).rows[0].n, eventCount);

  const unset = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,2,$3,$4::jsonb) AS value`,
   [gmTicket, sceneId, appearanceId, JSON.stringify({ ambient: null })],
  );
  assert.deepEqual(unset.rows[0].value, { ok: true, revision: 3 });
  const afterUnset = await db.query(
   `SELECT scene->'areas'->0->'appearance' AS appearance,revision
    FROM battlemap_room.encounters WHERE scene_id=$1`, [sceneId],
  );
  assert.equal(Object.hasOwn(afterUnset.rows[0].appearance, 'ambient'), false,
   'JSON null is the unset operation, not a stored JSON null value');
  assert.equal(afterUnset.rows[0].appearance.floorImageVariant, 'dark');
  assert.equal(afterUnset.rows[0].appearance.fogOfWar, true);
  assert.equal(afterUnset.rows[0].revision, 3);
  const lastEvent = (await db.query('SELECT kind,body FROM battlemap_room.events ORDER BY id DESC LIMIT 1')).rows[0];
  assert.equal(lastEvent.kind, 'lighting');
  assert.equal(lastEvent.body.revision, 3);
  assert.deepEqual(lastEvent.body.settings, { ambient: null });

  const badSettings = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,3,$3,$4::jsonb) AS value`,
   [gmTicket, sceneId, appearanceId, JSON.stringify({ fogOfWar: false, fixtureEntropy: 'forged' })],
  );
  assert.ok(badSettings.rows[0].value.error, 'only the allow-listed lighting settings are accepted');
  const wrongArea = await db.query(
   `SELECT public.battlemap_scene_lighting($1,$2,3,'torch-area',$3::jsonb) AS value`,
   [gmTicket, sceneId, JSON.stringify({ ambient: { level: 1 } })],
  );
  assert.ok(wrongArea.rows[0].value.error, 'a non-appearance area cannot be patched as scene lighting');
  assert.equal((await db.query(
   'SELECT revision FROM battlemap_room.encounters WHERE scene_id=$1', [sceneId],
  )).rows[0].revision, 3, 'rejected requests leave the scene unchanged');
 } finally {
  await db.close();
 }
});
