# Terrain, walls, doors and floors

**Start:** `studio-wall-geometry.js` path compilation, `studio-engine.js` editing/geometry, `studio-webgl.js` rendering. Existing [natural terrain](../../../NATURAL-TERRAIN.md) describes scene fields.

| File | Search symbols |
| --- | --- |
| studio-engine.js | `dimensions`, `terrainBounds`, `terrainFootprint`, `volumeRoof`, `floorSlab`, `planFloorEdit`, `subtractVolume`, `drawTerrainVolume` |
| studio-wall-geometry.js | `flattenWallPath`, `sampleWall`, `wallOpeningFit`, `compileWallPath`, `sceneWallPaths` |
| studio-engine.js | `validWallPatternUrl`, `wallVisibilityTopology`, `wallPrismInterval` |
| studio-engine.js | `updateSceneWallPaths`, `handleWallPointerDown`, `finishWallDrag`, `updatePathOpening`, `togglePathOpening`, `emitPortcullisGeometry`, `openingPassesSight`, `wallStopsMovement` |
| studio-engine.js | `prepareFloorImage`, `updateFloorSceneGrid`, `validWallCustomPattern`, `optimizeWallPattern`, `windowWallSections`, `addDoorFaces` |
| studio-webgl.js | `studioWebGLTriangles`, `redrawStudioWallPattern`, `prepareStudioWebGL` |

Authored pieces and appearance-area wall paths are geometry inputs; compiled prisms/openings and projection faces are derived. Both optical transmission and movement depend on wall geometry; standalone opening areas and path-wall openings are separate representations. Floor images and calibrated grid govern visual placement, not physical support. Preview editors should commit validated geometry and preserve undo/persistence.

## Preserve

- Door, secret door, window, and portcullis visibility/movement must agree with their configured opening; closed/open behavior may differ by aperture type and viewer role.
- Wall pattern opacity and asset references must survive build/play modes and renderer fallback.
- A modified terrain shape affects support, picking, ceiling, collision, light blockers and room topology; test all relevant consumers.
- Preserve imported scene schema and cache invalidation.

**Verify:** `node battlemap/tools/check.cjs terrain movement lighting rendering`. Manually compare GM edit and player view, closed/open path doors and standalone doors, narrow widths, portcullis, custom wall patterns and elevated floors after rotation. Consult [lighting](lighting.md) for aperture visibility.
