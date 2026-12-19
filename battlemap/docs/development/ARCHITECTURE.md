# Battlemap runtime architecture

Read for cross-system changes. For a bounded fix use [INDEX.md](INDEX.md) and only the relevant system guide. Initially verified against v1.882 at the Phase 4 baseline, commit `b6e0add`; updated for Phase 5B geometry extraction. Symbol names, not fixed line numbers, are the navigation contract.

## Startup and boundaries

`index.html` provides the controls and canvas; `studio.css` controls layout. `studio-bootstrap.js` fetches 32 ordered sources, tags their requests with the visible build, joins text with a semicolon separator, and executes the result in a single function. The array order, not completion order of network requests, determines initialization. `startStudio` in `studio-room-sync.js` coordinates startup.

This is **not** an ES module graph. Function declarations can be hoisted across files; top-level const/let initialization, DOM listeners, caches, and IIFE exports depend on execution order. Some local helpers are already separately testable. The large files are:
- `studio-engine.js`: shared state, geometry, camera, fog/rendering, gestures, placement, art, display and initiative.
- `studio-movement-geometry.js` and `studio-wall-geometry.js`: shared-scope declarations for movement/support/collision and wall sampling/compilation; their shared state, caches and event initialization remain in the engine.
- `studio-interactions.js`: chat, scenes and autosave, area spells, journal, HUD, combat and profile dialogs, image management.
- `studio-room-sync.js`: RPC, authorization-aware client views, revision merging, room events, workspace, connection lifecycle.
- `studio-webgl.js`: accelerated rendering, projection/capture and recovery; CPU path remains in the engine.

## State and identities

| State | Key concerns |
| --- | --- |
| `pieces`, `tokens`, `areas` | Scene geometry, standees, effects/settings; appearance lives in an area with shape appearance. Room snapshots normalize item IDs; not interchangeable with rendered faces. |
| `selected`, `drag`, `carry`, `route`, `ghost` | Local UI/preview, not authoritative persisted movement. |
| `topDown`, `angle`, `tilt`, `zoom`, `panX`, `panY` | Camera/projection; local viewer preferences must not rewrite scene geometry. |
| `roomProfile`, `roomState`, `roomRevision`, `roomCursor`, `roomBaseline` | Role/ticket, active scene, synchronization and event progress. |
| `scenes`, `currentSceneId`, `roomDraftAttached` | Saved-scene catalog vs currently attached live encounter; do not confuse them. |
| `initiativeEntries`, `activeInitiative`, `roomRound` | Turn state, possibly linked standees; distinguish initiative keys from room IDs. |
| `playCombatStandee`, `activePlayerRollProfile` | UI selection and sheet session; preserve identity during unrelated updates. |

## Common flow

Input/role checks → candidate geometry or UI action → local state change/preview → `draw` or `refresh` → authorized server operation if persistent. `remember` records undo history and schedules a room patch; `refresh` also schedules scene autosave and updates controls. Do not substitute full refresh for local view updates without checking side effects.

`roomSnapshot` / `sceneDelta` / `flushRoomPatch` handle GM live changes; `syncRoomOnce` / `applyRoomEvents` reconcile incoming updates, including initiative and scene revisions. Explicit preview channels and private combat/journal data have different authority boundaries. Database routes and migrations under repository-root `supabase/` must enforce access independently of client checks.

## Change strategy

Use declared entry points in the guides, trace actual callers, and run `node battlemap/tools/check.cjs <subsystem>`. A shared core edit requires broader verification: `node battlemap/tools/check.cjs --all`, relevant browser roles, and local database tests for authorization/persistence. The guides identify required behavior and test candidates, not proof of all runtime paths. See [MODULARIZATION.md](MODULARIZATION.md) for a proposed extraction sequence.
