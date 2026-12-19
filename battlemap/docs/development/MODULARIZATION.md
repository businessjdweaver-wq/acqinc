# Proposed modularization: evidence and safe extraction plan

**Phase 5B:** the two initial Wave A extracts (movement and wall geometry) are implemented in the geometry refactor. Remaining candidates are recommendations only. Baseline: v1.882 / `b6e0add`; engine 18,229 lines, interactions 6,391 lines. The approximate spans below were measured by parsing the actual files as JS and inspecting top-level declarations. They identify candidate source boundaries, not proven independent modules. Numbers are snapshot evidence, not stable navigation keys.

## Why split

The Phase 4 bootstrap concatenated 30 sources (32 after the two geometry extracts) into one shared function. Smaller logical files reduce retrieval and change-review overhead, but splitting text alone does not create independent modules, eliminate global dependencies, or guarantee lower model usage. We should preserve exact execution behavior first; later pass explicit data/callbacks into testable functions. Do not introduce a bundler or change framework simply to reduce context.

### Wave A — declaration-only extracts (recommended first)

These ranges consist of consecutive top-level function declarations, with **no intervening top-level initialization statements**. Their function bodies can still read/mutate shared runtime state or call other functions. Review free variables, duplicate names and tests before moving each one.

| Proposed file | Audited existing range | Approx. lines | Boundary and verification |
| --- | --- | ---: | --- |
| `studio-movement-geometry.js` (implemented) | engine: `standeeLocalFloor` through `standeeDetour` (10801–11203) | 403 | Support/landing, optical base, movement intervals, flight blockers, path segment/carry checks. Review coupling to pieces, areas, route and geometry. Hover, movement, terrain, lighting tests. |
| `studio-wall-geometry.js` (implemented) | engine: `flattenWallPath` through `sceneWallPaths` (3776–3928) | 153 | Wall sampling, opening fit and prism compilation; keep `pathWallCache`, `noWallPaths` and dependent initializers in correct order initially. Test wall/door geometry, scene previews and visibility. |
| `studio-initiative.js` | engine: `initiativeOrder` through `updateInitiativePanel` (18022–18187) | 166 | Sorting/key resolution, linked tokens, panel rendering and controls. Shared initiative state remains where initialized. Test copy modes, hidden NPCs and player/DM initiative actions. |
| `studio-roll-application.js` | interactions: `rollDamageChanges` through `attachAreaSpellApplication` (141–423) | 283 | Damage/saves and roll-to-target application; inspect shared application sets and permission checks, test identities and area outcomes. |
| `studio-chat-cards.js` | interactions: `spellDescriptionText` through `postChat` (425–751) | 327 | Spell descriptions, multi-target chat, roll card rendering/posting; preserve placement ordering and deduplication. |
| `studio-player-combat.js` | interactions: `updatePlayCombatStats` through `playerInitiativeCard` (4622–5393) | 772 | Combat stats, profile and spellbook, area outcomes. Mixed responsibilities and async ownership; begin after characterization tests and decide whether split further into profile/area submodules. |

About **722 engine lines** and **1,382 interactions lines** are candidate declarations (2,104 combined, ~8.5% of the two files). The first two were extracted verbatim (30 declarations, 556 engine lines); the baseline comparison verified all top-level function bodies, duplicate declaration order, and non-declaration statements were unchanged. Larger or UI-heavy extracts require more tests. Move declarations, not unrelated initialization. For any new shared-scope file verify declaration hoisting, combined syntax and exact ordering of non-declaration statements. Do not claim these are pure modules.

### Wave B — coherent feature blocks with initialization/listeners

These spans contain top-level variables, DOM setup, event handlers or other side effects. To preserve order, split at existing statement boundaries with an equivalent ordered bootstrap sequence (potentially multiple fragments), or explicitly introduce an initialization API with characterization tests. Never simply append the blocks to the loader.

| Proposed boundary | Audited range | Approx. lines | Risk |
| --- | --- | ---: | --- |
| Folded image edit/crop | engine: `foldedHalf` before `hostWallPattern` | 197 | Preview dialog listeners, draft and crop methods; placed rendering uses `standeeLookArt`. |
| Display preferences | engine: `mapCompassPreferenceKey` before `focusStandee` | 346 | Creates fieldsets and controls in shared DOM. |
| Camera zone/view/compass | engine: `cameraZoneViewsKey` before `beginArcaneEyeMove` | 415 | Preference initialization, event handlers and pagehide; coordinate with camera gesture functions. |
| Area placement/editor | interactions: `areaAnchor` before `positionBuildCategory` | 713 | Player template state, area canvas and wall-chain handlers; anchors and outcomes also in engine/combat sections. |
| Notes/journal | interactions: `canEditPlayerNote` before `windowBounds` | 489 | Audience state and document listeners; test private/public data and role boundaries. |
| Image management UI | interactions: `renderImagePush` before `ddbMonsterPath` | 206 | Image catalog controls and upload listeners. |

These non-overlapping spans total ~2,366 lines; additional candidate coverage after Wave A, not a guaranteed reduction. Evaluate adjacency: several starting/ending names sit between state declarations, so the final feature module may need a different cut. The existing split into model/editor/renderer for map composer and the encounter-import model/UI is a useful example for a later independent boundary.

### Wave C — avoid early moves

The central engine rendering block `projectedBounds` through `basePoint` spans ~1,388 lines of declarations, including `drawBattlefield`, hit testing and projection. It is heavily coupled to canvas, mutable render caches, lighting, movement previews, and WebGL. Decompose only after more precise dependency/characterization tests; moving the whole thing would create another large mixed file. Fog/lighting, main gesture dispatch, full combat-dialog lifecycle, and live scene merge/autosave are similarly high risk. For combat, the complete `combatInteger` to before `renderImagePush` block is ~1,470 lines, **overlapping Wave A's player-combat range**; treat as an alternate boundary, not an additive estimate.

## Verification gates for every extraction

1. One boundary per PR; refresh main and inspect top-level bindings, callers and affected tests. Use `node battlemap/tools/context.cjs --symbol <name> --no-body --references` for static navigation, then verify lexical captures and event registrations in source. At the audit baseline, 16 test files directly referenced `studio-engine.js` and 8 referenced `studio-interactions.js`; many read/extract functions from source text. Move tests to new source references or a shared source-loading helper without reducing assertions.
2. Preserve function names, argument contracts, runtime initialization order and global bindings during the initial split. Compare assembled source with expected changes and parse the complete bootstrap-ordered script; isolated syntax checks alone miss duplicate lexical bindings. Update `studio-bootstrap.js` path list/cache loading and check all listed files exist. For stateful moves use equivalent statement order, not just equivalent isolated syntax.
3. Update test routing in `tools/check.cjs` and system docs. Add focused discovery/behavior tests; run relevant checks and `node battlemap/tools/check.cjs --all`. Runtime split requires a new visible build/version even if intended behavior is unchanged.
4. Browser smoke on both roles: startup/no error, scene load, camera, movement, rendering, doors, targeting and open sheet during remote updates as applicable. Use disposable room and avoid production mutations.
5. If the new split proves safe, convert one cluster at a time into explicit dependency-injected functions with Node tests. Example: movement geometry consumes terrain and dimensions explicitly rather than reaching into global scene arrays. Avoid circular modules and repeated duplicate globals. Measure file/context retrieval versus baseline in Phase 8.

The remaining proposed extraction names are not existing files. No additional runtime changes are authorized by this document; the user can choose whether to schedule a separate refactoring phase.
