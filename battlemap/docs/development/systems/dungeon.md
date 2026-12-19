# Dungeon runs and encounter import

**Start:** manifest/model modules, editor, flowchart, import UI. Read [DUNGEON-MANIFEST.md](../../../DUNGEON-MANIFEST.md) for the actual format, import rules and migration prerequisites.

| File | Search symbols |
| --- | --- |
| studio-dungeon-manifest.js | `validateManifest`, `routesFromMap`, `nextDungeonFolder`, `listDungeonRuns` |
| studio-dungeon-editor.js | `checkManifest`, `refreshStart`, `dungeonDeleteBlocker`, `openDungeonDelete` |
| studio-dungeon-flowchart.js | `layoutDungeonFlowchart`, `drawDungeonEdges`, `showDungeonFlowchart` |
| studio-encounter-import.js | `parseEncounter`, `discoverStandees`, `standeeKey`, `autoMatches`, `previewStats`, `plannerRow` |
| studio-encounter-import-ui.js | `openImport`, `auto`, `save`, `openEncounterImport` |
| studio-scene-panel.js | `renderScenePanelRuns`, `renderActiveDungeonRun`, `refreshScenePanel` |

The manifest validator is independent of the editor and has Node exports. Encounter import parses the Session Canvas package, discovers scene standees, suggests exact-name matches or marks ambiguity, and presents a mapping/stat preview before GM save. Candidate key, scene ID and room ID must be retained through the UI and server operation; names are not unique identity. A published scene is not a separate creature identity model.

## Preserve

- Manifest graph routes and scene metadata; allow supported published as well as unpublished scene imports.
- Explicit GM mapping and validation; ambiguous names must not silently apply incorrect stats.
- Unpublishing a scene is not deletion; preserve run/scene catalog data and server-side authorization.
- Respect existing migration ordering and atomic database operations described in the manifest.

**Verify:** `node battlemap/tools/check.cjs dungeon scenes`; validate an example via `node battlemap/tools/validate-dungeon-manifest.cjs battlemap/examples/elven-sanctum.dungeon.json`. For RPC/schema changes run local database tests with `--database`. Manual table mapping and unpublish on disposable run.
