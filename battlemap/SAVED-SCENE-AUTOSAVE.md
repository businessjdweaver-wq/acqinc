# Saved-scene autosave rollout (#233)

The GM browser used to fetch the entire saved scene before every catalog autosave, then send back the updated scene. In the Dec 13 browser capture, seven ordinary gameplay updates each produced a roughly 613 KB load response and a 0.8 KB save response. The catalog autosave now sends one field patch and receives a revision, catalog version, and changed flag. Actual scene loads and previews still use the saved-scene load contract.

The live encounter remains authoritative. The catalog update checks the live revision and compares the supplied prior field values while holding the write locks. It preserves unrelated map fields and catalog metadata. An identical second submission is acknowledged without a second catalog write or version bump. Two GM tabs can each submit an acknowledgment request. A genuine overlapping saved-field edit is reported as a conflict and the local session recovery remains available.

## Deploy

1. Apply `supabase/migrations/20261214030604_battlemap_saved_scene_autosave.sql` to the database used by the target Battlemap build. Apply it before publishing the browser runtime. It adds an RPC with the same GM ticket check as the existing saved-scene RPC and needs no data backfill. The existing runtime can continue using the old RPC during the rollout.
2. Allow PostgREST to refresh its schema cache. Verify that a call with a synthetic invalid ticket resolves to `Sign in as GM.` and that the legacy saved-scene load is still available. Run the GM and player checks in a disposable room before opening the release for the session.
3. Publish the Battlemap runtime and reload all GM tabs to pick up the versioned assets. Confirm the network panel shows one `battlemap_saved_scene_autosave` response for an ordinary update on a single GM tab and record its transferred size. Keep the previous web build available for rollback.

## Verify

Run the browser contract tests with `node --test battlemap/studio-scene-autosave.test.cjs`. Run `node --test supabase/tests/saved-scene-autosave.pglite.test.cjs` with `@electric-sql/pglite` installed as for the other Supabase tests. In the seven-update fixture, the legacy path models 14 responses totaling about 4.49 MB. The new path produces seven 48-byte acknowledgment bodies. These are synthetic JSON body sizes. The browser measurement below includes HTTP overhead and real sync traffic.

In the GM Network panel filter to `rest/v1` with normal caching. Move a GM standee three times, change HP once, and move a standee from a player browser three times. Leave enough time between changes for autosave. Record per-action persistence response count and transferred bytes along with publish/sync bytes, excluding idle polling. The issue targets under 2 KB of persistence responses and under 5 KB of total gameplay-related responses per change. Production quota comparisons should use subsequent measured PostgREST billing, avoiding load tests against the live room.

Repeat with two GM tabs and check that each accepted update advances the saved catalog revision once. Apply simultaneous GM and player changes to distinct fields, disconnect and reconnect the GM, and reload. From the reloaded GM session verify movement, HP, conditions, initiative, doors and portcullises, spell effects and summons, terrain edits, scene transitions, recovery, and visibility and fog. Confirm persisted catalog state separately from the live view and verify players retain their existing visibility and ownership limits.

## Roll back

Publish the previous browser runtime and reload the GM tabs. Leave the additive RPC installed while any tab can still run the new build. After those tabs have refreshed, a rollback migration can remove `public.battlemap_saved_scene_autosave(uuid, text, jsonb, bigint)`. Saved data and catalog versions stay in the existing tables throughout.
