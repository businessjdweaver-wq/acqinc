# Dungeon manifest version 1

A dungeon definition groups reusable Battlemap scenes and describes links between named entry points. The [Elven Sanctum example](examples/elven-sanctum.dungeon.json) bundles five version 2 scenes.

| Field | Value |
| --- | --- |
| `format`, `version` | `"battlemap-dungeon"` and `1` |
| `name` | Display name |
| `maps` | Named map records, each with a manifest-local `id`, `name`, `entries`, and either a catalog `sceneId` or an embedded version 2 `map` |
| `start` | An endpoint with `mapId` and `entryId` |
| `connections` | Named links with `id`, `name`, `from`, `to`, `kind`, `bidirectional`, `gmOnly`, and `locked` |

Entry points have `id`, `name`, and finite Battlemap world coordinates `x`, `y`, and elevation `z`. Link kinds are `door`, `stairs`, `path`, `portal`, and `control`. A directed link goes from `from` to `to`. A bidirectional link also allows the reverse route, using the original source entry as its destination. The three link flags are explicit booleans. IDs are case-sensitive and unique within their collection. They begin with an ASCII letter or digit and may contain letters, digits, dashes, and underscores, up to 128 characters.

In Battlemap Studio, sign in as a GM and open **Scenes → Dungeon manifest**. Open a JSON file or paste a definition, validate the map references against the current scene catalog, and export the edited file. The route list shows direction and access flags. Choose **Add bundled maps to Scenes** to save all bundled maps together as unpublished copies in a folder named after the dungeon. If that folder already exists, confirm before saving a separate numbered run. Existing scenes and references are left in place. Choose **Open starting map** after saving, or open a map later from Scenes. When a dungeon map is live, Scenes shows its flowchart at the top. To open the interactive chart for another run, expand it under **Scenes → Dungeon runs** and choose **Open flowchart**. Saved scene folders start collapsed, including **Unassigned** for scenes without a folder. Expand a saved scene folder to see top-down map thumbnails. Select a thumbnail to inspect a larger preview, then choose **Close** or press Escape to return to Scenes. Use **Edit scene** to open a scene in Build mode, or **Activate for players** to make it the live scene for players following the GM. The activation form checks every player-controlled character in the previously live scene by default. Clear any checkboxes to leave those standees on the source map. Place one linked standee for each character on the destination first. Activation checks the placements, uses their preset coordinates and facing, and loads the character’s shared dungeon-run stats. The source placement remains saved for later visits. The confirmation includes publication for unpublished destinations. Player browser navigation still uses the room’s existing scene-following rules. Choose **Pop out** to keep the chart in a separate window, or **Return to main window** to dock it. Scene cards list player accounts assigned to saved standees on that map. **Manage players** opens the account and standee assignment controls. Expand **Path details** for connection names, directions, and access restrictions. Maps imported before v1.678 can be reimported as fresh copies to include route information.

Under **Scenes → Dungeon runs**, choose **Delete dungeon** and review the list of maps before confirming. Switch away from the run first, and remove its maps from the session queue or unpublish them if needed. Earlier imports with saved route links also appear here. Copies imported before route links were available can be deleted individually from Scenes.

Run the offline structure check from the repository root.

```sh
node battlemap/tools/validate-dungeon-manifest.cjs battlemap/examples/elven-sanctum.dungeon.json
```

For definitions with catalog references, pass a second file containing a JSON array of scene IDs from the intended catalog. The validator reads the files without writing any data. It checks manifest structure, reference resolution against the supplied IDs, and coordinate types. Game integration must also authorize reads of referenced scenes, validate bundled map content, and check entry placement against the destination scene geometry.

Keep live actor state, private player data, and runtime placements out of a reusable definition. Bundled maps should use template data and stable asset references. Saved adventure snapshots require a separate format and explicit export.

## Character resources

In Play mode, select a character standee and choose **Resources** in the top toolbar or its standee controls. Add named counters with current and maximum values and choose **Manual**, **Short rest**, or **Long rest** reset behavior. **Add D&D presets** creates spell slot counters for levels 1–9, a pact-magic pool, and hit dice; set each maximum for the character and rules in use. These counters are trackers only and do not automatically change when a spell is cast.

Short and long rests show the counters that will change and ask before applying the reset. Only counters assigned that rest type reset. Hit dice default to manual because systems differ in how they recover. Counters are private to the character and GM unless **Visible to other players** is enabled. Server saves are tied to the controlled standee; during a dungeon transfer, the active character's resources move with its shared HP, conditions, and combat notes. Resource changes on a shared map are authoritative and reject stale revisions. On a local, offline map, counters are stored with the exported scene.


## Session Canvas encounter import (v1.874)

The GM encounter importer accepts the Session Canvas encounter JSON schema version 1
with a stable encounterId and creature IDs (up to 150 creatures; 1.5 MB).
From Scenes, open a dungeon run and choose Import encounter (or use Import Session
Canvas encounter to select a run). Select a JSON file, review the candidate standees, then confirm
and apply selected rows. Previously imported creature IDs take priority over
unambiguous names. Similar-name suggestions require explicit selection; duplicate
assignments and protected standees cannot be applied.

Name, HP and AC are individually selectable; supported combat checks, saves and
actions are converted to the existing Planner combat block. HP keeps absolute
damage by default (clamped to the new maximum); an explicit reset is available.
Standees with the dead condition remain at zero HP. Movement, size, location,
artwork, miniature, lighting, visibility, initiative and unrelated fields remain
unchanged. Importing a stat block replaces an existing individually linked Planner
or D&D Beyond block on the selected standee. Preserve the same encounterId and
creature IDs for reimports. Associations are stored in the GM scene catalog under
encounterImportLinks, keyed by standee roomId.

**Import eligibility:** inactive, unarchived scenes with an explicit dungeonRunId
are writable whether published or unpublished. Publication status stays unchanged. The open working scene, live scene,
player-controlled standees, linked player owners, duplicate IDs, and shared HP
pools are excluded. A previously opened inactive map can be updated only if its
authoritative encounter and saved statistics agree. Existing private stat blocks
that differ from the catalog require opening/saving the scene first. Reopen the
importer if the catalog changed, identity is ambiguous, or a save is not confirmed.

**Deployment to additional environments:** First apply
supabase/migrations/20261216005000_battlemap_dungeon_encounter_import.sql
and supabase/migrations/20261216030211_battlemap_published_dungeon_import.sql
in the target database and verify authorization, atomic rollback, and the
inactive canonical encounter path. Then register studio-encounter-import.js and
studio-encounter-import-ui.js after required runtime dependencies, bump the
Battlemap build/cache versions, and verify the UI against a disposable dungeon
run. Do not publish browser controls before the RPC is
available. Tests: node --test battlemap/studio-encounter-import.test.cjs and
node --test supabase/tests/dungeon-encounter-import.pglite.test.cjs
(with @electric-sql/pglite installed). Confirm save/reload, activation after
import, reimport, player privacy, and protection against stale catalog writes.

**v1.873 verification:** 165 Battlemap Node regression tests passed. The supplied
16-creature Xibalba encounter parsed, and a rolled-back isolated PostgreSQL fixture
passed 12 transaction and rejection checks. Production RPC installation and
invalid-ticket rejection were verified before merge. A signed-in DM should still
perform the mapping and save/reopen acceptance test on a disposable unpublished
scene; no existing production scenes were modified by verification.

### Unpublish a dungeon scene (v1.874)

Open the dungeon flowchart, then choose **Unpublish** on a published scene card.
Confirmation changes only the catalog publication flag; all scene data, canonical
encounter state, character assignments, import links, and dungeon routes remain.
The card immediately changes to Unpublished and offers Publish & activate again.
Live scenes must be deactivated or replaced by another active scene first.
The GM-only RPC locks the scene lifecycle and validates the catalog version,
so concurrent activation or stale catalog changes cannot silently unpublish a live map.
Published inactive scenes remain eligible for bulk import without unpublishing.
