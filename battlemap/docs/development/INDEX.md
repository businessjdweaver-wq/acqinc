# Battlemap Studio subsystem index

Use this as a start-point map, not a dependency graph or an instruction to open every file. Paths in the table are relative to `battlemap/` unless marked repository-root. Search actual symbols/callers before changing code. Prefer current code and tests over historical notes. Tests named without `.test.cjs` use that suffix unless another extension is shown.

For cross-system work, see [ARCHITECTURE.md](ARCHITECTURE.md). For possible engine splits, see [MODULARIZATION.md](MODULARIZATION.md). Read only those if the task requires them.

## Runtime structure

- `index.html`, `studio.css`: visible UI, controls and build/cache markers.
- `studio-bootstrap.js`: ordered concatenation of runtime files into one function scope; read its parts list when unsure which scripts execute. Shared declarations and initialization order cross file boundaries.
- `studio-engine.js`: substantial shared state, rendering, movement gestures, geometry and gameplay helpers.
- `studio-movement-geometry.js`: support, landing, collision and carry declarations; `studio-wall-geometry.js`: sampling, aperture fit, prism compilation. Both share engine state and bootstrap scope.
- `studio-interactions.js`: input/UI handlers, editing and scene persistence orchestration.
- `studio-room-sync.js`: shared room revisions, patching and synchronization. Treat state updates as cross-system changes.
- `studio-webgl.js`: WebGL rendering. Do not read these large files in full for routine localized tasks.

## Where to start

Open the linked guide for verified entry symbols, state boundaries, expected behaviors and focused verification. The table alone is sufficient for simple navigation.

| Symptom/system | Source candidates | Tests / existing notes |
| --- | --- | --- |
| [Camera, pan/rotation, grid, hotkeys](systems/camera.md) | `studio-engine.js`, `studio-interactions.js`, `studio-player-tools.js`, `index.html` | `studio-held-grid`, `studio-player-tools`; [performance review](../../PAN-ROTATION-RESPONSIVENESS-REVIEW.md) |
| [Movement, hover, collision, ceiling](systems/movement.md) | `studio-movement-geometry.js`, `studio-engine.js`, `studio-interactions.js`, `studio-ceiling-movement.js`, `studio-movement-preview.js` | `tests/hover-altitude.test.cjs`, `studio-player-standee-drag`, `studio-ceiling-movement`, `studio-movement-preview` |
| [Terrain, walls, doors](systems/terrain.md) | `studio-wall-geometry.js`, `studio-engine.js`, `studio-interactions.js`, `studio-webgl.js` | `studio-natural-terrain`, `studio-door-aperture`, `studio-door-webgl`, `studio-wall-chain`, `studio-wall-cylinder`, `studio-wall-pattern-render`, `studio-wall-pattern`, `studio-boulder`, `studio-floor-variant-sync`; [terrain](../../NATURAL-TERRAIN.md) |
| [Lighting, vision and fog](systems/lighting.md) | `studio-engine.js`, `studio-movement-geometry.js`, `studio-webgl.js`, `studio-vision-height.js`, `studio-fog-worker.js`, `studio-room-sync.js` | `studio-vision-height`, `studio-vertical-environment`, `studio-room-revision`, `studio-invisible-outline` |
| [Standees, art, minis](systems/standees.md) | `studio-engine.js`, `studio-interactions.js`, `studio-artwork.js`, `studio-miniatures.js`, `studio-miniature-editor.js`, `studio-miniature-scene.js`, `studio-webgl.js` | `studio-folded-art`, `studio-standee-paste`, `studio-miniature-scene`, `studio-miniature-glb`, `studio-miniature-finishes`, `studio-miniature-unity`, `studio-miniature-zip`; [miniatures](../../MINIATURES.md) |
| [Targeting, area spells, character sheets, initiative](systems/combat.md) | `studio-engine.js`, `studio-interactions.js`, `studio-player-tools.js`, `studio-resources.js`, `studio-room-sync.js`, `index.html` | `studio-area-spell`, `studio-object-target`, `studio-player-tools`, `studio-room-revision`; inspect explicit remote UI updates, identity and ownership |
| [Room sync, reconnect, live revisions](systems/sync.md) | `studio-room-sync.js`, `studio-engine.js`, `studio-interactions.js`, `studio-movement-preview.js` | `studio-room-revision`, `studio-movement-preview`; relevant repository-root `supabase/tests/` |
| [Scenes, autosave, import](systems/scenes.md) | `studio-interactions.js`, `studio-room-sync.js`, `studio-scene-panel.js`, `studio-scene-map-preview.js` | `studio-scene-autosave`, `studio-scene-import.test.js`, `studio-scene-panel`, `studio-scene-map-preview`; [autosave](../../SAVED-SCENE-AUTOSAVE.md) |
| [Dungeon runs, encounter import](systems/dungeon.md) | `studio-dungeon-manifest.js`, `studio-dungeon-editor.js`, `studio-dungeon-flowchart.js`, `studio-encounter-import.js`, `studio-encounter-import-ui.js` | `dungeon-manifest`, `studio-dungeon-flowchart-unpublish`, `studio-encounter-import`; [manifest](../../DUNGEON-MANIFEST.md) |
| [Resources, journal/flags](systems/resources-journal.md) | `studio-resources.js`, `studio-resources-model.js`, `studio-interactions.js`, `studio-engine.js` | `studio-resources-model`, `studio-journal-audience` |
| [Scatter/components](systems/scatter.md) | `studio-engine.js`, `studio-biological.js`, `studio-tunnels-mines.js`, `art/` | `studio-biological`, `studio-tunnels-mines.test.js`, `studio-tunnels-mines.integration.test.js` |
| [Map Composer](systems/composer.md) | `map-composer.js`, `map-composer-crop.js`, `map-composer-editor.js`, `map-composer-renderer.js` | `map-composer`; [preview setup](../../MAP-COMPOSER-PREVIEW.md) |

Additional rendering checks: `studio-webgl-priority.test.js`, `studio-webgl-recovery.test.cjs`. Database migrations and tests also exist in repository-root `supabase/migrations/` and `supabase/tests/`; do not infer database authorization from client code alone.

## Existing utilities

- `tools/context.cjs`: on-demand source index, bounded function excerpts, static call candidates, guide entry points and test mentions. See [workflow](WORKFLOW.md) for commands and limitations.
- `tools/check.cjs`: targeted, changed-file, full and optional database checks; use `--dry-run` for selection. Keep its subsystem map aligned with tests.
- `tools/release.cjs`: check or prepare the three build/cache markers; `--next --dry-run` previews without edits.
- `tools/validate-dungeon-manifest.cjs`: validate dungeon manifest JSON; usage in the manifest document.
- `tools/convert-hero-forge-demo.py`: demo conversion utility.
- See [WORKFLOW.md](WORKFLOW.md) for actual test and release commands. Update this routing map when entry files, tests or notes move; do not maintain brittle fixed line numbers.
